import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadProject } from "../server/project.ts";
import { placeShared, syncShared } from "../server/shared.ts";
import type { Project } from "../server/types.ts";
import { fakeProject, put, tmp } from "./helpers.ts";

const meta = (o: object) => JSON.stringify({ person: "p01", activity: "jump", device: { rx_mac: "aa:bb:cc:dd:ee:ff", tx_ssid: "HomeWifi" }, discarded: { by: "Somebody" }, ...o });
function setup(over: Partial<Project> = {}) {
  const p = fakeProject();
  put(p.root, { "extra/report/a.py": "x = 1  # a@b.com\n", "extra/report/r.html": `<p>Recall 83%</p><img src="data:image/png;base64,${"A".repeat(3e6)}">`, "extra/report/.env": "K=1", "extra/report/private/v.csv": "name", "extra/report/บทที่ 1 พร้อมลายเซ็น.txt": "s", "extra/report/b.pdf": "pdf",
    "extra/data/labels.csv": "file,label\n", "extra/data/p01/r1.json": meta({}), "extra/data/p01/r1.csv": "1,2\n", "extra/data/p01/r1.bin": "b", "extra/data/p02/r2.json": meta({ person: "p02", activity: "sit" }),
    "extra/private/forms.csv": "Real Name", "extra/other/secret.md": "closed" });
  symlinkSync(join(p.root, "extra/private"), join(p.root, "extra/report/link"));
  const project: Project = { ...p, deniedPaths: [...p.deniedPaths, "**/private/**"], sharedFolders: [{ path: "extra/report", kind: "documents" }, { path: "extra/data", kind: "dataset", summarise: ["activity", "person"] }], ...over };
  return { p: project, root: tmp() };
}
test("เปิดเฉพาะโฟลเดอร์ที่ระบุ และกฎปิดไฟล์ข้างในยังมีผล", () => {
  const { p, root } = setup(), s = syncShared(p, root)!, has = (f: string) => existsSync(join(s.light, "extra", f)) || existsSync(join(s.raw!, "extra", f));
  for (const f of ["report/a.py", "report/r.html", "data/labels.csv", "data/p01/r1.json", "data/p01/r1.csv", "data/p01/r1.bin"]) assert.equal(has(f), true, f);
  for (const f of ["report/.env", "report/private", "report/link", "report/บทที่ 1 พร้อมลายเซ็น.txt", "report/b.pdf", "private", "other"]) assert.equal(has(f), false, f);
  assert.equal(existsSync(join(s.light, "extra/data/p01/r1.csv")), false, "ไฟล์บันทึกดิบต้องไม่อยู่ในพื้นที่ทำงาน");
});
test("ปิดบังข้อมูลส่วนตัว ที่อยู่อุปกรณ์ และตัดรูปออกจากข้อความ", () => {
  const { p, root } = setup(), s = syncShared(p, root)!, read = (f: string) => readFileSync(join(s.light, "extra", f), "utf8");
  assert.doesNotMatch(read("report/a.py"), /a@b\.com/); assert.match(read("report/r.html"), /Recall 83%/); assert.ok(read("report/r.html").length < 200);
  assert.doesNotMatch(read("data/p01/r1.json"), /aa:bb|HomeWifi|Somebody/); assert.equal(JSON.parse(read("data/p01/r1.json")).person, "p01");
});
test("สรุปจำนวนจาก metadata และสร้างใหม่เมื่อต้นทางเปลี่ยนเท่านั้น", () => {
  const { p, root } = setup(), s = syncShared(p, root)!, view = () => readFileSync(join(s.light, "OVERVIEW.md"), "utf8");
  assert.match(view(), /\| activity \| p01 \| p02 \|/); assert.match(view(), /\| jump \| 1 \| 0 \|/);
  const made = lstatSync(join(s.light, "OVERVIEW.md")).ino; assert.equal(syncShared(p, root)!.signature, s.signature); assert.equal(lstatSync(join(s.light, "OVERVIEW.md")).ino, made);
  writeFileSync(join(p.root, "extra/data/p02/r3.json"), meta({ person: "p02" })); assert.notEqual(syncShared(p, root)!.signature, s.signature); assert.match(view(), /\| jump \| 1 \| 1 \|/);
  assert.equal(syncShared({ ...p, sharedFolders: [] }, root), null); assert.equal(existsSync(s.light), false);
});
test("ต้นฉบับไม่เปลี่ยนเมื่อสำเนาถูกแก้ และวางใหม่ทับของเดิม", () => {
  const { p, root } = setup(), s = syncShared(p, root)!, work = join(tmp(), "work"), f = join(work, "_company/shared/extra/report/a.py"); mkdirSync(work);
  placeShared(work, s, false); put(work, { "_company/shared/extra.md": "x" }); placeShared(work, s, false); assert.equal(existsSync(join(work, "_company/shared/extra.md")), false); assert.ok(existsSync(f));
  assert.match(readFileSync(join(p.root, "extra/report/a.py"), "utf8"), /a@b\.com/); assert.equal(lstatSync(join(s.raw!, "extra/data/p01/r1.csv")).mode & 0o222, 0);
  placeShared(work, null, true); assert.equal(existsSync(f), false);
});
test("โฟลเดอร์ที่เปิดต้องอยู่ในโปรเจกต์", () => {
  const f = join(tmp(), "project.yaml"), base = readFileSync(new URL("../../projects/project.example.yaml", import.meta.url), "utf8");
  for (const path of ["../x", "/etc", "a/../../b", ""]) { writeFileSync(f, `${base}\nshared_folders:\n  - { path: "${path}", kind: documents }\n`); assert.throws(() => loadProject(f), /Invalid shared folder/, path); }
  const { p, root } = setup({ sharedFolders: [{ path: "extra/report/link", kind: "documents" }] }); assert.throws(() => syncShared(p, root), /real folder inside/);
});
