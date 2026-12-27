import assert from "node:assert/strict";
import { test } from "node:test";
import { flowOf } from "../lib/flow.ts";
import { assign, DEFAULT, office } from "./office.ts";
import { git, put } from "./helpers.ts";

const BRANCH = /^(feat|fix|docs|test|refactor|chore|perf|ci|build)\/[a-z0-9][a-z0-9-]{1,60}$/; // กฎเดียวกับ release.ts
const run = async (o: ReturnType<typeof office>, extra = {}) => { assign(o, extra); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(o.task().status, "needs_ceo"); };
const note = (o: ReturnType<typeof office>) => JSON.parse(o.store.list("jobs").find((j) => j.kind === "prepare")!.prompt);

test("งานเล็กใช้ Agent 3 รอบ งานขนาดกลางยังมีการตรวจเกณฑ์และผู้เตรียมส่งมอบ", async () => {
  const s = office(); await run(s); assert.deepEqual(s.kinds(), ["plan", "work", "qa"]);
  const m = office(); await run(m, { size: "m" }); assert.deepEqual(m.kinds(), ["plan", "criteria", "design", "work", "qa", "release_note"]);
});
test("ระบบเขียนรายละเอียดส่งมอบของงานเล็กจากผลที่บันทึกไว้", async () => {
  const o = office(); await run(o, { title: "Fix the x value" }); const n = note(o);
  assert.equal(n.branch, "fix/ai-fix-the-x-value"); assert.equal(n.title, "fix(ai): fix the x value"); assert.equal(n.commit_message, n.title);
  assert.match(n.body, /แก้แล้ว[^]*ai\/a\.py \+1 -1[^]*ai-tests: passed/);
});
test("ชื่อ branch ถูกต้องเสมอ แม้ชื่องานยาว เป็นภาษาไทย หรือโฟลเดอร์ชื่อยาว", async () => {
  for (const title of ["ตั้งค่า x", "Add " + "very long words ".repeat(12), "--- !!! ---"]) { const o = office(); await run(o, { title }); assert.match(note(o).branch, BRANCH, title); }
  const long = "a-folder-with-a-really-long-name-that-goes-on-and-on-and-on", o = office({ work: (s) => { put(s.cwd, { [`${long}/a.py`]: "x = 2\n" }); return { summary: "s", remaining: [], message: null }; } }); assign(o, { title: "Add a rather long title for this small task" }); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  if (o.task().status === "failed") { o.c.grantViolations(o.task().id); await o.idle(); } assert.match(note(o).branch, BRANCH);
});
test("แผงแสดงขั้นตอนของงานเล็กตรงกับที่ระบบทำจริง", async () => {
  const o = office(); assign(o); await o.idle(); const f = flowOf(o.task(), o.c.state());
  assert.deepEqual(f[0]!.parts.map((p) => p.does), ["Writes the plan and the acceptance criteria", "Approve the plan"]); assert.deepEqual(f[4]!.parts.map((p) => p.who), ["The system", "You", "Your teammates"]);
});
test("ไฟล์ที่เกี่ยวข้องอยู่ในคำสั่งของ PM วิศวกร และ QA", async () => {
  const o = office({ plan: { ...DEFAULT.plan as object, criteria: ["ai/a.py has x = 2"] } }); await run(o, { brief: "Set x to 2 in ai/a.py. Ignore ../../etc/passwd.txt and /etc/hosts.txt" });
  const of = (k: string) => o.specs.find((s) => s.job.kind === k)!.prompt;
  for (const k of ["plan", "work", "qa"]) { assert.match(of(k), /<file path="ai\/a\.py">\n1\tx = /, k); assert.doesNotMatch(of(k), /(passwd|hosts)\.txt">/); }
  assert.match(of("work"), /<file path="_company\/TASK\.md">/); assert.match(of("qa"), /<file path="_company\/review\/changes\.diff">/); assert.match(of("qa"), /x = 2/);
});
test("ไฟล์ต้องห้ามและไฟล์ใหญ่ไม่ถูกแนบ และข้อมูลส่วนตัวถูกปิดบัง", async () => {
  const o = office(); o.project.deniedPaths = ["ai/secret.py"]; put(o.project.repo, { "ai/secret.py": "KEY = 1\n", "ai/big.py": "# a\n".repeat(20_000), "ai/mail.py": "# ask a@b.com\n" }); git(o.project.repo, "add", "-A"); git(o.project.repo, "commit", "-qm", "more");
  assign(o, { brief: "Read ai/secret.py, ai/big.py and ai/mail.py" }); await o.idle(); const p = o.specs[0]!.prompt;
  assert.doesNotMatch(p, /<file path="ai\/(secret|big)\.py">/); assert.match(p, /<file path="ai\/mail\.py">\n1\t# ask \[redacted\]/);
});
