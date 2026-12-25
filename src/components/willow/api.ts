export const branches = ["故交", "同行", "远游", "独坐", "未寄"] as const;
export type Branch = (typeof branches)[number];
export interface Note {
  id: string;
  branch: Branch;
  kind: "note" | "sealed" | "flutter";
  date: string;
  parent?: string;
  title?: string;
  body?: string;
  author?: string;
  place?: string;
  github?: string;
  photo?: string;
  link?: string;
  map?: string;
  hint?: string;
  unlockOn?: string;
  sealedAt?: string;
  openedAt?: string;
}
export interface Invitation {
  branch: Branch;
  parent?: string;
  expires: string;
}
export interface Post {
  href: string;
  title: string;
}
export const localDay = (when?: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(when ? new Date(when) : Date.now());

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
export const connected = !!(url && key && !url.includes("your-project.supabase"));
export const rehearsal = import.meta.env.DEV && /^http:\/\/127\.0\.0\.1:/.test(url || "");
async function createClient() {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key, {
    auth: { storageKey: "hanliu-willow", detectSessionInUrl: false, storage: sessionStorage },
  });
}
let connection: ReturnType<typeof createClient> | undefined;
function client() {
  if (!connected) throw new Error("共写尚未开放。目前可以读笺，也可把寄语复制给园主。");
  connection ??= createClient();
  return connection;
}
async function rpc<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
  const db = await client();
  const { data, error } = await db.rpc("willow_" + method, args).abortSignal(AbortSignal.timeout(18000));
  if (error) {
    if (/[\u4e00-\u9fff]/.test(error.message)) throw new Error(error.message);
    throw new Error(error.code === "42501" ? "请重新以园主身份登录。" : "暂时连不上柳下的信箱，请稍后再试。");
  }
  return data as T;
}
export const willow = {
  list: () => rpc<Note[]>("list"),
  photo: (id: string) => rpc<string>("photo", { id }),
  invite: (branch: Branch, parent?: string) =>
    rpc<{ token: string; expires: string }>("invite", { branch, parent: parent || null }),
  lookup: (token: string) => rpc<Invitation>("lookup", { token }),
  revoke: (token: string) => rpc<{ revoked: boolean }>("revoke", { token }),
  submit: (entry: Partial<Note>, token?: string) =>
    rpc<{ id: string }>("submit", { entry, token: token || null }),
  queue: () => rpc<Note[]>("queue"),
  review: (id: string, approve: boolean) => rpc("review", { id, approve }),
  unlock: (id: string) => rpc("unlock", { id }),
  async isOwner() {
    if (!connected || !(await (await client()).auth.getSession()).data.session) return false;
    return rpc<boolean>("owner");
  },
  async login(email: string, password: string) {
    const db = await client();
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw new Error("登录未成功，请检查邮箱和密码。");
    if (!(await willow.isOwner())) {
      await willow.logout();
      throw new Error("此账号没有园主权限。");
    }
  },
  async logout() {
    await (await client()).auth.signOut({ scope: "local" });
  },
};
export async function linkedNotes(path: string): Promise<{ id: string; title: string }[]> {
  if (!connected) return [];
  return rpc<{ id: string; title: string }[]>("linked", { path }).catch(() => []);
}
