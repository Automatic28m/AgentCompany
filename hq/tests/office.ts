/** สำนักงานจำลองสำหรับการทดสอบ ใช้คำตอบที่เขียนไว้ ไม่เรียก Agent จริง */
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createCompany, type AgentSpec } from "../server/company.ts";
import type { RunResult } from "../server/runner.ts";
import { openStore } from "../server/store.ts";
import type { JobKind, Project, Release, Role } from "../server/types.ts";
import { fakeProject, put, tmp } from "./helpers.ts";

export type Reply = object | ((s: AgentSpec) => object | RunResult);
export const DEFAULT: Partial<Record<JobKind, Reply>> = {
  plan: { summary: "แผน", assignee: "ai_engineer", criteria: ["x เป็น 2"], research_question: "", risks: "ต่ำ", subtasks: [] },
  criteria: { criteria: [" ai/a.py มี x = 2"], note: "" },
  work: (s) => { put(s.cwd, { "ai/a.py": "x = 2\n" }); return { summary: "แก้แล้ว", remaining: [], message: null }; },
  qa: { verdict: "pass", summary: "ครบ", criteria: [{ index: 1, passed: true, evidence: "ai/a.py:1" }], findings: [] },
  design: { approach: "แก้ตรงจุด", concerns: "" }, research: { summary: "ผลค้น", sources: ["https://e.org"] },
  release_note: { branch: "fix/ai-x", title: "fix(ai): set x", body: "## What", commit_message: "fix(ai): set x" },
  propose: { recommended: 1, options: [{ title: "ทำ A", goal: "g", evidence: "e", reason: "r", cost: "c", risk: "k" }] },
  reply: { answer: "ใช้ค่า 2" }, arbitrate: { decision: "ทำตาม QA", escalate: false }, ask: { answer: "ตอบ", references: ["ai/a.py"] },
  meeting: { opinion: "เห็นด้วย" }, meeting_summary: { decisions: ["ทำ A"], conflicts: [], actions: ["Task 1"] },
  harness: { worthwhile: true, role: "ai_engineer", rule: "Run ruff before handing in", reason: "ซ้ำ" }, hire: { positions: [] }, report: { title: "Recall is 2 points short", body: "## The model misses the target\n\nRecall is 83% [1].", sources: ["docs/c.md:1 a@b.com"] },
  calibrate: { verdict: "fail", summary: "", criteria: [], findings: [{ category: "logic", file: "service/alarm.py", line: 8, text: "" }, { category: "logic", file: "service/alarm.py", line: 14, text: "" }, { category: "logic", file: "service/alarm.py", line: 20, text: "" }] },
};
export const release = (n = 1): Release => ({ hash: `h${n}`, commit: "c", base: "b", branch: "fix/ai-x", title: "t", body: "b", author: "a", scans: [{ name: "s", ok: true, detail: "" }] });

export function office(replies: Partial<Record<JobKind, Reply>> = {}, o: { hire?: Role[]; checksOk?: () => boolean; envAt?: string; renderPdf?: (html: string, file: string) => Promise<void>; onEnv?: (r: string) => void; owned?: string[]; also?: Project; guide?: () => { name: string; text: string } | null; fetchSheet?: (id: string, gid: string) => Promise<string> } = {}) {
  const project = fakeProject(), store = openStore(":memory:"), specs: AgentSpec[] = [], published: string[] = [], root = tmp();
  if (o.owned) project.areas.ownedByCeo = o.owned;
  let releases = 0; if (o.envAt) symlinkSync(o.envAt, join(root, "_env"));
  const c = createCompany({
    store, projects: [project, ...(o.also ? [o.also] : [])], workspaces: root, data: tmp(), drafts: tmp(), preflight: async () => ({ ok: true }),
    agent: (s) => { specs.push(s); const r = replies[s.job.kind] ?? DEFAULT[s.job.kind]!; const v: any = typeof r === "function" ? r(s) : r;
      return { done: Promise.resolve(v.outcome ? v : { outcome: "completed", output: v, text: "" }), stop: async () => {} }; },
    prepareEnv: async (x) => { o.onEnv?.(x.envRoot); return new Map(); }, runChecks: async () => [{ name: "ai-tests", ok: o.checksOk?.() ?? true, before: "", after: "", detail: "log" }],
    prepareRelease: async () => ({ release: release(++releases), clone: "/clone", moved: false }),
    ...(o.fetchSheet ? { fetchSheet: o.fetchSheet } : {}), reportGuide: o.guide ?? (() => null), renderPdf: o.renderPdf ?? (async (_, f) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, "%PDF-"); }),
    publishRelease: async (x) => { if (x.approvedHash !== x.release.hash) throw new Error("เปลี่ยนไปหลังอนุมัติ"); published.push(x.release.hash); return "https://github.com/o/r/pull/7"; },
    readPr: async () => ({ state: "merged", url: "https://github.com/o/r/pull/7", failed: [], pending: 0, review: "" }),
  });
  for (const r of o.hire ?? ["pm", "qa", "cto", "ai_engineer", "release", "secretary", "research"] as Role[]) c.addEmployee(project.id, r);
  for (const e of store.list("employees")) if (e.role === "qa") store.put("employees", { ...e, calibration: { found: 3, planted: 3, at: "" } });
  const idle = async () => { for (let i = 0; i < 400; i++) { await new Promise((r) => setTimeout(r, 5)); if (!c.queue.current() && !store.list("jobs").some((j) => j.status === "queued")) return; } throw new Error("ไม่จบ"); };
  const emp = (role: Role) => store.list("employees").find((e) => e.role === role)!;
  const kinds = () => specs.map((s) => s.job.kind);
  return { c, store, project, specs, published, root, idle, emp, kinds, task: () => store.list("tasks")[0]! };
}
export const assign = (o: ReturnType<typeof office>, extra = {}) => o.c.assign({ projectId: "demo", title: "ตั้งค่า x", brief: "ให้ x เป็น 2", size: "s", ...extra });
