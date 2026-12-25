import assert from "node:assert/strict";
import { test } from "node:test";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareRelease, publishRelease, releaseHash, scanText } from "../server/release.ts";
import { createWorkspace, listChanges } from "../server/workspace.ts";
import { fakeProject, git, put, tmp } from "./helpers.ts";

const note = { branch: "fix/ai-lint", title: "fix(ai): correct value", body: "## What\n\n- change x\n", commitMessage: "fix(ai): correct value" };
async function setup(edit: Record<string, string> = { "ai/a.py": "x = 2\n" }) {
  const p = fakeProject(), origin = join(tmp(), "origin.git");
  git(p.repo, "clone", "-q", "--bare", p.repo, origin); git(p.repo, "remote", "add", "origin", origin);
  git(p.repo, "config", "user.name", "Owner"); git(p.repo, "config", "user.email", "owner@example.com");
  const guard = join(tmp(), "guard.py"); writeFileSync(guard, "import sys; sys.exit(0)\n");
  const gh = join(tmp(), "gh"); writeFileSync(gh, "#!/bin/sh\necho \"$@\" > \"$0.log\"\necho https://github.com/o/r/pull/7\n"); chmodSync(gh, 0o755);
  const ws = createWorkspace({ project: p, repo: p.repo, ref: "develop", taskId: "t1", brief: "", root: tmp() });
  put(ws.work, edit);
  const prep = (over = {}) => prepareRelease({ project: p, ws, changes: listChanges(ws), note, previous: null, guard, ...over });
  return { p, origin, ws, guard, gh, prep };
}
test("เตรียมส่งมอบเป็น commit เดียวของ CEO โดยไม่แตะ repo เดิม", async () => {
  const s = await setup(); const before = git(s.p.repo, "for-each-ref"); const r = await s.prep();
  assert.equal(r.release.author, "Owner <owner@example.com>"); assert.deepEqual(r.release.scans.filter((x) => !x.ok), []);
  assert.equal(git(r.clone, "diff", "--name-only", `${r.release.base}..${r.release.commit}`), "ai/a.py");
  assert.equal(git(s.p.repo, "for-each-ref"), before); assert.equal(git(r.clone, "log", "-1", "--format=%b", r.release.commit), "");
});
test("push เฉพาะ branch ของงาน และเฉพาะฉบับที่อนุมัติ", async () => {
  const s = await setup(); const { release, clone } = await s.prep();
  await assert.rejects(publishRelease({ project: s.p, clone, release: { ...release, title: "other" }, approvedHash: release.hash, gh: s.gh }), /changed after approval/);
  for (const branch of ["develop", "main", "x", "fix/a;rm"]) { const bad = { ...release, branch }; await assert.rejects(publishRelease({ project: s.p, clone, release: { ...bad, hash: releaseHash(bad) }, approvedHash: releaseHash(bad), gh: s.gh }), /branch/); }
  const url = await publishRelease({ project: s.p, clone, release, approvedHash: release.hash, gh: s.gh });
  assert.equal(url, "https://github.com/o/r/pull/7"); assert.equal(git(s.origin, "rev-parse", "fix/ai-lint"), release.commit);
});
test("ผลตรวจไม่ผ่านต้อง push ไม่ได้", async () => {
  const s = await setup({ "ai/a.py": "x = 1\n# made with Claude, call 0891234567\n" }); const { release, clone } = await s.prep();
  assert.ok(release.scans.some((x) => !x.ok)); await assert.rejects(publishRelease({ project: s.p, clone, release, approvedHash: release.hash, gh: s.gh }), /checks failed/);
});
test("โปรเจกต์ที่ยกเว้น PR guard ยังต้องผ่านการตรวจข้ออื่นครบ", async () => {
  const s = await setup(), r = await s.prep({ project: { ...s.p, teamGuard: false }, guard: "/none.py" });
  assert.deepEqual(r.release.scans.map((x) => x.name), ["Gitleaks", "Company rules", "Committer identity", "Files match the reviewed version"]); assert.ok(r.release.scans.every((x) => x.ok));
});
test("ไม่มี PR guard ให้ถือว่าไม่ผ่าน", async () => { const s = await setup(); const r = await s.prep({ guard: "/none.py" }); assert.ok(r.release.scans.some((x) => !x.ok)); });
test("develop เปลี่ยนแล้วนำงานไปวางบนฉบับล่าสุด และแจ้งเมื่อขัดกัน", async () => {
  const advance = (origin: string, files: Record<string, string>) => { const c = join(tmp(), "c"); git(tmp(), "clone", "-q", "-b", "develop", origin, c); put(c, files); git(c, "add", "-A"); git(c, "commit", "-qm", "next"); git(c, "push", "-q"); return git(c, "rev-parse", "HEAD"); };
  const s = await setup(); const head = advance(s.origin, { "web/b.js": "9\n" }); const r = await s.prep();
  assert.equal(r.release.base, head); assert.equal(r.moved, true); assert.equal(git(r.clone, "show", `${r.release.commit}:web/b.js`), "9");
  const t = await setup(); advance(t.origin, { "ai/a.py": "x = 7\n" }); await assert.rejects(t.prep(), /conflicts with/);
});
test("แก้งานหลังเปิด PR ต้องต่อจาก commit เดิมโดยไม่ force", async () => {
  const s = await setup(); const a = await s.prep(); await publishRelease({ project: s.p, clone: a.clone, release: a.release, approvedHash: a.release.hash, gh: s.gh });
  put(s.ws.work, { "ai/a.py": "x = 3\n" }); const b = await s.prep({ previous: a.release });
  assert.equal(git(b.clone, "rev-parse", `${b.release.commit}^`), a.release.commit);
  await publishRelease({ project: s.p, clone: b.clone, release: b.release, approvedHash: b.release.hash, gh: s.gh, prUrl: "https://github.com/o/r/pull/7" });
  assert.equal(git(s.origin, "show", "fix/ai-lint:ai/a.py"), "x = 3");
});
test("ค้นหาร่องรอยเครื่องมือและข้อมูลส่วนบุคคล", () => { assert.equal(scanText("Co-Authored-By: x").length, 1); assert.equal(scanText("mail a@b.com").length, 1); assert.deepEqual(scanText("normal text 1.2.3"), []); });
