import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadProject } from "../server/project.ts";
import { downloadTab, readSheets, syncSheets } from "../server/sheets.ts";
import { fakeProject, tmp } from "./helpers.ts";
import { assign, office } from "./office.ts";

const ID = "abcdefghij0123456789KLMN", SHEET = { name: "Log", id: ID, tabs: [{ name: "Runs", gid: "1" }, { name: "Data", gid: "2" }] };
const withSheet = () => ({ ...fakeProject(), googleSheets: [SHEET] });
const answer = (body: string, o: { status?: number; type?: string } = {}) => (async () => new Response(body, { status: o.status ?? 200, headers: { "content-type": o.type ?? "text/csv; charset=utf-8" } })) as unknown as typeof fetch;

test("เก็บเฉพาะแท็บที่ CEO เลือก ปิดบังข้อมูลส่วนตัว และตัดแถวว่าง", async () => {
  const p = withSheet(), root = tmp(), asked: string[] = [];
  const problems = await syncSheets(p, root, async (id, gid) => { asked.push(`${id}/${gid}`); return `Run,By\r\nR${gid},a@b.com aa:bb:cc:dd:ee:ff\r\n,\r\n,\r\n`; });
  assert.deepEqual(problems, []); assert.deepEqual(asked, [`${ID}/1`, `${ID}/2`]);
  const files = readSheets(p, root); assert.deepEqual(Object.keys(files).sort(), ["sheets/Log/Data.csv", "sheets/Log/Runs.csv", "sheets/README.md"]);
  assert.equal(files["sheets/Log/Runs.csv"], "Run,By\nR1,[redacted] [redacted]\n"); assert.match(files["sheets/README.md"]!, /Log\/Runs\.csv \| 2 \| 20\d\d-/);
});
test("ดึงไม่ได้ใช้สำเนาเดิมพร้อมบอกวันที่ หากไม่เคยมีสำเนาต้องบอกว่าไม่มี", async () => {
  const p = withSheet(), root = tmp(); await syncSheets(p, root, async (_, gid) => { if (gid === "2") throw new Error("off"); return "old\n"; });
  const problems = await syncSheets(p, root, async () => { throw new Error("no access"); }); assert.equal(problems.length, 2); assert.match(problems[1]!, /Log \/ Runs: no access/);
  const files = readSheets(p, root); assert.equal(files["sheets/Log/Runs.csv"], "old\n"); assert.match(files["sheets/README.md"]!, /Runs\.csv \| 1 \| 20[^|]*\| Older copy/); assert.match(files["sheets/README.md"]!, /Data\.csv \| - \| - \| Not available/);
});
test("แท็บที่ CEO ถอนออกหายจากสำเนา", async () => {
  const p = withSheet(), root = tmp(); await syncSheets(p, root, async () => "x\n"); assert.ok(existsSync(join(root, "demo.json")));
  assert.deepEqual(Object.keys(readSheets({ ...p, googleSheets: [{ ...SHEET, tabs: [SHEET.tabs[0]!] }] }, root)).sort(), ["sheets/Log/Runs.csv", "sheets/README.md"]); assert.deepEqual(readSheets({ ...p, googleSheets: [] }, root), {});
});
test("หน้าลงชื่อเข้าใช้ ข้อผิดพลาด และแท็บใหญ่เกินไม่ถูกเก็บเป็นข้อมูล", async () => {
  assert.equal(await downloadTab(ID, "1", undefined, answer("a,b\n")), "a,b\n");
  await assert.rejects(downloadTab(ID, "1", undefined, answer("<html>", { type: "text/html" })), /Anyone with the link/); await assert.rejects(downloadTab(ID, "1", undefined, answer("", { status: 404 })), /404/);
  await assert.rejects(downloadTab(ID, "1", undefined, answer("x".repeat(2_100_000))), /too large/);
  let n = 0; assert.equal(await downloadTab(ID, "1", undefined, (async () => (n++ ? new Response("ok\n", { headers: { "content-type": "text/csv" } }) : new Response("", { status: 503 }))) as unknown as typeof fetch), "ok\n");
});
test("พนักงานได้สำเนา วิศวกรกับ QA เห็นชุดเดียวกัน และดึงใหม่ทุกรอบที่เริ่มงาน", async () => {
  let n = 0; const seen: Record<string, string> = {}, look = (s: { cwd: string; job: { kind: string } }) => { seen[s.job.kind] = readFileSync(join(s.cwd, "_company/sheets/Log/Runs.csv"), "utf8"); };
  const o = office({ plan: (s) => { look(s); return { summary: "p", assignee: "ai_engineer", criteria: ["x"], research_question: "", risks: "", subtasks: [] }; }, qa: (s) => { look(s); return { verdict: "pass", summary: "", criteria: [{ index: 1, passed: true, evidence: "e" }], findings: [] }; } }, { fetchSheet: async () => `v${++n}\n` });
  o.project.googleSheets = [{ ...SHEET, tabs: [SHEET.tabs[0]!] }]; assign(o); await o.idle(); o.c.approvePlan(o.task().id, {}); await o.idle();
  assert.deepEqual(seen, { plan: "v1\n", qa: "v2\n" }); assert.deepEqual(o.task().changes.map((c) => c.path), ["ai/a.py"]);
  for (const s of o.specs) assert.match(s.prompt, /# Google Sheets/, s.job.kind);
});
test("ไฟล์โปรเจกต์: ชื่อและรหัสต้องอยู่ในรูปแบบที่ปลอดภัย", () => {
  const f = join(tmp(), "project.yaml"), base = readFileSync(new URL("../../projects/project.example.yaml", import.meta.url), "utf8"), load = (s: string) => { writeFileSync(f, `${base}\ngoogle_sheets:\n  - ${s}\n`); return loadProject(f); };
  assert.deepEqual(load(`{ name: Log, id: ${ID}, tabs: { Runs: 1, Data: 2 } }`).googleSheets, [SHEET]);
  for (const s of [`{ name: "../x", id: ${ID}, tabs: { A: 1 } }`, `{ name: L, id: "a/b", tabs: { A: 1 } }`, `{ name: L, id: ${ID}, tabs: { "a/b": 1 } }`, `{ name: L, id: ${ID}, tabs: { A: x } }`, `{ name: L, id: ${ID} }`]) assert.throws(() => load(s), /Invalid Google Sheet/, s);
});
