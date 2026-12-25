import { useCallback, useEffect, useState, type SubmitEvent } from "react";
import {
  branches,
  connected,
  localDay,
  rehearsal,
  willow,
  type Branch,
  type Invitation,
  type Note,
  type Post,
} from "./api";
import { Ink } from "./Ink";
import { Copy, Entry } from "./Reading";

export interface Panel {
  mode: "owner" | "invite" | "write" | "drift";
  parent?: Note;
  branch?: Branch;
  prompt?: string;
  token?: string;
}
interface Props {
  panel: Panel;
  records: Note[];
  posts: Post[];
  owner: boolean;
  setOwner: (v: boolean) => void;
  choose: (next: Panel) => void;
  refresh: () => Promise<void>;
  read: (id: string) => void;
  close: () => void;
}

// Send a single, re-encoded illustration without camera metadata.
async function illustration(file: File) {
  if (!file.size) return;
  if (file.size > 12 * 1024 * 1024 || !/^image\/(webp|jpeg|png)$/.test(file.type))
    throw new Error("请选择 12 MB 以内的 JPG、PNG 或 WebP。");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("这张图没有读出来，请换一张。");
  });
  try {
    const canvas = document.createElement("canvas");
    for (const max of [1200, 900, 640, 420]) {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/webp", 0.78);
      if (result.startsWith("data:image/webp;") && result.length <= 218470) return result;
    }
    throw new Error("当前浏览器未能压缩插图，请换一张或不附图。");
  } finally {
    bitmap.close();
  }
}

