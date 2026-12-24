import { snapshot } from "./projection";

type Post = {
  id: string;
  title: string;
  date: string;
  summary: string;
  categories: string[];
  tags: string[];
};
type Graph = ReturnType<typeof snapshot>;
type Point = Post & { x: number; y: number };
const host = "https://latent-garden.zylatent.com/";
const article = (id: string) => `/blog/${id}/`;

function webgl2Available() {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    if (!context || context.isContextLost()) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K, attributes: Record<string, string | number>,
) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

// Use one scale for both axes so filtering never changes distances or positions.
function plot(svg: SVGSVGElement, points: Point[], edges: Graph["edges"]) {
  const { width, height } = svg.getBoundingClientRect();
  if (Math.min(width, height) <= 20) return;
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const cx = width / 2, cy = height / 2;
  const scale = Math.min(cx, cy) - 10;
  const compact = scale < 235;
  const radius = compact ? 4.6 : 6.5;
  const font = compact ? 12 : 14;
  const sites = new Map(points.map(p => [p.id, { x: cx + scale*p.x, y: cy + scale*p.y }]));

  for (const ratio of [.33, .67, 1]) {
    svg.append(svgElement("circle", { cx, cy, r: scale*ratio, class: "orbit",
      "stroke-dasharray": ratio === 1 ? "1 4" : "none" }));
  }
  for (const { source, target } of edges) {
    const a = sites.get(source), b = sites.get(target);
    if (a && b) svg.append(svgElement("line", {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: "edge", "data-from": source, "data-to": target,
    }));
  }

  // Fit short labels in free space without moving any UMAP points.
  const placed: { x: number; y: number; width: number }[] = [];
  for (const post of points) {
    const { x, y } = sites.get(post.id)!;
    const link = svgElement("a", {
      href: article(post.id), class: "node", "aria-label": post.title, "data-id": post.id,
      "data-category": post.categories[0], "data-astro-prefetch": "false",
    });
    const title = svgElement("title", {});
    title.textContent = post.title;
    link.append(title,
      svgElement("circle", { cx: x, cy: y, r: radius * 2.3, class: "wash" }),
      svgElement("circle", { cx: x, cy: y, r: radius, class: "dot" }));
    svg.append(link);

    const limit = compact ? 7 : 11;
    const name = post.title.replace(/^(?:【[^】]+】|每日诗语：)/, "").split("——")[0];
    const short = name.split(/[:：]/)[0];
    const text = short.length >= 4 ? short : name;
    const caption = text.length > limit ? text.slice(0, limit).replace(/[，、\s]+$/, "") + "…" : text;
    const size = caption.length * font;
    const gap = radius + 8;
    for (const left of [x + gap, x - gap - size]) {
      if (left < 4 || left + size > width - 4) continue;
      const crowded = [...sites.values()].some(p => p !== sites.get(post.id) && Math.abs(y - p.y) < font + 4
        && p.x > left - gap && p.x < left + size + gap);
      if (crowded || placed.some(p => Math.abs(p.y - y) < font + 9
        && p.x < left + size + font && p.x + p.width > left - font)) continue;
      const label = svgElement("text", {
        x: left < x ? x - gap : left, y,
        "text-anchor": left < x ? "end" : "start", "font-size": font, "dominant-baseline": "central",
      });
      label.textContent = caption;
      link.append(label);
      placed.push({ x: left, y, width: size });
      break;
    }
  }
}

