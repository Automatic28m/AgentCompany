import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { compare, parseCheck, relevantChecks, sandboxed } from "../server/checks.ts";
import { tmp } from "./helpers.ts";

test("อ่านผลของตัวตรวจ", () => {
  assert.deepEqual(parseCheck("58 passed, 4 skipped in 2.1s", 0), { problems: 0, passed: 58 });
  assert.deepEqual(parseCheck("2 failed, 56 passed, 1 error in 3s", 1), { problems: 3, passed: 56 });
  assert.deepEqual(parseCheck("Found 23 errors.\n[*] 5 fixable", 1), { problems: 23, passed: 0 });
  assert.deepEqual(parseCheck("All checks passed!", 0), { problems: 0, passed: 0 });
  assert.deepEqual(parseCheck("Ran 25 tests in 1s\n\nFAILED (failures=2)", 1), { problems: 2, passed: 23 });
  assert.equal(parseCheck("Traceback: boom", 1).problems, Infinity);
});
test("ปัญหาเดิมไม่นับ แต่ปัญหาใหม่ การทดสอบที่หายไป และการล่มต้องไม่ผ่าน", () => {
  const r = (problems: number, passed = 0) => ({ problems, passed });
  assert.equal(compare(r(23), r(23)), true); assert.equal(compare(r(23), r(20)), true); assert.equal(compare(r(23), r(24)), false);
  assert.equal(compare(r(0, 58), r(0, 57)), false); assert.equal(compare(r(23), r(Infinity)), false); assert.equal(compare(r(Infinity), r(Infinity)), false);
});
test("เลือกเฉพาะตัวตรวจที่เกี่ยวข้อง", () => {
  const c = [{ name: "a", path: "ai", run: "" }, { name: "w", path: "web", run: "" }, { name: "root", path: ".", run: "" }];
  assert.deepEqual(relevantChecks(c, ["ai/x.py"]).map((x) => x.name), ["a", "root"]); assert.deepEqual(relevantChecks(c, ["aix/x.py"]).map((x) => x.name), ["root"]);
});
test("ชุดทดสอบอ่านบ้าน เขียนนอกพื้นที่ และใช้เครือข่ายไม่ได้", async () => {
  const dir = tmp(), out = tmp(), ws = realpathSync(dir); mkdirSync(join(ws, "in"));
  const r = await sandboxed({ command: `echo ok > in/f; ls ${homedir()}/Documents; echo x > ${out}/leak; /usr/bin/nc -z -G 2 1.1.1.1 443 && echo NETOPEN; echo end`, cwd: ws, writable: ws, readable: [], path: "/usr/bin:/bin", timeoutMs: 20000 });
  assert.ok(existsSync(join(ws, "in/f"))); assert.equal(existsSync(join(out, "leak")), false); assert.match(r.output, /Operation not permitted/); assert.doesNotMatch(r.output, /NETOPEN/); assert.match(r.output, /end/);
});
test("ชุดทดสอบที่ค้างต้องถูกหยุด", async () => { const d = tmp(); const t = Date.now(); const r = await sandboxed({ command: "sleep 30", cwd: d, writable: d, readable: [], path: "/bin", timeoutMs: 300 }); assert.notEqual(r.code, 0); assert.ok(Date.now() - t < 5000); });
