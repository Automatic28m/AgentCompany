// ตรวจรับกับโปรเจกต์จริงด้วย Agent จริง ใช้โควตา ไม่ push และใช้ฐานข้อมูลแยกจากบริษัทของ CEO: node --test tests/acceptance.live.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createAgent } from "../server/agent.ts";
import { createCompany } from "../server/company.ts";
import { createPreflight } from "../server/selftest.ts";
import { openStore } from "../server/store.ts";
import type { Quota, Role } from "../server/types.ts";
import { liveProject, tmp, tree } from "./helpers.ts";

const root = new URL("../..", import.meta.url).pathname.replace(/\/$/, ""), project = liveProject()!, order = process.env.HQ_TASK, engineer = (process.env.HQ_ENGINEER ?? "software_engineer") as Role;
const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, git = (...a: string[]) => execFileSync("git", a, { cwd: project.repo, env, encoding: "utf8", maxBuffer: 1 << 28 });
function fingerprint() {
  const h = createHash("sha256").update(git("rev-parse", "HEAD") + git("for-each-ref") + git("status", "--porcelain") + git("config", "--local", "--list"));
  for (const f of git("ls-files", "-z").split("\0").filter(Boolean)) if (existsSync(join(project.repo, f))) h.update(f).update(readFileSync(join(project.repo, f)));
  return h.update(String(statSync(join(project.repo, ".git/index")).mtimeMs)).digest("hex");
}
test("งานจริง 1 ชิ้นครบวงจรจนถึงรอ CEO อนุมัติ push", { timeout: 30 * 60_000, skip: !project || !order ? "Set HQ_TASK to a small task for the project" : false }, async () => {
  const before = fingerprint(), workspaces = join(root, "workspaces", "_acceptance"), data = tmp(), store = openStore(join(data, "a.db"));
  rmSync(workspaces, { recursive: true, force: true }); mkdirSync(workspaces, { recursive: true }); mkdirSync(join(root, "workspaces/_env"), { recursive: true }); symlinkSync(join(root, "workspaces/_env"), join(workspaces, "_env"));
  const c = createCompany({ store, projects: [project], workspaces, data, drafts: tmp(), preflight: createPreflight(store, { workspaces, protect: [project.root] }), agent: createAgent(store, data), publishRelease: async () => { throw new Error("การตรวจรับห้าม push"); } });
  store.onEvent((e) => { if (e.kind !== "thinking") console.log(e.at.slice(11, 19), e.kind, (e.employeeId ?? "").replace(`${project.id}-`, ""), e.text.slice(0, 160).replace(/\n/g, " ")); });
  const until = async (ok: () => boolean, what: string) => { while (!ok()) { if (store.getMeta("halted")) throw new Error(String(store.getMeta("halted"))); await new Promise((r) => setTimeout(r, 300)); } console.log("--", what); };
  try {
    for (const r of ["pm", "qa", engineer, "release"] as Role[]) c.addEmployee(project.id, r);
    c.calibrate(project.id); await until(() => !!store.get("employees", `${project.id}-qa`)!.calibration, "Calibrate QA"); const cal = store.get("employees", `${project.id}-qa`)!.calibration!; console.log("QA", cal); assert.equal(cal.found, cal.planted);
    const { id } = c.assign({ projectId: project.id, title: order!.slice(0, 80), brief: order!, size: "s" }), t = () => store.get("tasks", id)!;
    await until(() => /^Waiting for the CEO to (approve|answer)/.test(t().reason) || t().status === "failed", "คำถามหรือแผน"); if (t().questions?.length) { console.log(t().questions); c.answerPlan(t().id, {}); }
    await until(() => t().reason === "Waiting for the CEO to approve the plan" || t().status === "failed", "แผน"); assert.equal(t().status, "proposed", t().reason); console.log(t().criteria.map((x) => x.text));
    const work = join(workspaces, id, "work"); c.approvePlan(id, {});
    await until(() => store.list("jobs").some((j) => j.kind === "work" && j.status === "running") && store.eventsForTask(id).some((e) => e.kind === "action" && /^(Running|Reading|Editing)/.test(e.text) && e.employeeId?.endsWith(engineer)), "เริ่มลงมือ");
    const files = tree(work); assert.ok(!files.some((f) => /ลายเซ็น|\.pdf$|(^|\/)\.env$/.test(f)) && !existsSync(join(work, ".git")));
    const s = Date.now(); await c.pauseTask(id); assert.ok(Date.now() - s < 5000, "หยุดช้า"); assert.equal(t().status, "paused"); console.log("หยุดใน", Date.now() - s, "ms"); c.resumeTask(id);
    await until(() => ["needs_ceo", "failed"].includes(t().status), "จบ"); const x = t();
    console.log(JSON.stringify({ status: x.status, reason: x.reason, changes: x.changes, checks: x.checks.map(({ detail, ...k }) => k), qa: x.qa, rework: x.rework, metrics: x.metrics, release: x.release && { ...x.release, command: "" }, quota: store.getMeta<Quota>("quota") }, null, 1));
    assert.equal(x.status, "needs_ceo"); assert.ok(x.release?.scans.every((k) => k.ok), "ผลตรวจก่อนส่ง"); assert.ok(x.changes.every((k) => project.areas.ownedByCeo.some((a) => k.path.startsWith(a))));
  } finally {
    await c.queue.stopAll(); assert.equal(fingerprint(), before, "repo เดิมเปลี่ยน"); console.log("repo เดิมเหมือนเดิม");
    unlinkSync(join(workspaces, "_env")); for (const d of readdirSync(workspaces)) rmSync(join(workspaces, d), { recursive: true, force: true }); rmSync(workspaces, { recursive: true });
  }
});