export function mountGarden(root: HTMLElement, signal: AbortSignal) {
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const posts: Post[] = JSON.parse(root.dataset.books ?? "[]");
  const scopes = root.querySelectorAll<HTMLButtonElement>("[data-scope]");
  const categories = root.querySelectorAll<HTMLButtonElement>(".legend button");
  const mode = find<HTMLButtonElement>(".mode");
  const search = find<HTMLInputElement>("input");
  const plane = find<HTMLElement>(".plane");
  const embed = find<HTMLElement>(".embed");
  const wait = find<HTMLElement>(".waiting");
  const svg = find<SVGSVGElement>(".graph");
  const list = find<HTMLOListElement>("ol");
  const selection = find<HTMLElement>(".selection");
  const count = find<HTMLOutputElement>("output");
  const empty = find<HTMLElement>(".empty");
  const canEmbed = webgl2Available();
  let interactive = canEmbed;
  let engineering = false;
  let category = "";
  let current = "";
  let online = false;
  let points: Point[] = [];
  let graph = snapshot(false);
  let request: AbortController | undefined;

  function select(id: string) {
    const post = points.find(p => p.id === id);
    selection.hidden = !post;
    if (!post) return;
    current = id;
    selection.dataset.category = post.categories[0];
    selection.querySelector("em")!.textContent = post.categories.join(" · ");
    selection.querySelector("time")!.textContent = post.date;
    selection.querySelector("a")!.href = article(id);
    selection.querySelector("strong")!.textContent = post.title;
    selection.querySelector("p")!.textContent = post.summary;
    for (const el of root.querySelectorAll<HTMLElement | SVGElement>("[data-id], .edge")) {
      el.classList.toggle("accent", [el.dataset.id, el.dataset.from, el.dataset.to].includes(id));
    }
  }

  function draw() {
    plot(svg, points, graph.edges);
    select(current);
  }

  function filter() {
    const coords = new Map(graph.nodes.map(node => [node.id, node]));
    const query = search.value.trim().toLowerCase();
    const available = new Set<string>();
    points = [];
    for (const post of posts) {
      const location = coords.get(post.id);
      if (!location) continue;
      post.categories.forEach(name => available.add(name));
      if (category && !post.categories.includes(category)) continue;
      if (![post.title, ...post.tags].join(" ").toLowerCase().includes(query)) continue;
      points.push({ ...post, x: location.x, y: location.y });
    }
    for (const button of categories) {
      button.hidden = !!button.dataset.category && !available.has(button.dataset.category);
      button.setAttribute("aria-pressed", String(button.dataset.category === category));
    }
    list.replaceChildren();
    list.scrollTop = 0;
    for (const post of points) {
      const link = document.createElement("a");
      link.href = article(post.id);
      link.dataset.id = post.id;
      link.dataset.category = post.categories[0];
      link.dataset.astroPrefetch = "false";
      link.textContent = link.title = post.title;
      const row = document.createElement("li");
      row.append(link);
      list.append(row);
    }
    if (!points.some(p => p.id === current)) current = points[0]?.id ?? "";
    empty.hidden = points.length !== 0;
    count.textContent = `${points.length} 篇${online ? "" : " · 本地图谱"}`;
    draw();
  }

  function show() {
    const external = interactive && online;
    wait.hidden = true;
    plane.hidden = external;
    embed.hidden = !external;
    mode.hidden = !canEmbed || !online;
    mode.textContent = external ? "切换二维图" : "切换三维图";
    search.parentElement!.hidden = external;
    if (external) {
      const url = new URL(host);
      url.searchParams.set("embed", "1");
      if (engineering) url.searchParams.set("view", "engineering");
      if (root.classList.contains("immersive")) url.searchParams.set("theme", "obsidian");
      url.searchParams.set("v", "10");
      const frame = document.createElement("iframe");
      frame.id = "semantic-garden-frame";
      frame.title = "寒柳别苑交互式语义地图";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.addEventListener("load", () => {
        if (frame.isConnected) wait.hidden = true;
      }, { once: true });
      wait.hidden = false;
      frame.src = url.href;
      embed.replaceChildren(frame);
    } else {
      embed.replaceChildren();
      filter();
    }
  }

  async function load() {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    const timer = window.setTimeout(() => controller.abort(), 6000);
    online = false;
    category = "";
    search.value = "";
    current = "";
    graph = snapshot(engineering);
    for (const button of scopes) {
      button.setAttribute("aria-pressed", String((button.dataset.scope === "engineering") === engineering));
    }
    if (interactive) {
      embed.replaceChildren();
      plane.hidden = embed.hidden = mode.hidden = search.parentElement!.hidden = true;
      wait.hidden = false;
    } else show();
    try {
      const file = engineering ? "engineering-garden.json" : "garden.json";
      const response = await fetch(host + file, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) throw new Error("Map unavailable");
      const data: Graph = await response.json();
      if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)
        || !data.nodes.every(n => Number.isFinite(n.x) && Number.isFinite(n.y))
        || !data.nodes.some(n => posts.some(post => post.id === n.id))
        || !data.edges.every(e => typeof e.source === "string" && typeof e.target === "string")) {
        throw new Error("Invalid semantic data");
      }
      if (request !== controller || signal.aborted) return;
      // Only the projection and neighbour IDs come from the remote site.
      // The blog supplies its own article URLs and titles, including offline.
      graph = data;
      online = true;
    } catch {
      // The bundled projection remains usable without a network connection.
    } finally {
      clearTimeout(timer);
    }
    if (request === controller && !signal.aborted) show();
  }

  const resize = new ResizeObserver(() => { if (!plane.hidden) draw(); });
  resize.observe(svg);
  signal.addEventListener("abort", () => {
    resize.disconnect();
    request?.abort();
  }, { once: true });

  for (const button of scopes) {
    button.onclick = () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      engineering = button.dataset.scope === "engineering";
      void load();
    };
  }
  mode.onclick = () => { interactive = !interactive; show(); };
  for (const button of categories) {
    button.onclick = () => { category = button.dataset.category ?? ""; filter(); };
  }
  search.oninput = filter;
  empty.querySelector("button")!.onclick = () => {
    category = search.value = "";
    filter();
    search.focus();
  };
  const preview = (event: Event) => {
    const id = (event.target as Element).closest("[data-id]")?.getAttribute("data-id");
    if (id && id !== current) select(id);
  };
  root.addEventListener("pointerover", e => {
    if (e.pointerType !== "touch") preview(e);
  }, { signal });
  root.addEventListener("focusin", preview, { signal });
  void load();
}
