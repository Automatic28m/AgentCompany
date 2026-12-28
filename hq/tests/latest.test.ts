import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { baseRef, fetchBase } from "../server/latest.ts";
import { createWorkspace, listChanges, openWorkspace, updateWorkspace } from "../server/workspace.ts";
import { assign, office } from "./office.ts";
import { fakeProject, git, put, tmp } from "./helpers.ts";

/** เพื่อนร่วมทีม merge งานขึ้น origin โดยที่ repo ของ CEO ยังไม่ได้ดึง */
function team(repo: string) {
  const origin = join(tmp(), "origin.git"), mate = join(tmp(), "mate");
  execFileSync("git", ["clone", "-q", "--bare", repo, origin]); git(repo, "remote", "add", "origin", origin); execFileSync("git", ["clone", "-q", "-b", "develop", origin, mate]);
  return { origin, merge: (files: Record<string, string>, gone: string[] = []) => { put(mate, files); for (const f of gone) rmSync(join(mate, f)); git(mate, "add", "-A"); git(mate, "commit", "-qm", "merged"); git(mate, "push", "-q", "origin", "develop"); return git(mate, "rev-parse", "HEAD"); } };
}
const read = (dir: string, f: string) => readFileSync(join(dir, f), "utf8");

test("ดึงฉบับล่าสุดจาก origin โดยไม่แตะ branch และไฟล์ของ CEO", async () => {
  const p = fakeProject(), t = team(p.repo); git(p.repo, "switch", "-qc", "mine"); put(p.repo, { "ai/a.py": "unsaved\n" });
  const own = () => [git(p.repo, "rev-parse", "HEAD", "develop"), git(p.repo, "branch", "--show-current"), read(p.repo, "ai/a.py")], before = own(), head = t.merge({ "ai/new.py": "n\n" });
  assert.equal(await fetchBase(p), true); assert.equal(git(p.repo, "rev-parse", baseRef(p)), head); assert.deepEqual(own(), before);
});
test("repo ที่ไม่มี origin ใช้ branch ในเครื่อง ส่วน origin ที่ติดต่อไม่ได้ต้องแจ้ง", async () => {
  const p = fakeProject(); assert.equal(await fetchBase(p), false); assert.equal(baseRef(p), "develop");
  git(p.repo, "remote", "add", "origin", "/no/such/repo.git"); await assert.rejects(fetchBase(p), /Couldn't get the latest develop from origin/);
});
test("เครือข่ายสะดุดชั่วขณะ ระบบลองใหม่เอง", async () => {
  const p = fakeProject(), head = team(p.repo).merge({ "ai/new.py": "n\n" }), dir = tmp(), bin = join(dir, "git");
  writeFileSync(bin, `#!/bin/sh\necho x >> "${dir}/calls"\n[ $(wc -l < "${dir}/calls") -lt 3 ] && { echo "fatal: unable to access: Connection reset by peer" >&2; exit 128; }\nexec git "$@"\n`, { mode: 0o755 });
  assert.equal(await fetchBase(p, {}, 1, bin), true); assert.equal(git(p.repo, "rev-parse", baseRef(p)), head);
});
test("งานใหม่ PM และวิศวกรเริ่มจากฉบับล่าสุดบน origin", async () => {
  const seen: string[] = [], see = (s: { cwd: string }) => seen.push(existsSync(join(s.cwd, "ai/new.py")) ? "new" : "old");
  const o = office({ plan: (s) => { see(s); return { summary: "p", assignee: "ai_engineer", criteria: ["x"], research_question: "", risks: "", subtasks: [] }; }, work: (s) => { see(s); put(s.cwd, { "ai/a.py": "x = 2\n" }); return { summary: "s", remaining: [], message: null }; } });
  const head = team(o.project.repo).merge({ "ai/new.py": "n\n" }); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.deepEqual(seen, ["new", "new"]); assert.equal(openWorkspace(o.root, o.task().id)!.baseCommit, head);
  for (const k of ["plan", "work"]) assert.match(o.specs.find((s) => s.job.kind === k)!.prompt, new RegExp(`develop at ${head.slice(0, 7)}`));
});
test("งานที่ส่งกลับไปแก้ย้ายมาอยู่บนฉบับล่าสุดและเก็บงานเดิมไว้", async () => {
  const o = office(), t = team(o.project.repo); assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle(); assert.equal(o.task().status, "needs_ceo");
  const head = t.merge({ "docs/plan.md": "p\n" }); await o.c.decide(o.task().id, { action: "rework", message: "Read docs/plan.md" } as never); await o.idle();
  const ws = openWorkspace(o.root, o.task().id)!; assert.equal(ws.baseCommit, head); assert.equal(read(ws.work, "docs/plan.md"), "p\n"); assert.equal(read(ws.work, "ai/a.py"), "x = 2\n");
  assert.deepEqual(o.task().changes.map((c) => c.path), ["ai/a.py"]);
});
test("ดึงไม่ได้: งานหยุดพร้อมสาเหตุและทำต่อได้ ส่วนคำถามยังตอบได้และบอกว่าอาจเก่า", async () => {
  const o = office(), t = team(o.project.repo); renameSync(t.origin, `${t.origin}.off`); assign(o); await o.idle();
  assert.equal(o.task().status, "failed"); assert.match(o.task().reason, /Couldn't get the latest develop/); assert.equal(o.specs.length, 0);
  o.c.ask(o.emp("ai_engineer").id, "?"); await o.idle(); assert.match(o.specs.at(-1)!.prompt, /may be out of date/);
  renameSync(`${t.origin}.off`, t.origin); o.c.resumeTask(o.task().id); await o.idle(); assert.equal(o.task().reason, "Waiting for the CEO to approve the plan");
});
test("รวมงานของวิศวกรกับฉบับใหม่ทีละไฟล์ และทำเครื่องหมายจุดที่ชนกัน", () => {
  const p = fakeProject({ "ai/both.py": "1\n2\n3\n4\n5\n6\n7\n", "ai/clash.py": "a\n", "ai/drop.py": "d\n", "ai/gone.py": "g\n", "ai/kept.py": "k\n" }), t = team(p.repo), root = tmp();
  const ws = createWorkspace({ project: p, repo: p.repo, ref: "develop", taskId: "t1", brief: "b", root });
  put(ws.work, { "ai/both.py": "ONE\n2\n3\n4\n5\n6\n7\n", "ai/clash.py": "mine\n", "ai/mine.py": "m\n", "ai/gone.py": "edited\n", "_company/HANDOFF.md": "notes" }); rmSync(join(ws.work, "ai/drop.py")); rmSync(join(ws.work, "ai/kept.py"));
  const head = t.merge({ "ai/both.py": "1\n2\n3\n4\n5\n6\nSEVEN\n", "ai/clash.py": "theirs\n", "ai/kept.py": "changed\n", "web/b.js": "2\n" }, ["ai/gone.py"]); git(p.repo, "fetch", "-q", "origin");
  const r = updateWorkspace({ project: p, repo: p.repo, ref: "origin/develop", root, ws });
  assert.equal(r.moved, true); assert.equal(r.ws.baseCommit, head); assert.deepEqual(r.conflicts.sort(), ["ai/clash.py", "ai/gone.py", "ai/kept.py"]);
  assert.equal(read(ws.work, "ai/both.py"), "ONE\n2\n3\n4\n5\n6\nSEVEN\n"); assert.match(read(ws.work, "ai/clash.py"), /<<<<<<< [^]*mine[^]*=======[^]*theirs[^]*>>>>>>> /);
  assert.equal(read(ws.work, "web/b.js"), "2\n"); assert.equal(read(ws.work, "ai/gone.py"), "edited\n"); assert.equal(read(ws.work, "ai/kept.py"), "changed\n"); assert.equal(read(ws.work, "_company/HANDOFF.md"), "notes");
  assert.deepEqual(listChanges(r.ws).map((c) => `${c.kind}:${c.path}`).sort(), ["added:ai/gone.py", "added:ai/mine.py", "deleted:ai/drop.py", "modified:ai/both.py", "modified:ai/clash.py"]);
  writeFileSync(join(ws.work, "ai/x.py"), "1"); assert.equal(updateWorkspace({ project: p, repo: p.repo, ref: "origin/develop", root, ws: r.ws }).moved, false); assert.ok(existsSync(join(ws.work, "ai/x.py")));
});
