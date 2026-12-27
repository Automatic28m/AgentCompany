import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLine } from "../server/stream.ts";
import { startRun } from "../server/runner.ts";
import { rate, result, tool } from "./fixtures.ts";
import { tmp } from "./helpers.ts";

test("แปลงผลลัพธ์สดเป็นข้อความไทย", () => {
  assert.equal(parseLine(tool("Edit", { file_path: "/w/ai/a.py" }), "/w").events[0]!.text, "Editing ai/a.py");
  assert.equal(parseLine(tool("Read", { file_path: "/w/ai/a.py" }), "/w").events[0]!.text, "Reading ai/a.py");
  assert.equal(parseLine(tool("Bash", { command: "ls -la" }), "/w").events[0]!.text, "Running ls -la");
  assert.equal(parseLine(tool("StructuredOutput", { a: 1 }), "/w").events.length, 0);
  assert.equal(parseLine(rate(), "/w").quota!.fiveHour, 0.04);
  assert.deepEqual(parseLine(result({ structured_output: { a: 1 } }), "/w").result!.output, { a: 1 });
});
test("ข้อมูลแปลกปลอมไม่ทำให้หยุด", () => {
  for (const l of ["not json", "", "null", "[]", '{"type":"new_kind"}', '{"type":"assistant","message":{"content":"text"}}', '{"type":"assistant"}']) assert.deepEqual(parseLine(l, "/w").events, []);
});
const run = (mode: string, timeoutMs = 5000) => {
  const events: string[] = [];
  const r = startRun({ bin: process.execPath, args: [new URL("./fake-agent.mjs", import.meta.url).pathname, mode], env: { PATH: process.env.PATH! }, cwd: tmp(), prompt: "hi", timeoutMs, onEvent: (e) => events.push(e.text), onQuota: () => {} });
  return { r, events };
};
test("จำแนกผลการทำงาน", async () => {
  const want = { normal: "completed", "auth-expired": "auth", limit: "usage_limit", crash: "error" } as const;
  await Promise.all(Object.entries(want).map(async ([m, o]) => assert.equal((await run(m).r.done).outcome, o, m)));
});
test("รับคำสั่งทาง stdin และคืนคำตอบแบบมีโครงสร้าง", async () => { const d = await run("normal").r.done; assert.deepEqual(d.output, { echo: "hi" }); });
test("ไม่พบโปรแกรมต้องแจ้งสาเหตุ", async () => {
  const d = await startRun({ bin: "/no/such/bin", args: [], env: {}, cwd: tmp(), prompt: "", timeoutMs: 1000, onEvent: () => {}, onQuota: () => {} }).done;
  assert.equal(d.outcome, "error"); assert.match(d.text, /Could not find/);
});
test("หยุดภายใน 5 วินาทีแม้โปรแกรมไม่ยอมหยุด", async () => {
  const { r } = run("ignore-sigterm", 60000); await new Promise((f) => setTimeout(f, 400)); const t = Date.now(); await r.stop();
  assert.equal((await r.done).outcome, "stopped"); assert.ok(Date.now() - t < 5000);
});
test("หมดเวลา", async () => assert.equal((await run("hang", 200).r.done).outcome, "timeout"));
test("ใช้บริการเสียเงินต้องหยุดทันที", async () => assert.equal((await run("overage", 60000).r.done).outcome, "usage_limit"));
test("อ่านจำนวนโทเคนจากผลลัพธ์ และงานที่ไม่มีข้อมูลไม่นับ", () => {
  const usage = { input_tokens: 5, cache_creation_input_tokens: 6, cache_read_input_tokens: 7, output_tokens: 8 };
  assert.deepEqual(parseLine(result({ usage }), "/w").result!.usage, { input: 5, cacheWrite: 6, cacheRead: 7, output: 8 }); assert.equal(parseLine(result({}), "/w").result!.usage, undefined);
});
