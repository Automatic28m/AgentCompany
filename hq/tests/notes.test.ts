import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readingOrder } from "../lib/review.ts";
import { assign, office, DEFAULT } from "./office.ts";
import { put } from "./helpers.ts";

const RULES = ["A missing sample is None, never 0", "Times are in seconds, ask a@b.com"];
const plan = (project_rules: unknown, extra = {}) => ({ ...DEFAULT.plan as object, project_rules, ...extra });
const ready = async (o: ReturnType<typeof office>) => { assign(o); await o.idle(); const t = o.store.list("tasks").at(-1)!; o.c.approvePlan(t.id, {}); await o.idle(); return t.id; };
const push = (o: ReturnType<typeof office>, id: string) => o.c.decide(id, { action: "push", hash: o.store.get("tasks", id)!.release!.hash });
const kept = (o: ReturnType<typeof office>) => o.store.list("notes").filter((n) => n.status === "kept").map((n) => n.text);

test("ข้อตัดสินใจของ CEO เข้าสมุดเมื่ออนุมัติส่งมอบเท่านั้น และปิดบังข้อมูลส่วนตัว", async () => {
  const o = office({ plan: plan(RULES) }), id = await ready(o);
  assert.equal(o.store.get("tasks", id)!.learned!.length, 2); assert.deepEqual(kept(o), []);
  await push(o, id); assert.deepEqual(kept(o), ["A missing sample is None, never 0", "Times are in seconds, ask [redacted]"]); assert.equal(o.store.list("notes")[0]!.number, 1); assert.equal(o.store.list("notes")[0]!.evidence, "CEO, task #1");
});
test("CEO ตัดรายการที่ผิดออกก่อนส่งมอบได้", async () => {
  const o = office({ plan: plan(RULES) }), id = await ready(o); o.c.dropLearned(id, 0); await push(o, id);
  assert.deepEqual(kept(o), ["Times are in seconds, ask [redacted]"]); assert.throws(() => o.c.dropLearned(id, 0), /delivered/);
});
test("งานถัดไปเห็นบันทึก แต่ QA ไม่เห็นเพื่อให้ตรวจอย่างอิสระ", async () => {
  const o = office({ plan: plan(RULES) }); await push(o, await ready(o)); const n = o.specs.length; await ready(o);
  const next = o.specs.slice(n), of = (k: string) => next.find((s) => s.job.kind === k)!;
  for (const k of ["plan", "work"]) assert.match(of(k).prompt, /# Project notes[^]*A missing sample is None, never 0[^]*CEO, task #1/);
  assert.doesNotMatch(of("qa").prompt, /missing sample/); assert.doesNotMatch(readFileSync(join(of("qa").cwd, "_company/TASK.md"), "utf8"), /missing sample/);
});
test("ลบหรือแก้บันทึกแล้วพนักงานเห็นเฉพาะฉบับล่าสุด", async () => {
  const o = office({ plan: plan(RULES) }); await push(o, await ready(o)); const [a, b] = o.store.list("notes");
  o.c.removeNote(a!.id); o.c.editNote(b!.id, "Times are in minutes"); assert.throws(() => o.c.editNote(b!.id, " "), /Enter/); o.c.ask(o.emp("pm").id, "?"); await o.idle();
  const p = o.specs.at(-1)!.prompt; assert.match(p, /Times are in minutes/); assert.doesNotMatch(p, /missing sample|in seconds/); assert.equal(o.store.list("notes").length, 2);
});
test("ส่งมอบซ้ำไม่คืนรายการที่ CEO ลบ และไม่ทับข้อความที่ CEO แก้", async () => {
  const o = office({ plan: plan(RULES) }), id = await ready(o); await push(o, id); const [a, b] = o.store.list("notes"); o.c.removeNote(a!.id); o.c.editNote(b!.id, "Times are in minutes");
  await o.c.decide(id, { action: "rework", note: "อีกครั้ง" }); await o.idle(); await push(o, id); assert.deepEqual(kept(o), ["Times are in minutes"]); assert.equal(o.store.list("notes").length, 2);
});
test("วิศวกรไม่เขียนบันทึก และข้อสรุปของวิศวกรไม่เข้าสมุด", async () => {
  const o = office({ plan: plan(RULES.slice(0, 1)), work: (s) => { put(s.cwd, { "ai/a.py": "x = 2\n" }); return { summary: "แก้แล้ว", remaining: [], message: null, notes: [{ kind: "tried", text: "My own conclusion", evidence: "" }] }; } });
  await push(o, await ready(o)); assert.deepEqual(kept(o), RULES.slice(0, 1)); assert.doesNotMatch(o.specs.find((s) => s.job.kind === "work")!.prompt, /In notes/);
});
test("CEO ขอแก้แผนแล้วข้อตัดสินใจไม่ซ้ำ", async () => {
  const o = office({ plan: plan(RULES) }); assign(o); await o.idle(); o.c.revisePlan(o.task().id, "แก้ขั้นตอน"); await o.idle(); assert.equal(o.task().learned!.length, 2);
});
test("งานที่แตกเป็นงานย่อยเก็บข้อตัดสินใจทันทีที่อนุมัติแผน", async () => {
  const o = office({ plan: plan(RULES.slice(0, 1), { subtasks: [{ title: "ย่อย", brief: "ส่วนแรก" }] }) }); assign(o, { size: "l" }); await o.idle(); assert.deepEqual(kept(o), []); o.c.approvePlan(o.task().id, {}); assert.deepEqual(kept(o), RULES.slice(0, 1)); await o.idle();
});
test("บันทึกของโปรเจกต์หนึ่งไม่ไปถึงอีกโปรเจกต์ และรายการที่ผิดรูปแบบไม่ถูกเก็บ", async () => {
  const o = office({ plan: plan(["  ", 5, null]) }); assert.deepEqual(o.store.get("tasks", await ready(o))!.learned, []);
  o.store.put("notes", { id: "x", projectId: "other", taskId: "other-1", number: 1, kind: "tried", text: "Foreign note", evidence: "", at: "", status: "kept" }); o.c.ask(o.emp("pm").id, "?"); await o.idle(); assert.doesNotMatch(o.specs.at(-1)!.prompt, /Foreign note/);
});

test("CEO แก้และยกเลิกกฎที่อนุมัติแล้วได้ โดยเก็บข้อความเดิมไว้", async () => {
  const o = office(), rule = (status: "approved" | "pending") => o.store.put("improvements", { id: status, projectId: "demo", at: "", category: "c", role: "pm", rule: "Old rule", reason: "", status }); rule("approved"); rule("pending");
  o.c.editRule("approved", "New rule"); assert.deepEqual(o.store.get("improvements", "approved")!.history!.map((h) => h.rule), ["Old rule"]); assert.throws(() => o.c.editRule("approved", ""), /Enter/); assert.throws(() => o.c.editRule("pending", "x"), /not found/);
  o.c.ask(o.emp("pm").id, "?"); await o.idle(); assert.match(o.specs.at(-1)!.prompt, /New rule/); assert.doesNotMatch(o.specs.at(-1)!.prompt, /Old rule/);
  o.c.retireRule("approved"); o.c.ask(o.emp("pm").id, "?"); await o.idle(); assert.doesNotMatch(o.specs.at(-1)!.prompt, /New rule/); assert.equal(o.store.get("improvements", "approved")!.status, "retired"); assert.throws(() => o.c.retireRule("approved"), /not found/);
});
test("กฎที่ยกเลิกแล้วไม่ถูกเสนอซ้ำ", async () => {
  const o = office(); o.store.put("improvements", { id: "r", projectId: "demo", at: "", category: "c", role: "qa", rule: "Retired rule", reason: "", status: "approved" }); o.c.retireRule("r");
  const id = await ready(o); await o.c.decide(id, { action: "rework", note: "ใส่หน่วย" }); await o.idle(); assert.match(o.specs.find((s) => s.job.kind === "harness")!.prompt, /do not propose them again\):\n- qa: Retired rule/);
});

