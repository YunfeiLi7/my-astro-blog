// Run with Node and the isolated dependency described in docs/willow-supabase.md.
// Uses an ephemeral PostgreSQL database. No HTTP requests, real tokens or live data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { PGlite } = createRequire(resolve(process.argv[2] ?? ".", "package.json"))("@electric-sql/pglite");
const db = new PGlite();
const migration = readFileSync(new URL("../supabase/migrations/willow.sql", import.meta.url), "utf8");
const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const login = (id = "") => db.exec(`
  reset role;
  set role ${id ? "authenticated" : "anon"};
  set request.jwt.claim.sub = '${id}';
`);
const rpc = async (name, ...args) => {
  const placeholders = args.map((_, i) => "$" + (i + 1)).join(",");
  const q = await db.query(`select public.willow_${name}(${placeholders}) as value`, args);
  return q.rows[0].value;
};
const submit = (entry, token) => rpc("submit", JSON.stringify(entry), token ?? null);
const photo = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAQAAAAfQ//73v/+BiOh/AAA=";
const note = {
  kind: "note", title: "檐雨", date: "2026-01-26", author: "甲", branch: "故交",
  body: "共同写下的正文", photo, github: "@a-1", place: "徐州",
  link: "/blog/中文名/#旧事", map: "/chores/map/?station=34.26,117.18",
};
const flutter = { kind: "flutter", body: "一张飘笺" };

