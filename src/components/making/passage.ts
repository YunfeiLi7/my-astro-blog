import { smooth } from "./ink";

type Point = { clientX: number; clientY: number };
type View = "cover" | "flying" | "collection";

// The destination is the normal document. Lock it while the fixed painting is in
// front, then hand scrolling, links and focus back to the original elements.
export function passage(
  cover: HTMLElement,
  reduced: MediaQueryList,
  schedule: () => void,
  signal: AbortSignal,
) {
  const enter = cover.querySelector<HTMLElement>(".enter")!;
  const fallback = document.querySelector<HTMLButtonElement>("[data-ink-default]")!;
  const back = document.querySelector<HTMLButtonElement>("#ink-content [data-ink-return]") ?? fallback;
  const page = document.querySelectorAll<HTMLElement>("#navbar, #ink-content, footer, #scroll-to-top");
  back.dataset.inkReturn = "";
  if (back !== fallback) back.hidden = false;
  const origin: [number, number] = [0.6, 0.5];
  let view: View, depth = 0, start = 0, from = 0, opening = false, focus = false;
  let ignoreUntil = 0, lastUp = -Infinity;
  const updateReplay = () => { fallback.hidden = view !== "collection" || scrollY > 60; };
  if (back === fallback) window.addEventListener("scroll", updateReplay, { signal, passive: true });
  function show(next: View) {
    view = next;
    cover.dataset.view = next;
    cover.inert = next !== "cover";
    page.forEach(node => node.inert = next !== "collection");
    if (back === fallback) updateReplay();
    document.dispatchEvent(new CustomEvent("ink:view", { detail: { view: next, subject: cover.dataset.subject } }));
  }
  function settle(open: boolean, restore = false) {
    depth = open ? 1 : 0;
    show(open ? "collection" : "cover");
    cover.style.removeProperty("--veil");
    cover.style.removeProperty("--caption");
    cover.style.removeProperty("--zoom");
    if (!restore) {
      const url = new URL(location.href);
      if (!open) url.hash = "";
      history.replaceState({ ...history.state, inkCollection: open ? location.pathname : null }, "", url);
      if (focus) (open ? back : enter).focus({ preventScroll: true });
      ignoreUntil = performance.now() + 170;
    }
    schedule();
  }
  const restore = () => {
    const direct = location.hash || new URLSearchParams(location.search).get("q");
    settle(Boolean(direct || history.state?.inkCollection === location.pathname), true);
  };
  restore();
  document.addEventListener("astro:after-swap", restore, { signal });
  window.addEventListener("hashchange", restore, { signal });

  function fly(open: boolean, cursor?: Point, keyboard = false) {
    if (view === "flying" && open === opening) return;
    opening = open;
    focus = keyboard;
    if (window.scrollY !== 0) window.scrollTo({ top: 0, behavior: "instant" });
    if (reduced.matches) return settle(open);
    if (view !== "flying") {
      const rect = cover.getBoundingClientRect();
      origin[0] = cursor ? (cursor.clientX - rect.left) / rect.width : 0.6;
      origin[1] = cursor ? (cursor.clientY - rect.top) / rect.height : 0.5;
      const painting = cover.querySelector(".painting")!.getBoundingClientRect();
      const x = rect.left + origin[0] * rect.width - painting.left;
      const y = rect.top + origin[1] * rect.height - painting.top;
      cover.style.setProperty("--focus", x + "px " + y + "px");
    }
    from = depth;
    start = 0;
    show("flying");
    schedule();
  }
  enter.addEventListener("click", event => {
    event.preventDefault();
    fly(true, undefined, !event.detail);
  }, { signal });
  back.addEventListener("click", event => fly(false, undefined, !event.detail), { signal });
  const dialogOpen = () => view === "collection" && document.querySelector(
    "dialog[open], [data-ink-dialog], #header-menu[data-expanded], #header-menu details[open]",
  ) !== null;
  const interactive = (event: Event) => (event.target as Element)?.closest?.("[data-ink-interactive], textarea, select, [contenteditable]");
  document.addEventListener("wheel", event => {
    const { deltaX, deltaY } = event;
    if (event.ctrlKey || event.shiftKey || !deltaY || Math.abs(deltaY) < Math.abs(deltaX) || dialogOpen() || interactive(event)) return;
    const now = performance.now();
    if (view === "collection" && (deltaY > 0 || scrollY > 1)) {
      if (deltaY < 0) lastUp = now;
      return;
    }
    if (event.cancelable) event.preventDefault();
    if (view === "flying" || now < ignoreUntil || (!event.deltaMode && Math.abs(deltaY) < 2)) return;
    // Trackpad momentum reaching the top is not another upward gesture.
    if (view === "collection" && now - lastUp < 110) { lastUp = now; return; }
    fly(view === "cover", event);
  }, { signal, passive: false });

  let touch: Point | undefined;
  document.addEventListener("touchstart", event => {
    touch = event.touches.length === 1 && view !== "flying" && scrollY <= 1 && !dialogOpen() && !interactive(event)
      ? event.touches[0] : undefined;
  }, { signal, passive: true });
  document.addEventListener("touchmove", event => {
    if (event.touches.length !== 1) touch = undefined;
    if (!touch) return;
    const dy = touch.clientY - event.touches[0].clientY;
    if (Math.abs(dy) < 8) return;
    if ((dy > 0) !== (view === "cover") || Math.abs(event.touches[0].clientX - touch.clientX) > Math.abs(dy)) {
      touch = undefined;
      return;
    }
    if (event.cancelable) event.preventDefault();
    if (Math.abs(dy) > 42) {
      fly(view === "cover", touch);
      touch = undefined;
    }
  }, { signal, passive: false });
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || dialogOpen() || interactive(event)) return;
    const target = event.target as HTMLElement;
    if (target.closest("input")) return;
    if (event.key === "/" && view !== "collection") {
      // Keep the site's search shortcut from opening a dialog behind the cover.
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const advance = ["PageDown", "ArrowDown"].includes(event.key)
      || ([" ", "Enter"].includes(event.key) && !target.closest("a,button"));
    const retreat = event.key === "Escape" || (scrollY <= 1 && ["PageUp", "ArrowUp"].includes(event.key));
    if ((advance && view !== "collection") || (retreat && view !== "cover")) {
      event.preventDefault();
      fly(advance, undefined, true);
    }
  }, { signal, capture: true });

  return {
    origin,
    get view() { return view; },
    finish() { settle(opening); },
    dismiss() {
      settle(true);
      back.hidden = true;
    },
    advance(now: number) {
      if (view !== "flying") return depth;
      start ||= now;
      const t = (now - start) / 1420;
      depth = Math.max(0, Math.min(1, from + (opening ? t : -t)));
      if (reduced.matches || depth === (opening ? 1 : 0)) settle(opening);
      else {
        cover.style.setProperty("--veil", String(1 - smooth((depth - 0.81) / 0.18)));
        cover.style.setProperty("--caption", String(1 - smooth(depth / 0.28)));
        cover.style.setProperty("--zoom", String(1 + smooth(depth / 0.42) * 0.64));
      }
      return depth;
    },
  };
}
