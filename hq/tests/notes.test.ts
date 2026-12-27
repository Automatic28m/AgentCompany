import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readingOrder } from "../lib/review.ts";
import { assign, office, DEFAULT } from "./office.ts";
import { put } from "./helpers.ts";

const LEARNED = [{ kind: "tried", text: "A running total loses precision after a spike", evidence: "ai/a.py:1" }, { kind: "decision", text: "Times are in seconds, ask a@b.com", evidence: "TASK.md" }];
const work = (notes: unknown) => (s: { cwd: string }) => { put(s.cwd, { "ai/a.py": "x = 2\n" }); return { summary: "แก้แล้ว", remaining: [], message: null, notes }; };
const ready = async (o: ReturnType<typeof office>) => { assign(o); await o.idle(); const t = o.store.list("tasks").at(-1)!; o.c.approvePlan(t.id, {}); await o.idle(); return t.id; };
const push = (o: ReturnType<typeof office>, id: string) => o.c.decide(id, { action: "push", hash: o.store.get("tasks", id)!.release!.hash });
const kept = (o: ReturnType<typeof office>) => o.store.list("notes").filter((n) => n.status === "kept").map((n) => n.text);

test("สิ่งที่เรียนรู้เข้าสมุดเมื่อ CEO อนุมัติส่งมอบเท่านั้น และปิดบังข้อมูลส่วนตัว", async () => {
  const o = office({ work: work(LEARNED) }), id = await ready(o);
  assert.equal(o.store.get("tasks", id)!.learned!.length, 2); assert.deepEqual(kept(o), []);
  await push(o, id); assert.deepEqual(kept(o), ["A running total loses precision after a spike", "Times are in seconds, ask [redacted]"]); assert.equal(o.store.list("notes")[0]!.number, 1);
});
test("CEO ตัดรายการที่ผิดออกก่อนส่งมอบได้", async () => {
  const o = office({ work: work(LEARNED) }), id = await ready(o); o.c.dropLearned(id, 0); await push(o, id);
  assert.deepEqual(kept(o), ["Times are in seconds, ask [redacted]"]); assert.throws(() => o.c.dropLearned(id, 0), /delivered/);
});
test("งานถัดไปเห็นบันทึก แต่ QA ไม่เห็นเพื่อให้ตรวจอย่างอิสระ", async () => {
  const o = office({ work: work(LEARNED) }); await push(o, await ready(o)); const n = o.specs.length; await ready(o);
  const next = o.specs.slice(n), of = (k: string) => next.find((s) => s.job.kind === k)!;
  for (const k of ["plan", "work"]) assert.match(of(k).prompt, /# Project notes[^]*A running total loses precision after a spike[^]*ai\/a\.py:1/);
  for (const k of ["criteria", "qa", "release_note"]) assert.doesNotMatch(of(k).prompt, /running total/);
  assert.doesNotMatch(readFileSync(join(of("qa").cwd, "_company/TASK.md"), "utf8"), /running total/);
});
test("ลบหรือแก้บันทึกแล้วพนักงานเห็นเฉพาะฉบับล่าสุด", async () => {
  const o = office({ work: work(LEARNED) }); await push(o, await ready(o)); const [a, b] = o.store.list("notes");
  o.c.removeNote(a!.id); o.c.editNote(b!.id, "Times are in minutes"); assert.throws(() => o.c.editNote(b!.id, " "), /Enter/); o.c.ask(o.emp("pm").id, "?"); await o.idle();
  const p = o.specs.at(-1)!.prompt; assert.match(p, /Times are in minutes/); assert.doesNotMatch(p, /running total|in seconds/); assert.equal(o.store.list("notes").length, 2);
});
test("ส่งมอบงานเดิมอีกรอบแทนที่บันทึกเดิมของงานนั้น ไม่ซ้ำ และไม่คืนรายการที่ CEO ลบ", async () => {
  let n = 0; const o = office({ work: (s) => work(n++ ? [LEARNED[0], { kind: "open", text: "Check width 1", evidence: "" }] : LEARNED)(s) }), id = await ready(o); await push(o, id); o.c.removeNote(o.store.list("notes")[0]!.id);
  await o.c.decide(id, { action: "rework", note: "อีกครั้ง" }); await o.idle(); assert.match(readFileSync(join(o.specs.findLast((s) => s.job.kind === "work")!.cwd, "_company/TASK.md"), "utf8"), /Notes proposed so far[^]*Times are in seconds/);
  await push(o, id); assert.deepEqual(kept(o), ["Check width 1"]);
});
test("ส่งมอบซ้ำไม่ทับข้อความที่ CEO แก้ และรายการที่หายไปรอบหนึ่งกลับมาได้", async () => {
  let n = 0; const o = office({ work: (s) => work(n++ === 1 ? [LEARNED[1]] : LEARNED)(s) }), id = await ready(o), again = async () => { await o.c.decide(id, { action: "rework", note: "อีกครั้ง" }); await o.idle(); await push(o, id); };
  await push(o, id); o.c.editNote(o.store.list("notes")[1]!.id, "Times are in minutes"); await again(); assert.deepEqual(kept(o), ["Times are in minutes"]);
  await again(); assert.deepEqual(kept(o), ["A running total loses precision after a spike", "Times are in minutes"]);
});
test("บันทึกของโปรเจกต์หนึ่งไม่ไปถึงอีกโปรเจกต์ และรายการที่ผิดรูปแบบไม่ถูกเก็บ", async () => {
  const o = office({ work: work([{ kind: "odd", text: "bad kind", evidence: "" }, { kind: "open", text: "  ", evidence: "" }]) }); assert.deepEqual(o.store.get("tasks", await ready(o))!.learned, []);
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

test("ลำดับการอ่านแสดงทุกไฟล์ ไฟล์ที่ QA ไม่ได้จัดอยู่ก่อน และไม่รับไฟล์ที่ไม่ได้แก้", () => {
  const file = (path: string) => ({ path, kind: "modified" as const, added: 1, removed: 0 }), changes = ["ai/extra.py", "ai/core.py", "ai/feature.py", "ai/missed.py"].map(file);
  const got = readingOrder(changes, [{ file: "ai/extra.py", level: "isolated", why: "" }, { file: "ai/feature.py", level: "feature", why: "" }, { file: "ai/core.py", level: "core", why: "every window uses it" }, { file: "web/none.js", level: "core", why: "" }]);
  assert.deepEqual(got.map((x) => [x.path, x.level]), [["ai/missed.py", "unrated"], ["ai/core.py", "core"], ["ai/feature.py", "feature"], ["ai/extra.py", "isolated"]]); assert.equal(got[1]!.why, "every window uses it");
  assert.deepEqual(readingOrder(changes, undefined).map((x) => x.path), changes.map((x) => x.path));
});
test("ผลตรวจของ QA เก็บลำดับการอ่านและสิ่งที่ตัดออกได้", async () => {
  const review = [{ file: "ai/a.py", level: "core", why: "ค่าหลัก" }], o = office({ qa: { ...DEFAULT.qa as object, review, simpler: "Remove the unused branch" } }), t = o.store.get("tasks", await ready(o))!;
  assert.deepEqual(t.qa!.review, review); assert.equal(t.qa!.simpler, "Remove the unused branch"); assert.equal(t.status, "needs_ceo");
});
test("โทเคนของทุกรอบรวมไว้ที่งาน", async () => {
  const usage = { input: 1, cacheWrite: 2, cacheRead: 3, output: 4 }, wrap = (v: unknown) => () => ({ outcome: "completed" as const, output: v, text: "", usage });
  const o = office({ plan: wrap(DEFAULT.plan), criteria: wrap(DEFAULT.criteria) }); assign(o); await o.idle(); assert.deepEqual(o.task().metrics.tokens, { input: 2, cacheWrite: 4, cacheRead: 6, output: 8 });
});
