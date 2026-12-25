import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Ink, Knot } from "./Ink";
import type { Note } from "./api";

// Each tie starts on a visible fork of the 1672 × 941 painting. Extra leaves
// form another view of the same bough, never a smaller/unreadable paper.
const stems = [
  [566, 299, 61, -3],
  [652, 268, 190, -3],
  [729, 259, 96, 4],
  [818, 268, 67, 3],
  [911, 275, 205, -4],
  [1000, 229, 94, 2],
  [1093, 201, 202, 5],
  [1190, 225, 66, -3],
  [1282, 343, 133, 4],
  [1364, 376, 129, -2],
  [1473, 402, 36, 1],
];
const places = [5, 1, 9, 3, 7, 0, 6, 4, 10];
export const perPage = places.length;
const empty = ["留给下一次重逢", "等一件未曾料到的好事"];
interface Leaf {
  root: Note;
  show: Note;
  count: number;
}
interface TreeProps {
  leaves: Leaf[];
  flutter?: Note;
  turn: number;
  wind: string;
  choose: (id: string) => void;
  invite: (prompt: string) => void;
  flip: (page: number) => void;
}
const home = { z: 1, x: 0, y: 0 };
function measure(points: Map<number, number[]>) {
  const [a, b = a] = [...points.values()];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, distance: Math.hypot(a[0] - b[0], a[1] - b[1]) };
}

export default function Tree({ leaves, turn, wind, flutter, choose, invite, flip }: TreeProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, number[]>());
  const moved = useRef(false);
  const [view, setView] = useState(home);
  const pages = Math.ceil(leaves.length / perPage);
  const page = Math.max(0, Math.min(turn, pages - 1));
  const current = leaves.slice(page * perPage, (page + 1) * perPage);
  const zoom = useCallback((factor: number, cx = 0, cy = 0, dx = 0, dy = 0) => {
    const { width, height } = viewport.current!.getBoundingClientRect();
    setView((old) => {
      const z = Math.min(3, Math.max(1, old.z * factor));
      const limit = (n: number, d: number) => Math.sign(n) * Math.min(Math.abs(n), ((z - 1) * d) / 2);
      return {
        z,
        x: limit(cx + ((old.x - cx) * z) / old.z + dx, width),
        y: limit(cy + ((old.y - cy) * z) / old.z + dy, height),
      };
    });
  }, []);
  useEffect(() => {
    const box = viewport.current!;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      const b = box.getBoundingClientRect();
      zoom(
        Math.exp(-Math.sign(e.deltaY) * 0.14),
        e.clientX - b.x - b.width / 2,
        e.clientY - b.y - b.height / 2,
      );
    }
    box.addEventListener("wheel", wheel, { passive: false });
    return () => box.removeEventListener("wheel", wheel);
  }, [zoom]);
  function move(e: PointerEvent) {
    const track = pointers.current;
    if (!track.has(e.pointerId)) return;
    const before = measure(track);
    const [x, y] = track.get(e.pointerId)!;
    if (!moved.current && Math.hypot(x - e.clientX, y - e.clientY) < 5) return;
    moved.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    track.set(e.pointerId, [e.clientX, e.clientY]);
    const after = measure(track);
    const b = e.currentTarget.getBoundingClientRect();
    zoom(
      before.distance ? after.distance / before.distance : 1,
      before.x - b.x - b.width / 2,
      before.y - b.y - b.height / 2,
      after.x - before.x,
      after.y - before.y,
    );
  }
  const release = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };
  function tie(index: number, leaf?: Leaf, blank = 0) {
    const [x, y, drop, angle] = stems[index];
    const entry = leaf?.show;
    const seal = entry?.kind === "sealed";
    const label = seal ? "密笺" : entry?.title;
    const name = entry ? label + " · " + entry.branch + " · " + entry.date : empty[blank];
    const style = {
      left: x / 16.72 + "%",
      top: y / 9.41 + "%",
      "--cord": drop / 16.72 + "cqw",
      "--skew": angle + "deg",
      "--delay": -1.8 * index + "s",
    } as CSSProperties;
    return (
      <div
        key={leaf?.root.id ?? "empty" + blank}
        style={style}
        className={
          "w-tie" +
          (entry ? "" : " is-empty") +
          (wind && leaf && (leaf.root.id === wind || entry?.id === wind) ? " is-chosen" : "")
        }
      >
        <span className="w-string" />
        <button
          type="button"
          className="w-slip"
          title={name}
          aria-label={leaf && leaf.count > 1 ? name + " · 共 " + leaf.count + " 枚" : name}
          onClick={() => (entry ? choose(entry.id) : invite(empty[blank]))}
        >
          <Knot />
          {entry ? (
            <>
              <span className={"w-paper" + (seal ? " is-sealed" : "")}>
                <span>
                  {label && Array.from(label).length > 7 ? Array.from(label).slice(0, 6).join("") + "…" : label}
                </span>
                <i>{seal ? "结" : entry.branch}</i>
              </span>
              {leaf!.count > 1 && (
                <span className="w-tail" aria-hidden="true">
                  {leaf!.count}
                </span>
              )}
            </>
          ) : (
            <span className="w-ring" aria-hidden="true">
              ＋
            </span>
          )}
        </button>
      </div>
    );
  }
  return (
    <>
      <div
        className={"w-view" + (wind ? " blowing" : "")}
        ref={viewport}
        data-zoomed={view.z > 1}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if (!pointers.current.size) moved.current = false;
          pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
        }}
        onPointerLeave={release}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerMove={move}
        onClickCapture={(e) => {
          if (e.detail && moved.current) e.stopPropagation();
        }}
      >
        <div
          className="w-camera"
          style={{ transform: "translate(" + view.x + "px," + view.y + "px) scale(" + view.z + ")" }}
        >
          <div className="w-land">
            <div className="w-wash" />
            {current.map((leaf, i) => tie(places[i], leaf))}
            {tie(2)}
            {tie(8, undefined, 1)}
            {flutter && (
              <button type="button" className="w-drift" onClick={() => choose(flutter.id)}>
                <Ink name="pen" />
                {Array.from(flutter.body!).slice(0, 12).join("")}
                {flutter.body!.length > 12 ? "…" : ""}
              </button>
            )}
          </div>
        </div>
      </div>
      <footer className="w-bottom">
        {pages > 1 ? (
          <div className="w-pager">
            <button type="button" aria-label="前一枝" onClick={() => flip((page - 1 + pages) % pages)}>
              <Ink name="back" />
            </button>
            {"第 " + (page + 1) + " 枝 / " + pages}
            <button type="button" aria-label="后一枝" onClick={() => flip((page + 1) % pages)}>
              <Ink name="send" />
            </button>
          </div>
        ) : (
          <span>
            {leaves.length ? "点笺展读" : "这一枝尚空，等人来系笺"}
            <em> · </em>点绳相邀
          </span>
        )}
        <div className="w-zoom">
          <button type="button" aria-label="缩小" disabled={view.z === 1} onClick={() => zoom(0.8)}>
            −
          </button>
          <button type="button" aria-label="回到全景" title="回到全景" onClick={() => setView(home)}>
            {+view.z.toFixed(1) + "×"}
          </button>
          <button type="button" aria-label="放大" disabled={view.z === 3} onClick={() => zoom(1.25)}>
            ＋
          </button>
        </div>
      </footer>
    </>
  );
}