try {
  // Simulate Supabase Auth, PostgREST claims and direct default grants.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    insert into auth.users values ('${owner}'), ('${other}');
    alter default privileges grant execute on functions to anon, authenticated;
  `);
  await db.exec(migration);
  await db.exec(`insert into willow_private.owners values ('${owner}')`);
  await db.exec(migration);

  for (const id of ["", other]) {
    await login(id);
    assert.equal(await rpc("owner"), false);
    assert.deepEqual(await rpc("list"), []);
    await assert.rejects(db.query("select * from willow_private.entries"), /permission denied/);
    await assert.rejects(submit(note), /邀请/);
    const denied = id ? /园主/ : /permission denied/;
    await assert.rejects(rpc("queue"), denied);
    await assert.rejects(rpc("invite", "故交", null), denied);
    await assert.rejects(rpc("review", "x", true), denied);
    await assert.rejects(rpc("unlock", "x"), denied);
    await assert.rejects(rpc("revoke", "x"), denied);
  }
  console.log("PASS migration rerun, anonymous and authenticated non-owner permissions");

  await login(owner);
  assert.equal(await rpc("owner"), true);
  for (const patch of [
    { title: "  " }, { date: "2026-02-30" }, { body: "a".repeat(3001) }, { branch: null },
    { github: "bad/slug" }, { link: "https://example.org/" }, { map: "/blog/../bad" },
    { photo: "data:image/svg+xml,svg" }, { photo: photo.slice(0, -1) + "A".repeat(220001) },
  ]) await assert.rejects(submit({ ...note, ...patch }));
  const { id: root } = await submit({ ...note, link: null, map: null, photo: null });
  await assert.rejects(rpc("invite", "远游", root), /续写/);
  const { token } = await rpc("invite", "故交", root);
  const revoked = await rpc("invite", "同行", null);
  assert.equal((await rpc("revoke", revoked.token)).revoked, true);
  const expired = await rpc("invite", "独坐", null);
  await db.exec(`reset role; update willow_private.invites set expires = now() where branch = '独坐'`);
  await login();
  for (const invalid of [revoked.token, expired.token, "invalid"]) {
    await assert.rejects(rpc("lookup", invalid), /失效/);
    await assert.rejects(submit(note, invalid), /失效/);
  }
  const invited = { ...note, parent: root };
  await assert.rejects(submit(note, token), /受邀/);
  await assert.rejects(submit({ ...invited, branch: "同行" }, token), /受邀/);
  await assert.rejects(submit({ ...invited, kind: "sealed" }, token), /受邀/);
  await assert.rejects(submit({ ...invited, body: "" }, token), /正文/);
  assert.equal((await rpc("lookup", token)).parent, root);
  const { id: child } = await submit({ ...invited, published: "true", id: "custom" }, token);
  assert.notEqual(child, "custom");
  await assert.rejects(submit(invited, token), /失效/);
  await assert.rejects(rpc("lookup", token), /失效/);
  assert.equal((await rpc("list")).length, 1);
  assert.equal(await rpc("photo", child), null);
  assert.deepEqual(await rpc("linked", note.map), []);
  console.log("PASS validation, branch binding, expiry, revocation, retry and single use");

  await login(owner);
  const [queued] = await rpc("queue");
  assert.equal(queued.id, child);
  assert.equal(queued.photo, "stored");
  assert.equal(queued.published, undefined);
  assert.equal(await rpc("photo", child), photo);
  await rpc("review", child, true);
  await assert.rejects(rpc("review", child, false), /待阅/);
  await assert.rejects(rpc("invite", "故交", child), /续写/);
  const seed = await rpc("invite", "故交", "seed-test");
  await login();
  const visible = (await rpc("list")).find((item) => item.id === child);
  assert.equal(visible.parent, root);
  assert.equal(visible.github, "a-1");
  assert.equal(visible.photo, "stored");
  assert.equal(await rpc("photo", child), photo);
  for (const path of ["/blog/中文名", "/blog/中文名/#其他", note.map]) {
    assert.deepEqual(await rpc("linked", path), [{ id: child, title: note.title }]);
  }
  assert.deepEqual(await rpc("linked", "/chores/map/?station=1,2"), []);
  const rejected = await submit({ ...note, parent: "seed-test" }, seed.token);
  await login(owner);
  await rpc("review", rejected.id, false);
  assert.equal(await rpc("photo", rejected.id), null);
  assert.deepEqual(await rpc("queue"), []);
  console.log("PASS review, rejection, static seed, private photos and article/station backlinks");

  await login();
  await assert.rejects(submit({ ...flutter, body: "字".repeat(141) }), /140/);
  await assert.rejects(submit({ ...flutter, photo }), /飘笺/);
  await db.exec(`set request.headers = '{"x-forwarded-for":"192.0.2.1, 192.0.2.10"}'`);
  const first = await submit(flutter);
  await assert.rejects(submit(flutter), /分钟/);
  await db.exec(`set request.headers = '{"x-forwarded-for":"192.0.2.2"}'`);
  const second = await submit(flutter);
  assert.equal((await rpc("list")).some(item => item.kind === "flutter"), false);
  await login(owner);
  assert.equal((await rpc("queue")).length, 2);
  await rpc("review", first.id, true);
  await rpc("review", second.id, false);
  assert.equal((await rpc("list")).filter(item => item.kind === "flutter").length, 1);
  await db.exec(`reset role;
    update willow_private.cooldowns set sent_at = now() - interval '2 minutes';
    insert into willow_private.entries(details, published)
      select '{"kind":"flutter"}', false from generate_series(1, 99);`);
  await login();
  await submit(flutter);
  await db.exec(`set request.headers = '{"x-forwarded-for":"192.0.2.3"}'`);
  await assert.rejects(submit(flutter), /已满/);
  console.log("PASS short messages, cooldown and moderation");

  await login(owner);
  const secret = {
    ...note, kind: "sealed", hint: "待雪", title: "隐藏的标题", link: "/blog/later/",
    map: "/chores/map/?station=1,2", unlockOn: "2999-01-01",
  };
  await assert.rejects(submit({ ...secret, unlockOn: "2001-01-01" }), /晚于今日/);
  const capsule = await submit(secret);
  await assert.rejects(rpc("unlock", capsule.id), /尚未/);
  await assert.rejects(rpc("invite", "故交", capsule.id), /续写/);
  for (const id of [owner, ""]) {
    await login(id);
    const hidden = (await rpc("list")).find(item => item.id === capsule.id);
    assert.deepEqual(Object.keys(hidden).sort(), ["branch", "date", "hint", "id", "kind", "sealedAt", "unlockOn"]);
    assert.equal(await rpc("photo", capsule.id), null);
    assert.deepEqual(await rpc("linked", secret.link), []);
    assert.deepEqual(await rpc("linked", secret.map), []);
  }
  await db.exec(`reset role;
    update willow_private.entries set details = details || '{"unlockOn":"2001-01-01"}'
    where details->>'kind' = 'sealed';`);
  await login(other);
  await assert.rejects(rpc("unlock", capsule.id), /园主/);
  assert.equal(await rpc("photo", capsule.id), null);
  await login(owner);
  await rpc("unlock", capsule.id);
  await assert.rejects(rpc("unlock", capsule.id), /已解/);
  await login();
  const opened = (await rpc("list")).find(item => item.id === capsule.id);
  assert.equal(opened.kind, "note");
  assert.equal(opened.body, secret.body);
  assert.ok(opened.openedAt && opened.sealedAt);
  assert.equal(await rpc("photo", capsule.id), photo);
  console.log("PASS capsule redaction, date gate, explicit owner opening and audit dates");
} finally {
  await db.close();
}
