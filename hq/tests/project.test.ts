import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addProject } from "../server/add-project.ts";
import { isDenied, loadProject } from "../server/project.ts";
import { redact } from "../server/redact.ts";
import { fakeProject, tmp } from "./helpers.ts";

const p = fakeProject();

test("กันไฟล์ต้องห้ามทุกระดับ", () => {
  for (const f of [".env", "ai/.env", "ai/.ENV", "ai/.env.local", "extra/private/a.csv", "บทที่ 1 พร้อมลายเซ็น.pdf",
    "docs/บทที่ 1 พร้อมลายเซ็น.pdf".normalize("NFD"), "ai/.env/inner.txt"]) assert.equal(isDenied(p, f), true, f);
});
test("เปิดเฉพาะข้อยกเว้น", () => {
  for (const f of ["ai/.env.example", ".env.example", "ai/service/main.py", ".github/pull_request_template.md"]) assert.equal(isDenied(p, f), false, f);
});
test("แฟ้มไม่ครบต้องบอกชื่อช่อง", () => {
  const f = join(tmp(), "project.yaml"); writeFileSync(f, "id: x\nname: y\nlocation: { root: /a }\n");
  assert.throws(() => loadProject(f), /location\.repo/);
});
test("ปิดบังข้อมูลส่วนบุคคลและที่อยู่เครือข่าย", () => {
  assert.equal(redact("110000000000-0 a@b.com 081-234-5678 100.94.1.2 aiot.x.ts.net"), "[redacted] [redacted] [redacted] [redacted] [redacted]");
  assert.equal(redact("accuracy 0.0812345678 on 127.0.0.1 v2.11.0"), "accuracy 0.0812345678 on 127.0.0.1 v2.11.0");
});
test("ปิด PR guard ได้เฉพาะเมื่อระบุไว้ชัดเจน", () => {
  const example = readFileSync(new URL("../../projects/project.example.yaml", import.meta.url), "utf8"), f = join(tmp(), "project.yaml");
  writeFileSync(f, example); assert.equal(loadProject(f).teamGuard, false); writeFileSync(f, example.replace(/^team_pr_guard.*$/m, "")); assert.equal(loadProject(f).teamGuard, true);
});
test("โปรเจกต์ที่ลงทะเบียนในเครื่องนี้อ่านได้ และไม่เปิดเอกสารส่วนตัว", () => {
  const at = new URL("../../projects/", import.meta.url).pathname;
  for (const d of readdirSync(at)) { const f = join(at, d, "project.yaml"); if (!existsSync(f)) continue; const x = loadProject(f); assert.equal(x.id, d); assert.ok(isDenied(x, ".env"), d); for (const s of x.sharedFolders!) assert.ok(isDenied(x, `${s.path}/private/a.csv`), s.path); }
});
test("ลงทะเบียน repo ใหม่ด้วยคำสั่งเดียวโดยไม่แก้ repo", () => {
  const { repo } = fakeProject({ "README.md": "x", "package.json": '{"scripts":{"test":"vitest","lint":"echo \\"Error: no test specified\\""}}', "package-lock.json": "{}" }), projects = tmp(), before = execFileSync("git", ["-C", repo, "status", "--porcelain"], { encoding: "utf8" });
  const { project } = addProject(repo, projects, "new-app"); assert.equal(project.baseBranch, "develop"); assert.deepEqual(project.areas.ownedByCeo, ["ai/", "docs/", "web/"]); assert.deepEqual(project.readFirst, ["README.md"]);
  assert.deepEqual(project.checks.map((c) => [c.setup, c.run]), [["npm ci", "npm run test"]]); assert.ok(isDenied(project, "ai/.env")); assert.equal(execFileSync("git", ["-C", repo, "status", "--porcelain"], { encoding: "utf8" }), before);
  assert.throws(() => addProject(repo, projects, "new-app"), /Already registered/); assert.throws(() => addProject(tmp(), projects), /Not a Git repository/); assert.throws(() => addProject(repo, projects, "../x"), /Give an id/);
});
