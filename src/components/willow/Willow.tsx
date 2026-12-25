import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { branches, connected, willow, type Note, type Branch, type Post } from "./api";
import { Ink } from "./Ink";
import Tree, { perPage } from "./Tree";
import { Archive, Letter, Sheet } from "./Reading";
import { Desk, type Panel } from "./Desk";
import "./willow.css";

type View = Panel | { mode: "read" | "year"; id: string } | { mode: "flutter" };
const relation = ["全部", ...branches] as const;
const byDate = (a: Note, b: Note) => b.date.localeCompare(a.date);
const rootOf = (n: Note) => n.parent || n.id;
const pathOf = (n: Note) => "#note/" + n.id;
function filterHash(mode: string, value: string) {
  return value === "全部" ? "" : (mode === "branch" ? "#branch/" : "#year-filter/") + encodeURIComponent(value);
}

export default function Willow({ seeds, posts }: { seeds: Note[]; posts: Post[] }) {
  const [records, setRecords] = useState(seeds);
  const [load, setLoad] = useState(connected ? "loading" : "ready");
  const [owner, setOwner] = useState(false);
  const [mode, setMode] = useState<"branch" | "year">("branch");
  const [filter, setFilter] = useState("全部");
  const [turn, setTurn] = useState(0);
  const [wind, setWind] = useState("");
  const last = useRef("");
  const timer = useRef(0);
  const [panel, setPanel] = useState<View | null>(null);
  const notes = useMemo(() => records.filter((n) => n.kind !== "flutter"), [records]);
  const flutters = records.filter((n) => n.kind === "flutter").sort(byDate);
  const years = [...new Set(notes.map((n) => n.date.slice(0, 4)))].sort().reverse();
  const options = mode === "year" ? ["全部", ...years] : relation;
  const leaves = useMemo(() => {
    const chains = new Map<string, Note[]>();
    for (const n of notes) {
      const key = rootOf(n);
      if (!chains.has(key)) chains.set(key, []);
      chains.get(key)!.push(n);
    }
    return [...chains.values()]
      .flatMap((chain) => {
        const root = chain.find((n) => !n.parent) || chain[0];
        const match = (n: Note) =>
          filter === "全部" || (mode === "year" ? n.date.startsWith(filter) : n.branch === filter);
        const show = match(root) ? root : chain.find(match);
        return show ? [{ root, show, count: chain.length }] : [];
      })
      .reverse();
  }, [mode, filter, notes]);
  const current = panel?.mode === "read" ? records.find((n) => n.id === panel.id) : undefined;
  const selected = branches.find((b) => b === filter);
  function address(hash = "") {
    history.replaceState(history.state, "", location.pathname + location.search + hash);
  }
  function stopWind() {
    clearTimeout(timer.current);
    setWind("");
  }
  function choose(next: View | null) {
    stopWind();
    setPanel(next);
    if (next?.mode === "read") address("#note/" + next.id);
    else if (next?.mode === "year") address("#year/" + next.id);
    else if (next?.mode === "write" && next.token) address("#invite/" + next.token);
    else address(filterHash(mode, filter));
  }
  function group(next: typeof mode, key: string) {
    stopWind();
    setMode(next);
    setFilter(key);
    setTurn(0);
    address(filterHash(next, key));
  }
  const refresh = useCallback(async () => {
    if (!connected) return;
    try {
      setRecords([...seeds, ...(await willow.list())]);
      setLoad("ready");
    } catch {
      setLoad("broken");
    }
  }, [seeds]);
  useEffect(() => {
    function route() {
      const [type, raw] = location.hash.slice(1).split("/");
      let id = "";
      try {
        id = decodeURIComponent(raw || "");
      } catch {
        return;
      }
      if (type === "note" && id) setPanel({ mode: "read", id });
      else if (type === "year" && /^\d{4}$/.test(id)) setPanel({ mode: "year", id });
      else if (type === "invite" && id) setPanel({ mode: "write", token: id });
      else {
        setPanel(null);
        if (type === "branch" && branches.some((b) => b === id)) {
          setMode("branch");
          setFilter(id);
        } else if (type === "year-filter" && /^\d{4}$/.test(id)) {
          setMode("year");
          setFilter(id);
        } else setFilter("全部");
      }
    }
    route();
    void refresh();
    void willow
      .isOwner()
      .then(setOwner)
      .catch(() => setOwner(false));
    window.addEventListener("hashchange", route);
    return () => {
      window.removeEventListener("hashchange", route);
      clearTimeout(timer.current);
    };
  }, [refresh]);
  function read(id: string) {
    choose({ mode: "read", id });
  }
  function invite(prompt?: string, parent?: Note) {
    choose({ mode: "invite", branch: parent?.branch || selected, parent, prompt });
  }
  const candidates = notes.filter(
    (n) =>
      n.kind === "note" &&
      (filter === "全部" || (mode === "year" ? n.date.startsWith(filter) : n.branch === filter)),
  );
  function blow() {
    if (!candidates.length || wind) return;
    const pool = candidates.length > 1 ? candidates.filter((n) => n.id !== last.current) : candidates;
    const target = pool[Math.floor(Math.random() * pool.length)];
    last.current = target.id;
    setTurn(Math.floor(leaves.findIndex((l) => l.root.id === rootOf(target)) / perPage));
    setWind(rootOf(target));
    timer.current = window.setTimeout(
      () => read(target.id),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 880,
    );
  }
  const close = () => choose(null);
  const enter = (branch: Branch, parent?: Note) => choose({ mode: "write", branch, parent });
  const thread = current
    ? records
        .filter((n) => rootOf(n) === rootOf(current))
        .sort((a, b) => Number(!!a.parent) - Number(!!b.parent) || byDate(b, a))
    : [];
  const stamp =
    panel?.mode === "read"
      ? "读笺"
      : panel?.mode === "year"
        ? "折柳集"
        : panel?.mode === "flutter"
          ? "飘笺"
          : panel?.mode === "invite"
            ? "折枝相邀"
            : panel?.mode === "write"
              ? "系笺"
              : panel?.mode === "drift"
                ? "写飘笺"
                : "园主";
  return (
    <div className="willow">
      <Tree
        key={[mode, filter, turn, wind].join("-")}
        leaves={leaves}
        wind={wind}
        turn={turn}
        invite={invite}
        choose={read}
        flutter={flutters[0]}
        flip={(n) => {
          stopWind();
          setTurn(n);
        }}
      />
      <header className="w-header">
        <a href="/">
          <Ink name="back" />
          返回庭院
        </a>
        <nav aria-label="折柳">
          <button type="button" onClick={() => choose({ mode: "year", id: years[0] })}>
            <Ink name="book" />
            折柳集
          </button>
          <button type="button" onClick={() => choose({ mode: "flutter" })}>
            <Ink name="pen" />
            飘笺{flutters.length > 0 && <sup>{flutters.length}</sup>}
          </button>
          <button
            type="button"
            aria-label={owner ? "园主案头" : "园主登录"}
            title={owner ? "园主案头" : "园主登录"}
            onClick={() => choose({ mode: "owner" })}
            className={owner ? "active" : ""}
          >
            <Ink name="owner" />
          </button>
        </nav>
      </header>
      <section className="w-story">
        <div className="w-title">
          <h1>
            折柳<span aria-hidden="true">含知</span>
          </h1>
          <p>昔我往矣，杨柳依依。</p>
        </div>
        <fieldset className="w-switch" aria-label="分枝方式">
          <button type="button" aria-pressed={mode === "branch"} onClick={() => group("branch", "全部")}>
            按关系
          </button>
          <button type="button" aria-pressed={mode === "year"} onClick={() => group("year", "全部")}>
            按年份
          </button>
        </fieldset>
        <fieldset className="w-branches" aria-label="选一枝">
          {options.map((key) => {
            const count = notes.filter(
              (n) => key === "全部" || (mode === "year" ? n.date.startsWith(key) : n.branch === key),
            ).length;
            return (
              <button type="button" key={key} aria-pressed={key === filter} onClick={() => group(mode, key)}>
                <Ink name={mode === "year" && key !== "全部" ? "time" : (key as (typeof relation)[number])} />
                {key}
                <small>{count}</small>
              </button>
            );
          })}
        </fieldset>
        <div className="w-tools">
          <button
            type="button"
            className="w-wind"
            onClick={blow}
            disabled={!candidates.length}
            aria-busy={!!wind}
          >
            <Ink name="wind" />
            起风了
          </button>
          <button type="button" onClick={() => invite()}>
            <Ink name="branch" />
            折枝相邀
          </button>
        </div>
      </section>
      {load === "broken" && (
        <button type="button" className="w-retry" onClick={refresh}>
          暂只展示旧文摘笺 · 重新收笺
        </button>
      )}
      {panel && (
        <Sheet
          key={stamp + ("id" in panel ? panel.id : "token" in panel ? panel.token : "")}
          label={stamp}
          close={close}
        >
          {panel.mode === "read" ? (
            current ? (
              <Letter
                current={current}
                chain={thread}
                records={records}
                posts={posts}
                owner={owner}
                refresh={refresh}
                write={enter}
                invite={(parent) => invite(undefined, parent)}
              />
            ) : (
              <p>
                {load === "loading"
                  ? "正在取笺…"
                  : load === "broken"
                    ? "暂时无法取笺。"
                    : "这枚笺尚未公开，或已移走。"}
              </p>
            )
          ) : panel.mode === "year" ? (
            <Archive
              notes={notes}
              year={panel.id}
              years={years}
              select={(id) => choose({ mode: "year", id })}
              read={read}
            />
          ) : panel.mode === "flutter" ? (
            <>
              <h2>飘笺</h2>
              <p>留一两句话，让风带给路过柳下的人。</p>
              <button type="button" className="w-solid" onClick={() => choose({ mode: "drift" })}>
                <Ink name="pen" />
                写一枚飘笺
              </button>
              {flutters.map((n) => (
                <a
                  key={n.id}
                  href={pathOf(n)}
                  className="w-row"
                  onClick={(e) => {
                    e.preventDefault();
                    read(n.id);
                  }}
                >
                  <span>
                    {n.body}
                    <small>
                      {n.author} · {n.date}
                    </small>
                  </span>
                  <Ink name="send" />
                </a>
              ))}
            </>
          ) : (
            <Desk
              panel={panel as Panel}
              records={records}
              posts={posts}
              owner={owner}
              setOwner={setOwner}
              choose={choose}
              refresh={refresh}
              read={read}
              close={close}
            />
          )}
        </Sheet>
      )}
    </div>
  );
}
