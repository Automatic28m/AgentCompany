import type { Employee, Job, Role, State, Task } from "../server/types.ts";

/** เส้นทางของงานหนึ่งรอบ คำนวณจากกฎเดียวกับที่ระบบใช้ส่งงานจริง */
export const PHASES = ["Plan", "Design", "Build", "Test", "Deploy", "Maintain"] as const;
export type PhaseName = (typeof PHASES)[number];
export type PhaseState = "done" | "active" | "you" | "problem" | "paused" | "skipped" | "todo";
export type Part = { who: string; does: string; /** พนักงานที่รับผิดชอบส่วนนี้ */ id?: string | undefined };
export type Phase = { name: PhaseName; state: PhaseState; parts: Part[]; /** เหตุผลที่ข้าม หรือสิ่งที่เกิดขึ้นขณะนี้ */ note: string };
type Has = (r: Role) => boolean;
export const usesResearch = (t: Pick<Task, "researchQuestion">, has: Has) => !!t.researchQuestion && has("research");
export const usesDesign = (t: Pick<Task, "size">, has: Has) => t.size !== "s" && has("cto");
export const roundOf = (t: Task) => t.round ?? t.rework + 1;

/** วิศวกรแจ้งเป็นบรรทัดเดี่ยว STEP 2 DONE คืนลำดับที่เริ่มจาก 0 */
export const stepsDone = (text: string, count: number) => [...text.matchAll(/^[\s*_`>#-]*STEP\s+(\d{1,2})\s+DONE[\s*_`.!]*$/gim)].map((m) => Number(m[1]) - 1).filter((i) => i >= 0 && i < count);

const AT: Partial<Record<Task["stage"], number>> = { plan: 0, research: 1, design: 1, work: 2, checks: 3, qa: 3, release_note: 4, pr: 4 };
/** ช่วงที่งานอยู่ เมื่อรอ CEO ให้ดูจากหลักฐานที่มีว่าค้างที่ช่วงใด */
function indexOf(t: Task): number {
  if (t.status === "done") return 5;
  if (t.stage !== "ceo") return AT[t.stage]!;
  return !t.planApproved && !t.changes.length ? 0 : t.qa?.verdict === "pass" ? 4 : t.qa || t.checks.length ? 3 : 2;
}
const DOING: Partial<Record<Job["kind"], string>> = { plan: "is planning", criteria: "is checking the acceptance criteria", research: "is researching", design: "is setting the approach", work: "is working", qa: "is reviewing the work", release_note: "is preparing the delivery", reply: "is answering a question", arbitrate: "is settling a dispute" };

