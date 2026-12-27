export type Role = "hr" | "secretary" | "pm" | "cto" | "ai_engineer" | "software_engineer" | "qa" | "release" | "research" | "writer";
export type Access = "none" | "read" | "write" | "web";
export type EventKind = "action" | "message" | "thinking" | "denied" | "quota" | "status" | "error";
export type CompanyEvent = {
  id: number; at: string; projectId: string | null; taskId: string | null; employeeId: string | null;
  kind: EventKind; text: string; data: unknown;
};
export type Check = { name: string; path: string; setup?: string; run: string; baseline?: string };
/** โฟลเดอร์นอก repo ที่ CEO เปิดให้พนักงานอ่าน summarise คือช่องใน metadata ที่ระบบนับให้ */
export type SharedFolder = { path: string; kind: "documents" | "dataset"; summarise?: string[] };
export type Project = {
  id: string; name: string; client: string; root: string; repo: string; baseBranch: string;
  readFirst: string[]; readFirstOutsideRepo: string[]; checks: Check[]; targets: unknown;
  areas: { ownedByCeo: string[]; ownedByTeammates: string[]; shared: string[] };
  deniedPaths: string[]; deniedExcept: string[];
  /** false เฉพาะโปรเจกต์ที่ CEO ยกเว้นตัวตรวจ PR ของทีม */
  teamGuard?: boolean;
  sharedFolders?: SharedFolder[];
};
export type Employee = {
  id: string; projectId: string; role: Role; name: string; title: string; academy: string; model: string; degree: string;
  major: string; writable: string[]; hiredAt: string; calibration?: { found: number; planted: number; at: string } | undefined;
  stats: { runs: number; passed: number; rejected: number; quota: number };
};
export type TaskStatus = "proposed" | "queued" | "running" | "checking" | "needs_ceo" | "pr_open" | "done" | "paused" | "failed" | "cancelled";
export type Stage = "plan" | "research" | "design" | "work" | "checks" | "qa" | "release_note" | "ceo" | "pr";
export type Criterion = { text: string; passed: boolean; evidence: string };
export type CheckResult = { name: string; ok: boolean; before: string; after: string; detail: string; skipped?: boolean };
export type Change = { path: string; kind: "added" | "modified" | "deleted"; added: number; removed: number; link?: boolean };
export type Release = {
  hash: string; commit: string; base: string; branch: string; title: string; body: string; author: string;
  scans: { name: string; ok: boolean; detail: string }[]; command?: string;
  message?: string; onto?: string | null; // ข้อความ commit และ commit เดิมบน GitHub ที่งานนี้ต่อยอด
};
/** คำถามของ PM ก่อนวางแผน พร้อมคำตอบที่แนะนำ */
export type PlanQuestion = { question: string; why: string; recommended: string };
/** ขั้นตอนลงมือทำที่ CEO อนุมัติ done คือสิ่งที่วิศวกรแจ้ง ไม่ใช่ผลตรวจ */
export type Step = { title: string; detail: string; done: boolean };
export type Task = {
  id: string; number: number; projectId: string; employeeId: string; title: string; brief: string; size: "s" | "m" | "l";
  criteria: Criterion[]; status: TaskStatus; stage: Stage; reason: string; rework: number; sessionId: string | null;
  notes: string[]; changes: Change[]; checks: CheckResult[]; qa: { verdict: "pass" | "fail"; summary: string; review?: Reading[]; /** ส่วนที่ QA เห็นว่าตัดออกได้ */ simpler?: string } | null;
  release: Release | null; prUrl: string | null; prState: string | null; createdAt: string; updatedAt: string;
  grant: string[]; subtasks: { title: string; brief: string }[]; researchQuestion: string; research: string; approach: string; risks: string;
  pushed: Release | null; violations: string[]; summary: string; planApproved?: boolean; pictures?: string[];
  questions?: PlanQuestion[]; answers?: { question: string; answer: string }[]; /** ถามได้รอบเดียวต่องาน */ asked?: boolean;
  steps?: Step[]; /** รอบที่ลงมือทำ เริ่มที่ 1 */ round?: number; /** งานเดิมที่รอบนี้ทำต่อ */ follows?: string;
  /** สิ่งที่วิศวกรเสนอให้จำ เข้าสมุดบันทึกเมื่อ CEO อนุมัติส่งมอบ */ learned?: Learned[];
  metrics: { startedAt: string | null; firstPassChecks: boolean | null; qaFound: number; quota: number; runs: number; tokens?: Tokens };
};
/** จำนวนโทเคนที่ผู้ให้บริการรายงาน แยกตามราคาที่ต่างกัน */
export type Tokens = { input: number; cacheWrite: number; cacheRead: number; output: number };
/** ระดับความสำคัญของไฟล์ที่แก้ core คือส่วนที่ส่วนอื่นพึ่งพา */
export type Reading = { file: string; level: "core" | "feature" | "isolated"; why: string };
export type Learned = { kind: "decision" | "tried" | "open"; text: string; evidence: string };
export type Note = Learned & { id: string; projectId: string; taskId: string; number: number; at: string; status: "kept" | "removed" | "replaced"; /** ข้อความของวิศวกรก่อนที่ CEO แก้ */ said?: string };
export type JobKind = "hire" | "calibrate" | "plan" | "criteria" | "research" | "design" | "work" | "checks" | "qa" | "release_note" | "prepare"
  | "reply" | "arbitrate" | "propose" | "ask" | "meeting" | "meeting_summary" | "harness" | "report";
