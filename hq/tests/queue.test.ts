import assert from "node:assert/strict";
import { test } from "node:test";
import { canStart, createQueue, limitOf } from "../server/queue.ts";
import { openStore } from "../server/store.ts";
import type { Job, Quota } from "../server/types.ts";

const now = 1000;
const quota = (fiveHour: number, sevenDay: number): Quota => ({ fiveHour, sevenDay, fiveHourResetsAt: 2000, sevenDayResetsAt: 3000, usingOverage: false, measuredAt: 0 });
test("เกณฑ์โควตา 70% และ 80%", () => {
  assert.equal(canStart(null, now).ok, true); assert.equal(canStart(quota(0.69, 0.1), now).ok, true);
  assert.equal(canStart(quota(0.7, 0.1), now).ok, false); assert.equal(canStart(quota(0.1, 0.8), now).ok, false);
  assert.equal(canStart({ ...quota(0.95, 0.1), fiveHourResetsAt: now - 1 }, now).ok, true);
  assert.equal(canStart({ ...quota(0, 0), usingOverage: true }, now).ok, false);
  assert.deepEqual([undefined, "", "abc", "0", "100", "95"].map(limitOf), [0.7, 0.7, 0.7, 0.7, 0.7, 0.95]);
  assert.equal(canStart(quota(0.74, 0.1), now, 0.95).ok, true); assert.equal(canStart(quota(0.95, 0.1), now, 0.95).ok, false);
  assert.equal(canStart(quota(0.1, 0.8), now, 0.95).ok, false); assert.equal(canStart({ ...quota(0.1, 0.1), usingOverage: true }, now, 0.95).ok, false);
});
function setup(q: Quota | null = null) {
  const store = openStore(":memory:"); if (q) store.setMeta("quota", q);
  const live: { job: Job; end: (o: string) => void }[] = []; const finished: string[] = [];
  const queue = createQueue({ store, now: () => now, preflight: async () => ({ ok: true as const }),
    run: (job) => { let end!: (o: any) => void; const done = new Promise<any>((r) => (end = (outcome) => r({ outcome, output: null, text: "" }))); live.push({ job, end }); return { done, stop: async () => end("stopped") }; },
    onDone: async (job, r) => { finished.push(`${job.kind}:${r.outcome}`); } });
  const add = (kind: Job["kind"] = "ask") => queue.add({ projectId: "p", taskId: null, employeeId: "e", kind, prompt: "", ctx: {} });
  return { store, live, finished, queue, add };
}
const settle = () => new Promise((r) => setTimeout(r, 10));
test("เริ่มทีละงานแม้ถูกเรียกซ้ำ", async () => {
  const s = setup(); s.add(); s.add(); await Promise.all([s.queue.tick(), s.queue.tick(), s.queue.tick()]); assert.equal(s.live.length, 1);
  s.live[0]!.end("completed"); await settle(); assert.equal(s.live.length, 2); assert.deepEqual(s.finished, ["ask:completed"]);
});
test("หยุดทั้งหมดแล้วไม่เริ่มเองจนกว่า CEO สั่ง", async () => {
  const s = setup(); const j = s.add(); await settle(); await s.queue.stopAll(); await s.queue.tick(); await settle();
  assert.equal(s.store.get("jobs", j.id)!.status, "paused"); assert.equal(s.live.length, 1);
  s.queue.release(); s.queue.resume(j.id); await settle(); assert.equal(s.live.length, 2); assert.equal(s.live[1]!.job.resume, true);
});
test("โควตาเต็มไม่เริ่ม Agent แต่ยังรันชุดทดสอบได้", async () => {
  const s = setup(quota(0.9, 0.1)); s.add("ask"); s.add("checks"); await settle(); assert.deepEqual(s.live.map((l) => l.job.kind), ["checks"]); assert.match(s.queue.waitReason()!, /quota/);
});
test("งานที่ถูกตัดกลางคันกลับมาเป็นพักและไม่เริ่มเอง", async () => {
  const s = setup(); const j = s.add(); await settle(); assert.equal(s.queue.recover(), 1); assert.equal(s.store.get("jobs", j.id)!.status, "paused");
});