function Branches({ initial }: { initial?: Branch }) {
  return (
    <label>
      系在哪一枝
      <select name="branch" defaultValue={initial || "故交"}>
        {branches.map((b) => (
          <option key={b}>{b}</option>
        ))}
      </select>
    </label>
  );
}
function Fields({ panel, posts, invited }: { panel: Panel; posts: Post[]; invited?: Invitation }) {
  const [sealed, seal] = useState(false);
  const tomorrow = new Date(localDay() + "T00:00:00Z");
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return (
    <>
      {!invited && !panel.parent && <Branches initial={panel.branch} />}
      <label>
        笺题
        <input name="title" required maxLength={60} placeholder="那天，我们……" />
      </label>
      <div className="w-pair">
        <label>
          日期
          <input name="date" type="date" defaultValue={localDay()} required />
        </label>
        <label>
          地点<small>选填</small>
          <input name="place" maxLength={60} />
        </label>
      </div>
      <label>
        正文
        <textarea required name="body" rows={4} maxLength={3000} placeholder="趁还记得，写下当时的一句话。" />
      </label>
      <label>
        落款
        <input
          name="author"
          required
          maxLength={24}
          defaultValue={invited ? "" : "柳含知"}
          placeholder="写下你的名字或昵称"
        />
      </label>
      <details>
        <summary>附图、GitHub 与相关足迹</summary>
        <label>
          插图<small>压缩后公开，请先征得照片中朋友的同意</small>
          <input type="file" name="photo" accept="image/png,image/jpeg,image/webp" />
        </label>
        <label>
          GitHub 用户名
          <input name="github" maxLength={40} placeholder="@username" />
        </label>
        <label>
          相关篇目
          <select name="link">
            <option value="">不关联</option>
            <option value="/chores/making/">造物录</option>
            {posts.map((p) => (
              <option key={p.href} value={p.href}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <div className="w-pair">
          <label>
            城市纬度
            <input name="lat" type="number" min="-85" max="85" step=".00000001" placeholder="34.26" />
          </label>
          <label>
            城市经度
            <input name="lon" type="number" min="-180" max="180" step=".00000001" placeholder="117.19" />
          </label>
        </div>
      </details>
      {!invited && (
        <label className="w-checkbox">
          <input type="checkbox" checked={sealed} onChange={(e) => seal(e.target.checked)} />
          打结封成密笺
        </label>
      )}
      {sealed && (
        <>
          <label>
            笺背暗号
            <input name="hint" required maxLength={80} placeholder="留给明年春天的你" />
          </label>
          <label>
            最早解结日
            <input name="unlockOn" type="date" required min={tomorrow.toISOString().slice(0, 10)} />
          </label>
          <small>只展示暗号、枝名与日期，到期后需园主亲手解结。数据库管理员仍可读原文。</small>
        </>
      )}
      <button type="submit" className="w-solid">
        {invited ? "落款寄出" : sealed ? "封存密笺" : panel.parent ? "再系一枚" : "系上柳枝"}
      </button>
    </>
  );
}

export function Desk({ panel, records, posts, owner, setOwner, choose, refresh, read, close }: Props) {
  const { mode, token, parent } = panel;
  const [queue, setQueue] = useState<Note[]>();
  const [invite, setInvite] = useState<Invitation>();
  const [link, setLink] = useState<{ token: string; expires: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [draft, setDraft] = useState("");
  const [confirmed, confirm] = useState("");
  const context = parent || (invite?.parent && records.find((n) => n.id === invite.parent));
  const show = useCallback(
    (e: unknown) => setError(e instanceof Error ? e.message : "没有完成，请再试一次。"),
    [],
  );
  useEffect(() => {
    if (token) void willow.lookup(token).then(setInvite).catch(show);
    if (owner && mode === "owner") void willow.queue().then(setQueue).catch(show);
  }, [token, mode, owner, show]);
  async function attempt(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      show(e);
    } finally {
      setBusy(false);
    }
  }
  function review(id: string, approve: boolean) {
    void attempt(async () => {
      await willow.review(id, approve);
      setQueue((old) => old?.filter((n) => n.id !== id));
      confirm("");
      await refresh();
    });
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (key: string) => String(values.get(key) || "").trim();
    void attempt(async () => {
      if (mode === "owner") {
        await willow.login(field("email"), String(values.get("password")));
        setOwner(true);
        await refresh();
        if (panel.prompt || panel.parent || panel.branch) choose({ ...panel, mode: "invite" });
        return;
      }
      if (mode === "invite") {
        if (owner) setLink(await willow.invite(parent?.branch || (field("branch") as Branch), parent?.id));
        else {
          const secret = field("code").split("#invite/").pop()!;
          if (!/^[a-f0-9]{32}$/.test(secret)) throw new Error("请粘贴完整的邀请链接或口令。");
          choose({ mode: "write", token: secret });
        }
        return;
      }
      const entry: Partial<Note> = { body: field("body"), author: field("author"), kind: "flutter" };
      if (mode === "write") {
        const lat = field("lat"),
          lon = field("lon");
        if (!!lat !== !!lon) throw new Error("请同时填写经纬度，或将两项都留空。");
        Object.assign(entry, {
          kind: field("unlockOn") ? "sealed" : "note",
          branch: invite?.branch || parent?.branch || field("branch"),
          parent: invite?.parent || parent?.id,
          date: field("date"),
          title: field("title"),
          place: field("place"),
          photo: await illustration(values.get("photo") as File),
          github: field("github"),
          link: field("link"),
          map: lat ? "/chores/map/?station=" + Number(lat) + "," + Number(lon) : undefined,
          hint: field("hint"),
          unlockOn: field("unlockOn"),
        });
      }
      const { id } = await willow.submit(entry, token);
      if (owner && !token) {
        await refresh();
        read(id);
      } else {
        if (token) history.replaceState(history.state, "", location.pathname);
        setDone("笺已寄到柳含知案头，待园主读过并通过后，才会公开。");
      }
    });
  }
  if (done)
    return (
      <>
        <h2>{mode === "invite" ? "已收回邀请" : "已落款"}</h2>
        <p role="status">{done}</p>
        <button type="button" className="w-solid" onClick={close}>
          回到柳下
        </button>
      </>
    );
  const login = (
    <button
      type="button"
      className="w-line"
      onClick={() => choose({ ...panel, mode: "owner", prompt: panel.prompt || "折枝相邀" })}
    >
      园主登录
    </button>
  );
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {rehearsal && <small>仅供本机试用，数据会在服务重启时清空。请勿填写真实密码或私密内容。</small>}
        {mode === "owner" &&
          (owner ? (
            <>
              <h2>园主案头</h2>
              <div className="w-actions">
                <button type="button" onClick={() => choose({ mode: "write" })}>
                  <Ink name="pen" />
                  写一笺
                </button>
                <button type="button" onClick={() => choose({ mode: "invite" })}>
                  <Ink name="branch" />
                  折枝相邀
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void attempt(async () => {
                      await willow.logout();
                      setOwner(false);
                      close();
                    })
                  }
                >
                  退出
                </button>
              </div>
              <p>待阅 {queue?.length ?? "…"}</p>
              {queue?.map((n) => (
                <div className="w-review" key={n.id}>
                  {n.parent && <small>续《{records.find((old) => old.id === n.parent)?.title}》</small>}
                  <Entry n={n} posts={posts} />
                  <div className="w-actions">
                    <button
                      type="button"
                      onClick={() => (confirmed === n.id ? review(n.id, false) : confirm(n.id))}
                    >
                      {confirmed === n.id ? "确认退回并删除" : "退回"}
                    </button>
                    <button type="button" className="w-solid" onClick={() => review(n.id, true)}>
                      通过并公开
                    </button>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <>
              <h2>园主登录</h2>
              {connected ? (
                <>
                  <label>
                    邮箱
                    <input name="email" type="email" autoComplete="username" required />
                  </label>
                  <label>
                    密码
                    <input name="password" type="password" autoComplete="current-password" required />
                  </label>
                  <button type="submit" className="w-solid">
                    登录
                  </button>
                </>
              ) : (
                <p>当前为静态读本。园主配置 Supabase 后可启用共写、收笺和审核。</p>
              )}
            </>
          ))}
        {mode === "invite" && (
          <>
            <h2>折枝相邀</h2>
            {panel.prompt && panel.prompt !== "折枝相邀" && <p>{panel.prompt}</p>}
            {context && <p>续在《{context.title}》之后</p>}
            {owner ? (
              link ? (
                <>
                  <p>柳含知折了一枝，邀你系一枚笺。</p>
                  <small>
                    {rehearsal ? "在本机另一浏览器打开链接。" : "请私发给一位朋友。"}限用一次，
                    {localDay(link.expires)} 到期。
                  </small>
                  <input
                    aria-label="邀请链接"
                    readOnly
                    onFocus={(e) => e.target.select()}
                    value={location.origin + "/willow/#invite/" + link.token}
                  />
                  <div className="w-actions">
                    <Copy value={location.origin + "/willow/#invite/" + link.token} label="复制邀请链接" />
                    <Copy value={link.token} label="复制口令" />
                    <button
                      type="button"
                      onClick={() =>
                        void attempt(async () => {
                          const r = await willow.revoke(link.token);
                          setDone(r.revoked ? "这条链接与口令已失效。" : "邀请已用过或已失效。");
                        })
                      }
                    >
                      收回邀请
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {!parent && <Branches initial={panel.branch} />}
                  <p>朋友凭链接落款，无须登录。你读过并通过之后，笺才会挂上枝头。</p>
                  <button type="submit" className="w-solid">
                    生成邀请
                  </button>
                </>
              )
            ) : (
              <>
                <p>园主可折一枝柳，邀朋友写下共同的回忆。来信经园主读过并通过后公开。</p>
                {connected ? (
                  <>
                    <label>
                      已有邀请
                      <input name="code" placeholder="粘贴链接或口令" required />
                    </label>
                    <div className="w-actions">
                      <button type="submit" className="w-solid">
                        赴约
                      </button>
                      {login}
                    </div>
                  </>
                ) : (
                  <p>本站尚未开通在线共写。你也可以先写一张飘笺，复制后私下寄给园主。</p>
                )}
                <button type="button" className="w-line" onClick={() => choose({ mode: "drift" })}>
                  路过这里，留一枚飘笺
                </button>
              </>
            )}
          </>
        )}
        {mode === "write" && (
          <>
            {token ? (
              <>
                <h2>见字如晤</h2>
                {invite ? (
                  <>
                    <p>柳含知折了一枝，邀你系一枚笺。</p>
                    <small>
                      {invite.branch}枝 · {localDay(invite.expires)} 前有效 · 审核后公开
                    </small>
                  </>
                ) : (
                  !error && <p>正在展开邀请…</p>
                )}
              </>
            ) : (
              <h2>{parent ? "续一笺" : "写一笺"}</h2>
            )}
            {context && (
              <blockquote>
                续《{context.title}》<p>{context.body?.slice(0, 180)}</p>
              </blockquote>
            )}
            {(invite || (!token && owner)) && <Fields panel={panel} posts={posts} invited={invite} />}
          </>
        )}
        {mode === "drift" && (
          <>
            <h2>写飘笺</h2>
            <p>
              {!connected
                ? "在线信箱尚未开放，写好后可复制给园主。"
                : owner
                  ? "这张飘笺会直接公开。"
                  : "飘笺随风停在枝旁，园主通过后公开。"}
            </p>
            <label>
              留一两句话
              <textarea
                maxLength={140}
                name="body"
                rows={4}
                value={draft}
                required
                onChange={(e) => setDraft(e.target.value)}
              />
              <small>{draft.length} / 140</small>
            </label>
            {connected ? (
              <>
                <label>
                  落款
                  <input name="author" maxLength={24} placeholder="过客" />
                </label>
                <button type="submit" className="w-solid">
                  寄出飘笺
                </button>
              </>
            ) : (
              draft.trim() && <Copy value={draft} label="复制这句话" />
            )}
          </>
        )}
      </fieldset>
      {busy && <small role="status">稍候…</small>}
      {error && (
        <p className="w-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
