import { randomUUID } from "node:crypto";
import type { RunResult } from "./runner.ts";
import type { Store } from "./store.ts";
import type { Job, Quota } from "./types.ts";

const LIMIT_7D = 0.8;
/** CEO ขยับเพดานรอบ 5 ชั่วโมงได้เฉพาะการเปิดแอปครั้งนั้น สูงสุด 95% ค่าที่ผิดใช้ 70% ตามเดิม */
export const limitOf = (v?: string) => { const n = Number(v); return n >= 10 && n <= 95 ? n / 100 : 0.7; };
const LIMIT_5H = limitOf(process.env.HQ_QUOTA_5H);
const NO_AGENT: Job["kind"][] = ["checks", "prepare"];
const URGENT: Job["kind"][] = ["ask", "meeting", "meeting_summary"]; // CEO กำลังรอคำตอบ

export function canStart(q: Quota | null, nowSec: number, limit = LIMIT_5H): { ok: true } | { ok: false; reason: string; retryAt: number } {
  if (!q) return { ok: true };
  const time = (s: number) => new Date(s * 1000).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
  const block = (why: string, retryAt: number) => ({ ok: false as const, reason: `${why}. New work can start after ${time(retryAt)}`, retryAt });
  // รอเฉพาะรอบที่หมดจริง หากระบุไม่ได้ให้รอรอบ 5 ชั่วโมง
  const spent = [...(q.sevenDay >= 0.99 ? [q.sevenDayResetsAt] : []), q.fiveHourResetsAt].filter((at) => at > nowSec);
  if (q.usingOverage && spent.length) return block("The plan's quota is used up", Math.max(...spent));
  if (q.sevenDay >= LIMIT_7D && q.sevenDayResetsAt > nowSec) return block("The 7-day quota has reached 80%", q.sevenDayResetsAt);
  if (q.fiveHour >= limit && q.fiveHourResetsAt > nowSec) return block(`The 5-hour quota has reached ${Math.round(limit * 100)}%`, q.fiveHourResetsAt);
  return { ok: true };
}

export type JobRun = { done: Promise<RunResult>; stop(): Promise<void> };
type Deps = {
  store: Store; now?: () => number; preflight: () => Promise<{ ok: true } | { ok: false; reason: string }>;
  run: (job: Job) => JobRun | Promise<JobRun>; onDone: (job: Job, r: RunResult) => Promise<void> | void;
};
export type NewJob = Pick<Job, "projectId" | "taskId" | "employeeId" | "kind" | "prompt" | "ctx">;

