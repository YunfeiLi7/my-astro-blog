import { useEffect, useRef, useState, type ReactNode } from "react";
import { type Branch, type Note, type Post, localDay, willow } from "./api";
import { Ink, Knot } from "./Ink";

export function Sheet({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = ref.current!;
    sheet.showModal();
    return () => sheet.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="w-sheet"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="w-page">
        <button type="button" aria-label="关闭" onClick={close} className="w-close">
          <Ink name="close" />
        </button>
        <div className="w-overline">
          寒柳别苑 <i /> {label}
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Copy({ value, label }: { value: string; label: string }) {
  const [result, set] = useState("");
  return (
    <>
      <button
        type="button"
        className="w-copy"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("已复制");
          } catch {
            set("请手动复制");
          }
        }}
      >
        <Ink name="copy" />
        {result || label}
      </button>
      {result === "请手动复制" && (
        <textarea readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} />
      )}
    </>
  );
}

function Photo({ n }: { n: Note }) {
  const [src, set] = useState(n.photo === "stored" ? "" : n.photo);
  useEffect(() => {
    if (n.photo === "stored")
      void willow
        .photo(n.id)
        .then((val) => set(val || undefined))
        .catch(() => set(undefined));
  }, [n.photo, n.id]);
  return src ? (
    <img src={src} alt={(n.title || "笺") + "的配图"} className="w-photo" />
  ) : (
    <small>{src === "" ? "取图中…" : "暂时无法取图"}</small>
  );
}

const dotted = (date: string) => date.replaceAll("-", ".");
export function Entry({
  n,
  posts,
  number,
  owner,
  refresh,
}: {
  n: Note;
  posts: Post[];
  number?: number;
  owner?: boolean;
  refresh?: () => Promise<void>;
}) {
  const [message, set] = useState("");
  const article = posts.find((p) => p.href === n.link);
  const station = n.map && n.map.startsWith("/chores/map/") ? n.map + "#dog-map-frame" : "";
  const until = n.unlockOn && n.unlockOn > localDay();
  return (
    <article id={"w-" + n.id} className="w-entry">
      <div className="w-meta">
        {number && <span>笺 {String(number).padStart(3, "0")}</span>}
        {n.kind !== "flutter" && (
          <span>
            {n.branch}枝{n.parent ? " · 续笺" : ""}
          </span>
        )}
        <time>{dotted(n.date)}</time>
      </div>
      {n.kind === "sealed" ? (
        <div className="w-closed">
          <Knot />
          <h2>{n.hint}</h2>
          <p>封存于 {dotted(localDay(n.sealedAt))}</p>
          <p>{until ? dotted(n.unlockOn!) + " 后可解结" : "已到约定之日，候园主解结。"}</p>
          {owner && !until && (
            <button
              type="button"
              className="w-solid"
              disabled={!!message}
              onClick={async () => {
                set("正在解结…");
                try {
                  await willow.unlock(n.id);
                  await refresh!();
                } catch (e) {
                  set((e as Error).message);
                }
              }}
            >
              亲手解结
            </button>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      ) : (
        <>
          {n.kind !== "flutter" && <h2>{n.title}</h2>}
          {n.openedAt && (
            <small>
              封存于 {dotted(localDay(n.sealedAt))} · 解开于 {dotted(localDay(n.openedAt))}
            </small>
          )}
          <p className="w-prose">{n.body}</p>
          {n.photo && <Photo n={n} />}
          <div className="w-attribution">
            {station ? (
              <a href={station}>
                <Ink name="pin" />
                {n.place || "旅蚁足迹"}
              </a>
            ) : (
              <span>{n.place}</span>
            )}
            <span>
              —— {n.author}{" "}
              {n.github && (
                <a
                  href={"https://github.com/" + encodeURIComponent(n.github)}
                  rel="nofollow noopener noreferrer"
                  target="_blank"
                >
                  @{n.github}
                </a>
              )}
            </span>
          </div>
          {n.id.startsWith("seed-") && <small>摘自旧文，日期为发文日</small>}
          {n.link && (
            <a className="w-source" href={n.link}>
              <Ink name="book" />
              {article
                ? "《" + article.title + "》"
                : n.link.startsWith("/chores/making/")
                  ? "造物录"
                  : "读原文"}
              <Ink name="send" />
            </a>
          )}
        </>
      )}
    </article>
  );
}

export function Letter({
  current,
  chain,
  records,
  posts,
  owner,
  refresh,
  write,
  invite,
}: {
  current: Note;
  chain: Note[];
  records: Note[];
  posts: Post[];
  owner: boolean;
  refresh: () => Promise<void>;
  write: (branch: Branch, parent: Note) => void;
  invite: (parent: Note) => void;
}) {
  useEffect(() => {
    if (current.parent)
      document.getElementById("w-" + current.id)?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [current.id, current.parent]);
  const root = chain[0];
  return (
    <>
      <div className={chain.length > 1 ? "w-chain" : ""}>
        {chain.map((n) => (
          <Entry
            key={n.id}
            n={n}
            number={records.indexOf(n) + 1}
            posts={posts}
            owner={owner}
            refresh={refresh}
          />
        ))}
      </div>
      <div className="w-actions">
        <Copy label="复制笺址" value={location.origin + "/willow/#note/" + current.id} />
        {root.kind === "note" && (
          <>
            <button type="button" onClick={() => invite(root)}>
              <Ink name="branch" />
              折枝相邀
            </button>
            {owner && (
              <button type="button" onClick={() => write(root.branch, root)}>
                <Ink name="pen" />
                续一笺
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

export function Archive({
  notes,
  year,
  years,
  select,
  read,
}: {
  notes: Note[];
  year: string;
  years: string[];
  select: (year: string) => void;
  read: (id: string) => void;
}) {
  const [q, set] = useState("");
  const entries = notes
    .filter(
      (n) =>
        n.date.startsWith(year) &&
        [n.title, n.author, n.body, n.branch, n.place, n.hint]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <h2>{year} 折柳集</h2>
      <div className="w-years">
        {years.map((t) => (
          <button type="button" key={t} aria-pressed={year === t} onClick={() => select(t)}>
            {t}
          </button>
        ))}
        <Copy label="复制本集" value={location.origin + "/willow/#year/" + year} />
      </div>
      <input
        type="search"
        aria-label="在本年查找"
        placeholder="寻一个人，或一句话"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {!entries.length && <p>这一年没有找到相应的笺。</p>}
      {entries.map((n) => (
        <button type="button" key={n.id} className="w-row" onClick={() => read(n.id)}>
          <time>{dotted(n.date.slice(5))}</time>
          <span>
            {n.title || n.hint}
            <small>
              {n.branch} · {n.kind === "sealed" ? "密笺" : n.author}
              {n.parent ? " · 续笺" : ""}
            </small>
          </span>
          <Ink name="send" />
        </button>
      ))}
    </>
  );
}
