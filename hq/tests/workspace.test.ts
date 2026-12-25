import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWorkspace, diffText, findViolations, listChanges, openWorkspace, removeWorkspace, writeCompany } from "../server/workspace.ts";
import { fakeProject, git, put, tmp, tree } from "./helpers.ts";

const make = (o: object = {}) => { const p = fakeProject(); const root = tmp(); return { p, root, ws: createWorkspace({ project: p, repo: p.repo, ref: "develop", taskId: "t1", brief: "Work", root, ...o }) }; };

test("สำเนามีเฉพาะไฟล์ที่อนุญาตและปิดบังแล้ว", () => {
  const { ws } = make();
  assert.deepEqual(tree(ws.work), [".env.example", "_company/HANDOFF.md", "_company/TASK.md", "_company/context/rules.md", "ai/README.md", "ai/a.py", "docs/c.md", "web/b.js"].sort());
  assert.match(readFileSync(join(ws.work, "ai/README.md"), "utf8"), /redacted/);
  assert.match(readFileSync(join(ws.work, "_company/context/rules.md"), "utf8"), /redacted/);
});
test("ตรวจขอบเขต ไฟล์ปิดบัง และ symbolic link", () => {
  const { ws } = make();
  put(ws.work, { "ai/a.py": "x = 2\n", "web/b.js": "2\n", "ai/README.md": "changed\n", "ai/new.py": "n\n", "ai/__pycache__/a.pyc": "z", "_company/HANDOFF.md": "h" });
  symlinkSync("/etc/hosts", join(ws.work, "ai/link.py"));
  const c = listChanges(ws);
  assert.deepEqual(c.map((x) => `${x.kind}:${x.path}`).sort(), ["added:ai/link.py", "added:ai/new.py", "modified:ai/README.md", "modified:ai/a.py", "modified:web/b.js"]);
  assert.deepEqual(findViolations(ws, c, ["ai/"]).sort(), ["ai/README.md", "ai/link.py", "web/b.js"]);
  assert.match(diffText(ws, "ai/a.py"), /-x = 1\n\+x = 2/);
});
test("ไม่แตะ repo เดิม", () => {
  const p = fakeProject(); const f = () => [git(p.repo, "rev-parse", "HEAD"), git(p.repo, "for-each-ref"), statSync(join(p.repo, ".git/index")).mtimeMs, tree(p.repo).join()];
  const before = f(); createWorkspace({ project: p, repo: p.repo, ref: "develop", taskId: "t1", brief: "", root: tmp() }); assert.deepEqual(f(), before);
});
test("จำกัด 3 ชุด พื้นที่ว่าง และไดรฟ์", () => {
  const p = fakeProject(), root = tmp(), mk = (taskId: string, o = {}) => createWorkspace({ project: p, repo: p.repo, ref: "develop", taskId, brief: "", root, ...o });
  mk("t1"); mk("t2"); assert.throws(() => mk("t3", { freeBytes: 1e9 }), /Not enough free space/); mk("t3");
  assert.throws(() => mk("t4"), /already 3 working copies/);
  assert.throws(() => mk("t5", { root: "/Volumes/NoSuchDrive/x" }), /Drive not found:/);
  assert.equal(existsSync(join(root, "t4")), false);
});
test("ลบเฉพาะสำเนาของบริษัท", () => {
  const { ws, root } = make(); removeWorkspace(root, "t1"); assert.equal(existsSync(ws.work), false);
  mkdirSync(join(root, "mine")); writeFileSync(join(root, "mine/x"), "x");
  assert.throws(() => removeWorkspace(root, "mine"), /isn't a company working copy/); assert.throws(() => removeWorkspace(root, "../x"), /isn't a company working copy/);
});
test("ย้ายโฟลเดอร์บริษัทแล้วเปิดสำเนาเดิมต่อได้จากตำแหน่งใหม่", () => {
  const { root } = make(), moved = join(tmp(), "moved"); renameSync(root, moved);
  const ws = openWorkspace(moved, "t1")!, dir = join(moved, "t1");
  assert.deepEqual([ws.dir, ws.base, ws.work], [dir, join(dir, "base"), join(dir, "work")]);
  writeCompany(ws.work, { "TASK.md": "x" }); assert.equal(readFileSync(join(dir, "work/_company/TASK.md"), "utf8"), "x"); assert.equal(existsSync(root), false);
});
