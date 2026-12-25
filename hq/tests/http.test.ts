import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { after, test } from "node:test";
import { createHttp } from "../server/http.ts";
import { openStore } from "../server/store.ts";
import { tmp } from "./helpers.ts";

const store = openStore(":memory:"), web = tmp(), calls: any[] = [];
writeFileSync(join(web, "index.html"), "<h1>HQ</h1>"); mkdirSync(join(web, "_next")); writeFileSync(join(web, "_next/a.js"), "1"); writeFileSync(join(web, "../secret.txt"), "s");
const company: any = { state: () => ({ lastEventId: store.lastEventId() }), assign: (x: any) => { if (!x.title) throw new Error("Enter a task title"); calls.push(x); return { id: "t" }; }, report: () => "# r", changeDiff: () => "d", queue: { stopAll: async () => calls.push("stop") } };
const port = 43917, server = createHttp({ company, store, web, token: "secret-token", port });
await new Promise<void>((r) => server.listen(port, "127.0.0.1", r)); after(() => { server.closeAllConnections(); server.close(); });
const base = `http://127.0.0.1:${port}`, auth = { authorization: "Bearer secret-token" };
const send = (path: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}) => new Promise<{ status: number; text: string; headers: any }>((ok, bad) => { const r = request({ host: "127.0.0.1", port, path, method: o.method ?? "GET", headers: o.headers }, (x) => { let t = ""; x.on("data", (c) => (t += c)); x.on("end", () => ok({ status: x.statusCode!, text: t, headers: x.headers })); }); r.on("error", bad); r.end(o.body); });

test("ผูกกับ 127.0.0.1 เท่านั้น", () => assert.equal((server.address() as any).address, "127.0.0.1"));
test("ต้องมีรหัส และต้นทางต้องถูกต้อง", async () => {
  assert.equal((await send("/api/state")).status, 401); assert.equal((await send("/api/state", { headers: { authorization: "Bearer x" } })).status, 401); assert.equal((await send("/api/state", { headers: auth })).status, 200);
  assert.equal((await send("/api/state", { headers: { ...auth, host: "evil.com" } })).status, 403); assert.equal((await send("/api/tasks", { method: "POST", headers: { ...auth, origin: "https://evil.com" }, body: "{}" })).status, 403);
});
test("ตรวจข้อมูลที่รับ", async () => {
  const post = (body: string) => send("/api/tasks", { method: "POST", headers: { ...auth, origin: base, "content-type": "application/json" }, body });
  assert.equal((await post(JSON.stringify({ title: "" }))).status, 400); assert.equal((await post("{bad")).status, 400); assert.equal((await post(JSON.stringify({ title: "x".repeat(70_000) }))).status, 413); assert.equal((await post(JSON.stringify({ title: "ok" }))).status, 200); assert.equal(calls[0].title, "ok");
});
test("ส่งไฟล์หน้าเว็บได้แต่ออกนอกโฟลเดอร์ไม่ได้", async () => {
  const r = await send("/"); assert.match(r.text, /HQ/); assert.match(r.headers["content-security-policy"], /default-src 'self'/); assert.equal((await send("/_next/a.js")).status, 200);
  for (const p of ["/../secret.txt", "/%2e%2e/secret.txt", "/_next/%2e%2e/%2e%2e/secret.txt"]) assert.doesNotMatch((await send(p)).text, /^s$/);
  assert.equal((await send("/nope.js")).status, 404);
});
test("เหตุการณ์สดมาภายใน 2 วินาที ครบและไม่ซ้ำเมื่อเชื่อมต่อใหม่", async () => {
  const add = (t: string) => store.append({ projectId: null, taskId: null, employeeId: null, kind: "action", text: t, data: null });
  add("a"); add("b"); const ctl = new AbortController(); const r = await fetch(`${base}/api/stream?after=1`, { headers: auth, signal: ctl.signal }); const reader = r.body!.getReader(); let text = ""; const t0 = Date.now(); setTimeout(() => add("c"), 50);
  while (!text.includes('"text":"c"') && Date.now() - t0 < 2000) text += new TextDecoder().decode((await reader.read()).value); ctl.abort();
  const ids = [...text.matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1])); assert.deepEqual(ids, [2, 3]); assert.match(text, /event: state/);
});