export type Job = {
  id: string; seq: number; projectId: string; taskId: string | null; employeeId: string | null; kind: JobKind;
  status: "queued" | "running" | "paused" | "done" | "failed" | "cancelled"; reason: string; prompt: string;
  sessionId: string; resume: boolean; ctx: Record<string, string>;
};
export type Message = {
  id: string; at: string; projectId: string; taskId: string | null; from: string; to: string;
  type: "ask" | "answer" | "handoff" | "reject" | "dispute" | "blocked"; text: string;
};
export type Hire = {
  id: string; projectId: string; role: Role; reason: string; qualification: string; model: string;
  writable: string[]; status: "pending" | "approved" | "rejected";
};
export type Proposal = {
  id: string; projectId: string; at: string; context: string; status: "open" | "chosen" | "dismissed"; recommended: number;
  options: { title: string; goal: string; evidence: string; reason: string; cost: string; risk: string }[];
};
export type Meeting = {
  id: string; projectId: string; at: string; topic: string; attendees: string[]; status: "running" | "done" | "failed";
  turns: { employeeId: string; round: number; text: string }[];
  summary: { decisions: string[]; conflicts: string[]; actions: string[] } | null;
};
export type Question = { id: string; projectId: string; at: string; employeeId: string; text: string; answer: string | null; failed?: boolean; pictures?: string[]; /** คำถามแรกของบทสนทนา */ thread?: string; /** งานที่ถามถึง */ about?: string; /** false คือมีคำตอบแล้วแต่ CEO ยังไม่ได้อ่าน */ seen?: boolean };
export type Report = {
  id: string; projectId: string; at: string; employeeId: string; topic: string; lang: "en" | "th"; layout: "pages" | "document";
  title: string; body: string; sources: string[]; status: "writing" | "ready" | "failed"; error: string; seen: boolean; pictures?: string[];
};
export type Lesson = { id: string; projectId: string; category: string; count: number; examples: string[]; raised: boolean };
export type Improvement = {
  id: string; projectId: string; at: string; category: string; role: Role; rule: string; reason: string; status: "pending" | "approved" | "rejected" | "retired"; /** ข้อความก่อนที่ CEO แก้ */ history?: { at: string; rule: string }[];
};
export type Quota = {
  fiveHour: number; sevenDay: number; fiveHourResetsAt: number; sevenDayResetsAt: number; usingOverage: boolean; measuredAt: number;
};
export type Outcome = "completed" | "stopped" | "timeout" | "usage_limit" | "auth" | "error";
export type State = {
  projects: { id: string; name: string; client: string }[]; employees: Employee[]; tasks: Task[]; jobs: Job[]; messages: Message[];
  hires: Hire[]; proposals: Proposal[]; meetings: Meeting[]; questions: Question[]; reports: Omit<Report, "body" | "sources">[]; improvements: Improvement[]; notes: Note[];
  quota: Quota | null; halted: string | null; wait: string | null; lastEventId: number; memoryMb: number;
};
