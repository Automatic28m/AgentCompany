import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createCompany, type AgentSpec } from "../server/company.ts";
import { openStore } from "../server/store.ts";
import type { RunResult } from "../server/runner.ts";
import type { JobKind, Project, Release, Role } from "../server/types.ts";
import { fakeProject, git, put, tmp } from "./helpers.ts";

type Reply = object | ((s: AgentSpec) => object | RunResult);
const DEFAULT: Partial<Record<JobKind, Reply>> = {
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
const release = (n = 1): Release => ({ hash: `h${n}`, commit: "c", base: "b", branch: "fix/ai-x", title: "t", body: "b", author: "a", scans: [{ name: "s", ok: true, detail: "" }] });

function office(replies: Partial<Record<JobKind, Reply>> = {}, o: { hire?: Role[]; checksOk?: () => boolean; envAt?: string; renderPdf?: (html: string, file: string) => Promise<void>; onEnv?: (r: string) => void; owned?: string[]; also?: Project } = {}) {
  const project = fakeProject(), store = openStore(":memory:"), specs: AgentSpec[] = [], published: string[] = [], root = tmp();
  if (o.owned) project.areas.ownedByCeo = o.owned;
  let releases = 0; if (o.envAt) symlinkSync(o.envAt, join(root, "_env"));
  const c = createCompany({
    store, projects: [project, ...(o.also ? [o.also] : [])], workspaces: root, data: tmp(), drafts: tmp(), preflight: async () => ({ ok: true }),
    agent: (s) => { specs.push(s); const r = replies[s.job.kind] ?? DEFAULT[s.job.kind]!; const v: any = typeof r === "function" ? r(s) : r;
      return { done: Promise.resolve(v.outcome ? v : { outcome: "completed", output: v, text: "" }), stop: async () => {} }; },
    prepareEnv: async (x) => { o.onEnv?.(x.envRoot); return new Map(); }, runChecks: async () => [{ name: "ai-tests", ok: o.checksOk?.() ?? true, before: "", after: "", detail: "log" }],
    prepareRelease: async () => ({ release: release(++releases), clone: "/clone", moved: false }),
    renderPdf: o.renderPdf ?? (async (_, f) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, "%PDF-"); }),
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
const assign = (o: ReturnType<typeof office>, extra = {}) => o.c.assign({ projectId: "demo", title: "ตั้งค่า x", brief: "ให้ x เป็น 2", size: "s", ...extra });

test("ไม่เริ่มแก้ไฟล์จนกว่า CEO อนุมัติแผน แล้วทำครบวงจรจนถึง PR", async () => {
  const o = office(); assign(o); await o.idle();
  assert.deepEqual(o.kinds(), ["plan", "criteria"]); assert.equal(o.task().status, "proposed"); assert.equal(o.task().criteria[0]!.passed, false);
  o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.deepEqual(o.kinds().slice(2), ["work", "qa", "release_note"]); assert.equal(o.task().status, "needs_ceo"); assert.equal(o.task().criteria[0]!.passed, true); assert.deepEqual(o.published, []);
  await assert.rejects(o.c.decide(o.task().id, { action: "push", hash: "old" })); assert.deepEqual(o.published, []);
  await o.c.decide(o.task().id, { action: "push", hash: "h1" }); assert.equal(o.task().status, "pr_open"); assert.deepEqual(o.published, ["h1"]);
  await o.c.pollPrs(); await o.idle(); assert.equal(o.task().status, "done"); assert.equal(existsSync(join(o.root, o.task().id)), false);
  assert.equal(o.kinds().at(-1), "propose"); assert.equal(o.store.list("tasks").length, 1);
});
test("สิทธิ์ของแต่ละตำแหน่ง", async () => {
  const o = office(); assign(o, { size: "m" }); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  const by = (k: JobKind) => o.specs.find((s) => s.job.kind === k)!;
  assert.equal(by("work").access, "write"); assert.equal(by("qa").access, "read"); assert.equal(by("design").access, "read"); assert.equal(by("release_note").access, "none");
  assert.ok(by("work").readable.every((r) => !r.includes("/repo"))); assert.match(readFileSync(join(by("work").cwd, "_company/TASK.md"), "utf8"), /แก้ตรงจุด/);
});
test("งานใหญ่ค้นคว้าโดยไม่เห็นไฟล์โปรเจกต์", async () => {
  const o = office({ plan: { ...DEFAULT.plan as object, research_question: "วิธี A กับ B ถามที่ a@b.com" } }); assign(o, { size: "l" }); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  const r = o.specs.find((s) => s.job.kind === "research")!; assert.equal(r.access, "web"); assert.doesNotMatch(r.prompt, /a@b\.com/); assert.ok(!r.cwd.includes("work")); assert.ok(o.kinds().includes("design"));
});
test("QA ตีกลับเกิน 2 รอบต้องส่งให้ CEO", async () => {
  const o = office({ qa: { verdict: "fail", summary: "ยัง", criteria: [{ index: 1, passed: false, evidence: "x" }], findings: [{ category: "logic", file: "ai/a.py", line: 1, text: "ผิด" }] } });
  assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.equal(o.kinds().filter((k) => k === "work").length, 3); assert.equal(o.task().status, "needs_ceo"); assert.match(o.task().reason, /2 round/);
  assert.equal(o.store.list("improvements").length, 1); assert.equal(o.store.list("improvements")[0]!.status, "pending");
  assert.doesNotMatch(o.specs.at(-1)!.prompt, /Run ruff before handing in/);
  o.c.decideImprovement(o.store.list("improvements")[0]!.id, true); await o.c.decide(o.task().id, { action: "rework", note: "ลองใหม่" }); await o.idle();
  const w = o.specs.filter((s) => s.job.kind === "work").at(-1)!; assert.match(w.prompt, /Run ruff before handing in/); assert.match(readFileSync(join(w.cwd, "_company/TASK.md"), "utf8"), /ลองใหม่/);
});
test("QA บอกผ่านแต่เกณฑ์ไม่ครบต้องถือว่าไม่ผ่าน", async () => {
  const o = office({ qa: { verdict: "pass", summary: "", criteria: [], findings: [] } }); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(o.task().qa!.verdict, "fail");
});
test("ตัวตรวจไม่ผ่านไม่เรียก QA", async () => {
  let n = 0; const o = office({}, { checksOk: () => ++n > 1 }); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.deepEqual(o.kinds().slice(2), ["work", "work", "qa", "release_note"]); assert.equal(o.task().metrics.firstPassChecks, false);
});
test("แก้นอกขอบเขตต้องหยุด และ CEO อนุญาตเป็นรายไฟล์ได้", async () => {
  const o = office({ work: (s) => { put(s.cwd, { "ai/a.py": "x = 2\n", "web/b.js": "2\n" }); return { summary: "", remaining: [], message: null }; } });
  assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(o.task().status, "failed"); assert.deepEqual(o.task().violations, ["web/b.js"]);
  o.c.grantViolations(o.task().id); await o.idle(); assert.equal(o.task().status, "needs_ceo"); assert.deepEqual(o.task().grant, ["web/b.js"]);
});
test("พนักงานถามกันเองได้ เกิน 2 รอบ PM ตัดสิน", async () => {
  const o = office({ work: (s) => { const n = o.kinds().filter((k) => k === "work").length; if (n <= 3) return { summary: "", remaining: [], message: { to: "cto", type: "ask", text: "ใช้ค่าใด" } }; put(s.cwd, { "ai/a.py": "x = 2\n" }); return { summary: "", remaining: [], message: null }; } });
  assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.deepEqual(o.kinds().filter((k) => k === "reply" || k === "arbitrate"), ["reply", "reply", "arbitrate"]); assert.equal(o.task().status, "needs_ceo"); assert.ok(o.store.list("messages").length <= 8);
});
test("ข้อความอัตโนมัติไม่เกิน 8 ฉบับต่องาน", async () => {
  const o = office({ work: () => ({ summary: "", remaining: [], message: { to: ["cto", "qa", "pm"][o.kinds().length % 3], type: "ask", text: "?" } }) }); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.equal(o.task().status, "needs_ceo"); assert.ok(o.store.list("messages").length <= 8, String(o.store.list("messages").length));
});
test("HR เสนอเกินสิทธิ์ไม่ได้ และจ้างเมื่อ CEO อนุมัติเท่านั้น", async () => {
  const o = office({ hire: { positions: [{ role: "ai_engineer", reason: "r", qualification: "q", model: "gpt-x", writable: ["ai/", "web/", "../"] }, { role: "qa", reason: "r", qualification: "q", model: "claude-sonnet-5-6", writable: ["ai/"] }, { role: "king", reason: "", qualification: "", model: "", writable: [] }] } }, { hire: [] });
  assert.deepEqual(o.store.list("employees").map((e) => e.role), ["hr"]); o.c.requestHiring("demo", ""); await o.idle();
  const h = o.store.list("hires"); assert.equal(h.length, 2); assert.deepEqual(h[0]!.writable, ["ai/"]); assert.equal(h[0]!.model, "claude-opus-5-6"); assert.deepEqual(h[1]!.writable, []);
  assert.throws(() => assign(o), /Not hired yet:/); o.c.decideHire(h[0]!.id, true, {}); o.c.decideHire(h[1]!.id, true, {}); await o.idle(); assert.equal(o.emp("qa").calibration!.found, 3);
});
test("โปรเจกต์ที่ไม่มีโฟลเดอร์ประจำตำแหน่ง วิศวกรแก้ได้เฉพาะโฟลเดอร์ของ CEO ที่ HR เสนอ", async () => {
  const o = office({ hire: { positions: [{ role: "software_engineer", reason: "r", qualification: "q", model: "claude-opus-5-6", writable: ["app/", "lib/", "web/", "../"] }] } }, { hire: [], owned: ["app/", "lib/", "docs/"] });
  o.c.requestHiring("demo", ""); await o.idle(); assert.deepEqual(o.store.list("hires")[0]!.writable, ["app/", "lib/"]);
});
test("CTO ไม่เห็นกฎของโปรเจกต์อื่นเมื่อเสนอกฎใหม่", async () => {
  const o = office({}, { hire: [] }), rule = (id: string, projectId: string, text: string) => o.store.put("improvements", { id, projectId, at: "", category: "c", role: "qa", rule: text, reason: "", status: "approved" });
  rule("a", "demo", "Own rule"); rule("b", "other", "Foreign rule"); o.store.put("lessons", { id: "demo:x", projectId: "demo", category: "x", count: 2, examples: ["#1: y"], raised: false });
  o.store.put("hires", { id: "h", projectId: "demo", role: "cto", reason: "", qualification: "", model: "claude-opus-5-6", writable: [], status: "pending" }); o.c.decideHire("h", true, {}); await o.idle();
  const s = o.specs.find((x) => x.job.kind === "harness")!; assert.match(s.prompt, /Own rule/); assert.doesNotMatch(s.prompt, /Foreign rule/);
});
test("สองโปรเจกต์: งาน คำถาม และรายงานของโปรเจกต์หนึ่งไม่เห็นและไม่แก้อีกโปรเจกต์", async () => {
  const also: Project = { ...fakeProject({ "only-b.md": "B\n" }), id: "other", name: "Other name", client: "Other client" };
  const o = office({}, { also }), look = (p: Project) => [git(p.repo, "rev-parse", "HEAD"), git(p.repo, "status", "--porcelain"), git(p.repo, "branch", "-a")].map(String).join("|"), before = [o.project, also].map(look);
  o.c.addEmployee("other", "pm"); o.store.put("tasks", { ...structuredClone({ id: "other-1", number: 1, projectId: "other", title: "Foreign task", status: "done", reason: "", summary: "" }) } as any);
  assign(o); await o.idle(); o.c.approvePlan(o.store.get("tasks", "demo-1")!.id, {}); await o.idle();
  o.c.ask(o.emp("pm").id, "สรุป"); o.c.requestReport({ employeeId: o.emp("pm").id, topic: "สรุป" }); o.c.requestProposal("demo", ""); await o.idle();
  assert.ok(o.specs.length >= 8, String(o.specs.length));
  for (const s of o.specs) { assert.equal(s.job.projectId, "demo"); assert.doesNotMatch(s.prompt, /Other name|Other client|Foreign task/); assert.ok(!existsSync(join(s.cwd, "only-b.md"))); assert.ok(s.readable.every((x) => !x.startsWith(also.root))); }
  assert.deepEqual([o.project, also].map(look), before);
  const n = o.specs.length; o.c.ask("other-pm", "summary"); await o.idle();
  const s = o.specs[n]!; assert.match(s.prompt, /Other name/); assert.doesNotMatch(s.prompt, /Project: Demo|ตั้งค่า x/); assert.ok(existsSync(join(s.cwd, "only-b.md"))); assert.notEqual(s.job.sessionId, o.specs[n - 1]!.job.sessionId);
});
test("โฟลเดอร์ที่เปิดให้อ่านไปถึงเฉพาะพนักงานของโปรเจกต์นั้น และข้อมูลดิบถึงเฉพาะวิศวกร", async () => {
  const o = office({}, { also: { ...fakeProject(), id: "other" } }), dir = (s: AgentSpec) => join(s.cwd, "_company/shared"), seen = new Map<string, boolean>();
  put(o.project.root, { "extra/d/r1.json": '{"label":"fall"}', "extra/d/r1.csv": "1\n" }); o.project.sharedFolders = [{ path: "extra/d", kind: "dataset", summarise: ["label"] }];
  o.c.addEmployee("other", "pm"); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); o.c.ask(o.emp("pm").id, "next step?"); await o.idle(); o.c.ask("other-pm", "x"); await o.idle();
  for (const s of o.specs) { seen.set(`${s.job.projectId}:${s.job.kind}`, existsSync(join(dir(s), "OVERVIEW.md"))); assert.equal(s.readable.some((r) => r.endsWith("_shared/demo/raw")), s.job.kind === "work", s.job.kind); assert.equal(/Raw recordings are in/.test(s.prompt), s.job.kind === "work"); }
  assert.equal(seen.get("demo:ask"), true); assert.equal(seen.get("demo:work"), true); assert.equal(seen.get("other:ask"), false); assert.doesNotMatch(o.specs.at(-1)!.prompt, /Shared project data/);
  assert.ok(o.task().changes.every((c) => !c.path.startsWith("_company"))); assert.equal(readFileSync(join(o.project.root, "extra/d/r1.csv"), "utf8"), "1\n");
});
test("รายการของโปรเจกต์หนึ่งไม่ถูกบังด้วยความเคลื่อนไหวของอีกโปรเจกต์", () => {
  const o = office({}, { also: { ...fakeProject(), id: "other" } }), add = (id: string, projectId: string) => o.store.put("proposals", { id, projectId, at: "", context: "", status: "open", options: [], recommended: 0 } as any);
  add("mine", "demo"); for (let i = 0; i < 9; i++) add(`x${i}`, "other");
  assert.ok(o.c.state().proposals.some((x) => x.id === "mine"));
});
test("QA ที่ปรับเทียบไม่ผ่านรับงานไม่ได้", () => { const o = office(); o.store.put("employees", { ...o.emp("qa"), calibration: { found: 1, planted: 3, at: "" } }); assert.throws(() => assign(o), /calibration/); });
test("ประชุม 2 รอบแล้วเลขาสรุป จำกัด 3 คน", async () => {
  const o = office(); const ids = (["pm", "cto", "qa"] as Role[]).map((r) => o.emp(r).id); assert.throws(() => o.c.meet("demo", "Topic", [...ids, o.emp("hr").id]), /3 /);
  o.c.meet("demo", "Topic", ids); await o.idle(); const m = o.store.list("meetings")[0]!; assert.equal(m.turns.length, 6); assert.deepEqual(m.summary!.decisions, ["ทำ A"]);
});
test("PM เสนอได้แต่เริ่มงานเองไม่ได้", async () => {
  const o = office(); o.c.requestProposal("demo", ""); await o.idle(); assert.equal(o.store.list("tasks").length, 0); o.c.chooseProposal(o.store.list("proposals")[0]!.id, 0); await o.idle(); assert.equal(o.task().status, "proposed");
});
test("ถามพนักงานและรายงานประจำวัน", async () => { const o = office(); o.c.ask(o.emp("cto").id, "เป็นอย่างไร"); await o.idle(); assert.match(o.store.list("questions")[0]!.answer!, /ตอบ/); assert.match(o.c.report("demo"), /Daily status report/); });
test("หยุดกลางคันแล้วทำต่อ", async () => {
  let stopped = false; const o = office({ work: (s) => { if (!stopped) { stopped = true; return { outcome: "stopped", output: null, text: "" }; } return (DEFAULT.work as any)(s); } });
  assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(o.task().status, "paused"); o.c.resumeTask(o.task().id); await o.idle(); assert.equal(o.task().status, "needs_ceo");
});
test("งานที่ผิดพลาดลองใหม่ได้ และยกเลิกแล้วลบสำเนา", async () => {
  let bad = true; const o = office({ work: (s) => { if (bad) { bad = false; return { outcome: "error", output: null, text: "boom" }; } return (DEFAULT.work as any)(s); } });
  assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(o.task().status, "failed"); o.c.resumeTask(o.task().id); await o.idle(); assert.equal(o.task().status, "needs_ceo");
  await o.c.cancelTask(o.task().id); assert.equal(o.task().status, "cancelled"); assert.equal(existsSync(join(o.root, o.task().id)), false);
});
test("ยกเลิกการประชุมหรือคำถามที่พักอยู่แล้วเริ่มใหม่ได้", async () => {
  const stop = () => ({ outcome: "stopped" as const, output: null, text: "" }), o = office({ meeting: stop, ask: stop }), ids = [o.emp("pm").id, o.emp("cto").id];
  o.c.meet("demo", "ก", ids); await o.idle(); o.c.ask(ids[0]!, "?"); await o.idle();
  for (const j of o.store.list("jobs").filter((x) => x.status === "paused")) await o.c.cancelJob(j.id);
  assert.equal(o.store.list("meetings")[0]!.status, "failed"); assert.equal(o.store.list("questions")[0]!.failed, true); o.c.meet("demo", "ข", ids);
});
test("ส่งตำแหน่งจริงของแพ็กเกจให้ระบบป้องกัน แม้โฟลเดอร์เป็น symbolic link", async () => {
  const real = join(tmp(), "env"); mkdirSync(real); let used = "";
  const o = office({}, { envAt: real, onEnv: (r) => { used = r; } }); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(used, real);
});
test("รายงาน PDF ใช้สิทธิ์อ่านอย่างเดียว ปิดบังข้อมูลส่วนตัว และกลับมารอ CEO", async () => {
  const o = office(); assert.throws(() => o.c.requestReport({ employeeId: o.emp("pm").id, topic: " " }));
  o.c.requestReport({ employeeId: o.emp("pm").id, topic: "Recall", lang: "th" }); assert.equal(o.store.list("reports")[0]!.status, "writing"); await o.idle();
  const r = o.store.list("reports")[0]!, s = o.specs[0]!; assert.equal(s.access, "read"); assert.match(s.prompt, /formal Thai/); assert.equal(r.status, "ready"); assert.equal(r.seen, false); assert.doesNotMatch(r.sources[0]!, /@/);
  assert.equal(readFileSync(await o.c.reportFile(r.id), "utf8"), "%PDF-"); assert.equal("body" in o.c.state().reports[0]!, false); o.c.seeReport(r.id); assert.equal(o.c.state().reports[0]!.seen, true);
  await assert.rejects(o.c.reportFile("../../x"), /Report not found/);
});
test("สร้าง PDF ไม่สำเร็จต้องเก็บเนื้อหาไว้ และสร้างใหม่ได้โดยไม่เรียก Agent ซ้ำ", async () => {
  let fail = true; const o = office({}, { renderPdf: async (_, f) => { if (fail) throw new Error("no browser"); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, "%PDF-"); } });
  o.c.requestReport({ employeeId: o.emp("qa").id, topic: "x" }); await o.idle(); const id = o.store.list("reports")[0]!.id; assert.equal(o.store.get("reports", id)!.status, "failed"); assert.match(o.store.get("reports", id)!.error, /no browser/);
  fail = false; await o.c.makePdf(id); assert.equal(o.store.get("reports", id)!.status, "ready"); assert.equal(o.specs.length, 1);
});
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
test("รูปที่ CEO แนบไปถึงพนักงานเฉพาะงานนั้น และไม่ปนกับไฟล์ที่แก้", async () => {
  const seen: Record<string, boolean> = {}, look = (s: AgentSpec) => { seen[s.job.kind] = existsSync(join(s.cwd, "_company/pictures/1.png")); };
  const o = office({ ask: (s) => { look(s); return { answer: "x", references: [] }; }, plan: (s) => { look(s); return DEFAULT.plan as object; }, work: (s) => { look(s); return (DEFAULT.work as (s: AgentSpec) => object)(s); }, qa: (s) => { look(s); return DEFAULT.qa as object; } });
  const id = o.c.pictures.save(PNG); o.c.ask(o.emp("cto").id, "?", [id]); await o.idle(); assert.equal(seen.ask, true); assert.match(o.specs[0]!.prompt, /_company\/pictures\/1\.png/);
  o.c.ask(o.emp("cto").id, "?"); await o.idle(); assert.equal(seen.ask, false); assert.doesNotMatch(o.specs[1]!.prompt, /Pictures from the CEO/);
  assign(o, { pictures: [id] }); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.deepEqual([seen.plan, seen.work, seen.qa], [true, true, true]); assert.deepEqual(o.task().changes.map((c) => c.path), ["ai/a.py"]);
});
test("รับเฉพาะรูปจริงและรหัสที่ระบบออกให้", () => {
  const o = office(), id = o.c.pictures.save(PNG); for (const b of [Buffer.from("<svg/>"), Buffer.from("%PDF-"), Buffer.alloc(0)]) assert.throws(() => o.c.pictures.save(b), /PNG and JPEG/);
  for (const p of [["../company.db"], ["x.png"], [id, id, id, id, id, id], "x"]) assert.throws(() => o.c.ask(o.emp("cto").id, "?", p as string[])); assert.equal(o.store.list("questions").length, 0);
});