export function createQueue(deps: Deps) {
  const { store } = deps, now = deps.now ?? (() => Math.floor(Date.now() / 1000));
  let busy = false, current: { job: Job; run: JobRun | null; stopping: boolean } | null = null, wait: string | null = null;
  const halted = () => store.getMeta<string>("halted");
  const halt = (reason: string) => store.setMeta("halted", reason);
  const set = (id: string, patch: Partial<Job>) => { const j = store.get("jobs", id)!; return store.put("jobs", { ...j, ...patch }); };

  /** ข้อผิดพลาดของระบบเอง เช่น ดิสก์เต็ม ต้องหยุดคิวพร้อมสาเหตุ ไม่ทำให้โปรแกรมล่ม */
  function fail(e: unknown) { wait = `The system stopped taking work because of an error: ${(e as Error).message}`; console.error(wait); try { halt(wait); } catch { /* บันทึกไม่ได้เพราะดิสก์มีปัญหา */ } }

  async function tick(): Promise<void> {
    if (busy || current) return;
    busy = true;
    try {
      wait = halted();
      if (wait) return;
      const queued = store.list("jobs").filter((j) => j.status === "queued").sort((a, b) => Number(URGENT.includes(b.kind)) - Number(URGENT.includes(a.kind)) || a.seq - b.seq);
      const gate = canStart(store.getMeta<Quota>("quota"), now());
      let next: Job | undefined = queued[0];
      if (!gate.ok) { if (queued.some((j) => !NO_AGENT.includes(j.kind))) wait = gate.reason; next = queued.find((j) => NO_AGENT.includes(j.kind)); }
      if (!next) return;
      if (!NO_AGENT.includes(next.kind)) {
        const safe = await deps.preflight();
        if (!safe.ok) { halt(safe.reason); wait = safe.reason; return; }
        if (halted() || store.get("jobs", next.id)?.status !== "queued") return;
      }
      const job = set(next.id, { status: "running", reason: "" });
      const slot = (current = { job, run: null as JobRun | null, stopping: false });
      void execute(slot);
    } catch (e) { fail(e); }
    finally { busy = false; try { store.setMeta("wait", wait); } catch (e) { fail(e); } }
  }
  async function execute(slot: NonNullable<typeof current>) {
    try { await settle(slot); } catch (e) { fail(e); }
    current = null;
    void tick();
  }
  async function settle(slot: NonNullable<typeof current>) {
    let r: RunResult;
    try { slot.run = await deps.run(slot.job); if (slot.stopping) await slot.run.stop(); r = await slot.run.done; }
    catch (e) { r = { outcome: slot.stopping ? "stopped" : "error", output: null, text: (e as Error).message }; }
    const { id } = slot.job;
    if (store.get("jobs", id)?.status !== "cancelled") {
      if (r.outcome === "completed") set(id, { status: "done" });
      else if (r.outcome === "error") set(id, { status: "failed", reason: r.text });
      else set(id, { status: "paused", resume: true, reason: REASON[r.outcome] });
    }
    if (r.outcome === "auth" || r.outcome === "usage_limit") halt(REASON[r.outcome]);
    try { await deps.onDone(store.get("jobs", id)!, r); }
    catch (e) { store.append({ projectId: slot.job.projectId, taskId: slot.job.taskId, employeeId: slot.job.employeeId, kind: "error", text: `The system couldn't process the result: ${(e as Error).message}`, data: null }); }
  }
  const stopCurrent = async () => { const c = current; if (!c) return; c.stopping = true; await c.run?.stop(); };
  return {
    tick,
    add(j: NewJob): Job {
      const seq = (store.getMeta<number>("jobSeq") ?? 0) + 1; store.setMeta("jobSeq", seq);
      const job = store.put("jobs", { ...j, id: randomUUID(), seq, status: "queued", reason: "", sessionId: randomUUID(), resume: false });
      queueMicrotask(() => void tick());
      return job;
    },
    async pause(id: string) { const j = store.get("jobs", id); if (current?.job.id === id) await stopCurrent(); else if (j?.status === "queued") set(id, { status: "paused", reason: "Paused by the CEO" }); },
    resume(id: string) { const j = store.get("jobs", id); if (j?.status !== "paused" && j?.status !== "failed") return; set(id, { status: "queued", reason: "", ...(j.status === "failed" ? { resume: false, sessionId: randomUUID() } : {}) }); void tick(); },
    async cancel(id: string) { const j = store.get("jobs", id); if (!j || ["done", "cancelled"].includes(j.status)) return; set(id, { status: "cancelled" }); if (current?.job.id === id) await stopCurrent(); },
    async stopAll() { halt("The CEO stopped all work"); wait = halted(); store.setMeta("wait", wait); await stopCurrent(); },
    release() { store.setMeta("halted", null); void tick(); },
    recover(): number { const lost = store.list("jobs").filter((j) => j.status === "running"); for (const j of lost) set(j.id, { status: "paused", resume: true, reason: "The program closed during the work" }); return lost.length; },
    waitReason: () => wait,
    current: () => current?.job ?? null,
  };
}
const REASON: Record<string, string> = {
  stopped: "Stopped on request", timeout: "Timed out", usage_limit: "The plan's quota is used up. The system stopped to avoid extra charges.",
  auth: "Your sign-in has expired. Open Claude Code, run /login, then press Resume work.",
};