export function flowOf(t: Task, s: Pick<State, "employees" | "jobs" | "tasks">): Phase[] {
  const team = s.employees.filter((e) => e.projectId === t.projectId), of = (r: Role) => team.find((e) => e.role === r), has: Has = (r) => !!of(r), staff = (e: Employee | undefined, r: string, does: string): Part => ({ who: e ? `${e.name.split(" ")[0]} (${e.title})` : `${r} (not hired)`, does, id: e?.id });
  const eng = team.find((e) => e.id === t.employeeId), writer = eng?.role === "writer", split = t.subtasks.length > 0, at = indexOf(t), later = s.tasks.filter((x) => x.follows === t.id && x.status !== "cancelled");
  const small = t.size === "s", plan: Part[] = [staff(of("pm"), "Project Manager", small ? "Writes the plan and the acceptance criteria" : "Writes the plan"), ...(small ? [] : [staff(of("qa"), "QA", "Checks the acceptance criteria")]), { who: "You", does: "Approve the plan" }];
  const design: Part[] = [...(usesResearch(t, has) ? [staff(of("research"), "Research", "Researches the question")] : []), ...(usesDesign(t, has) ? [staff(of("cto"), "CTO", "Sets the technical approach")] : [])];
  const parts: Part[][] = [plan, design, [staff(eng, "Engineer", writer ? "Writes the draft" : "Does the steps")], [{ who: "The system", does: "Runs the automatic checks" }, staff(of("qa"), "QA", "Reviews every acceptance criterion")],
    writer ? [{ who: "You", does: "Accept the draft" }] : [small ? { who: "The system", does: "Prepares the PR" } : staff(of("release"), "Release Engineer", "Prepares the PR"), { who: "You", does: "Approve the push" }, { who: "Your teammates", does: "Review and merge the PR" }], [{ who: "You", does: "Decide whether to start the next round" }]];
  const why = split ? "Each subtask goes through this phase itself" : t.size === "s" ? "Small tasks go straight to the engineer" : "No CTO is hired";
  const skip = (i: number) => (i === 1 && !design.length) || (split && i > 0);
  const job = s.jobs.find((j) => j.taskId === t.id && j.status === "running") ?? s.jobs.find((j) => j.taskId === t.id && j.status === "queued"), actor = team.find((e) => e.id === job?.employeeId)?.name.split(" ")[0];
  const now = (): [PhaseState, string] => {
    if (t.status === "done") return later.length ? ["done", `Continued in ${later.map((x) => `#${x.number}`).join(", ")}`] : ["active", "Start the next round when you need it"];
    if (t.status === "cancelled") return ["paused", "Cancelled here"]; if (t.status === "paused") return ["paused", "Paused"]; if (t.status === "failed") return ["problem", "Stopped because of a problem"];
    if (t.status === "proposed" && t.reason && !job) return ["you", /answer/.test(t.reason) ? "Waiting for your answers" : "Waiting for your approval"];
    if (t.status === "needs_ceo") return at === 4 && (writer || t.release?.scans.every((x) => x.ok)) ? ["you", writer ? "Waiting for you to accept the draft" : "Waiting for you to approve the push"] : ["problem", "Stuck. Waiting for your decision"];
    if (t.status === "pr_open") return t.prUrl ? ["active", "Teammates are reviewing the PR"] : ["you", "Waiting for you to push and open the PR"];
    if (!job) return ["active", ""]; if (job.status === "queued") return ["active", actor ? `${actor} is next in the queue` : "In the queue"];
    return ["active", actor ? `${actor} ${DOING[job.kind] ?? "is working"}` : job.kind === "prepare" ? "The system is running pre-delivery checks" : "The system is running the checks"];
  };
  const [state, note] = now();
  return PHASES.map((p, i) => ({ name: p, parts: parts[i]!, ...(skip(i) ? { state: "skipped" as const, note: why } : i === at ? { state, note } : { state: i < at ? "done" as const : "todo" as const, note: "" }) }));
}
/** ช่วงที่ควรแสดงเป็นบรรทัดเดียวในรายการงาน */
export const currentOf = (f: Phase[]) => f.find((p) => ["active", "you", "problem", "paused"].includes(p.state)) ?? f.findLast((p) => p.state === "done")!;

/** งานที่พนักงานมีชื่ออยู่และยังเดินอยู่ในบริษัท ผู้ที่ยังไม่ถึงตาจึงเตรียมพร้อมที่โต๊ะ งานที่พัก หยุด หรือเปิด PR แล้วไม่นับ */
export function dutyOf(id: string, s: Pick<State, "employees" | "jobs" | "tasks">): { task: Task; phase: PhaseName } | null {
  for (const t of s.tasks) {
    if (!["proposed", "queued", "running", "checking", "needs_ceo"].includes(t.status)) continue;
    const f = flowOf(t, s).filter((p) => p.state !== "skipped"), mine = f.filter((p) => p.parts.some((x) => x.id === id)); if (!mine.length) continue;
    return { task: t, phase: (mine.find((p) => p.state !== "done") ?? mine.at(-1)!).name };
  }
  return null;
}

/** แถบสั้นของคำขออื่น */
export type Short = { steps: string[]; at: number; failed: boolean };
const queued = (jobs: Job[], key: string, id: string) => jobs.find((j) => j.ctx[key] === id && ["queued", "running", "paused"].includes(j.status));
export const questionFlow = (q: State["questions"][number], jobs: Job[]): Short => ({ steps: ["Queued", "Answering", "Answered"], at: q.answer !== null ? 2 : queued(jobs, "questionId", q.id)?.status === "running" ? 1 : 0, failed: !!q.failed });
export const reportFlow = (r: State["reports"][number], jobs: Job[]): Short => ({ steps: ["Queued", "Writing", "Ready"], at: r.status !== "writing" ? 2 : queued(jobs, "reportId", r.id)?.status === "running" ? 1 : 0, failed: r.status === "failed" });
export function meetingFlow(m: State["meetings"][number], jobs: Job[]): Short {
  const all = m.attendees.length * 2, j = queued(jobs, "meetingId", m.id), spoken = m.turns.length;
  return { steps: ["Queued", spoken < all ? `Opinions ${spoken} of ${all}` : "Opinions", "Summary", "Finished"], at: m.status !== "running" ? 3 : spoken >= all ? 2 : spoken || j?.status === "running" ? 1 : 0, failed: m.status === "failed" };
}