test("ลำดับการอ่านแสดงทุกไฟล์ โค้ดก่อน แล้วชุดทดสอบ แล้วไฟล์อื่น ไฟล์ที่แก้มากอยู่ก่อน", () => {
  const file = (path: string, added: number) => ({ path, kind: "modified" as const, added, removed: 0 });
  const got = readingOrder([file("docs/a.md", 90), file("ai/test_core.py", 50), file("ai/small.py", 1), file("web/x.test.ts", 60), file("ai/core.py", 9), file("ai/latest.py", 5), file("package.json", 1)]);
  assert.deepEqual(got.map((x) => [x.path, x.kindOf]), [["ai/core.py", "code"], ["ai/latest.py", "code"], ["ai/small.py", "code"], ["web/x.test.ts", "tests"], ["ai/test_core.py", "tests"], ["docs/a.md", "other"], ["package.json", "other"]]);
});
test("QA ไม่ต้องเขียนลำดับการอ่านหรือข้อเสนอแนะเพิ่ม", async () => {
  const o = office(); await ready(o); assert.doesNotMatch(o.specs.find((s) => s.job.kind === "qa")!.prompt, /In review, list|In simpler/);
});
test("โทเคนของทุกรอบรวมไว้ที่งาน", async () => {
  const usage = { input: 1, cacheWrite: 2, cacheRead: 3, output: 4 }, wrap = (v: unknown) => () => ({ outcome: "completed" as const, output: v, text: "", usage });
  const o = office({ plan: wrap(DEFAULT.plan), criteria: wrap(DEFAULT.criteria) }); assign(o, { size: "m" }); await o.idle(); assert.deepEqual(o.task().metrics.tokens, { input: 2, cacheWrite: 4, cacheRead: 6, output: 8 });
});
