import assert from "node:assert/strict";
import { test } from "node:test";
import { blocks, inline, lineOf, plain } from "../lib/markdown.ts";

const first = (s: string) => blocks(s)[0]!;
test("แยกหัวข้อย่อยที่มีตัวหนาและโค้ด โดยไม่เหลือเครื่องหมาย", () => {
  const b = blocks("- **Schedule:** M4 is 5 January (`docs/A.md:144`),\n  while B is TBD.\n- **Checks:** skipped."); assert.equal(b.length, 1);
  const l = b[0]!; assert.ok(l.t === "list" && l.start === null && l.items.length === 2); assert.equal(plain("- **Schedule:** M4 (`docs/A.md:144`)\n- **Checks:** skipped."), "Schedule: M4 (docs/A.md:144) · Checks: skipped.");
});
test("รายการลำดับเลข รายการซ้อน และบรรทัดว่างระหว่างข้อ", () => {
  const l = first("2. Finish\n   - one\n   - two\n\n3. Reduce"); assert.ok(l.t === "list" && l.start === 2 && l.items.length === 2); assert.equal(l.items[0]![1]!.t, "list");
  assert.deepEqual(blocks("Plan:\n1. a\n2. b\n\nEnd").map((x) => x.t), ["p", "list", "p"]); assert.deepEqual(blocks("- a\n1. b").map((x) => x.t), ["list", "list"]);
});
test("ชื่อไฟล์และรูปแบบไฟล์ต้องไม่ถูกตีความเป็นตัวหนาหรือตัวเอียง", () => {
  for (const s of ["ai/__init__.py and my_file_name.py", "**/*.md and **/x", "2 * 3 * 4", "a*b*c", "unclosed **bold", "one ` tick"]) assert.deepEqual(inline(s), [{ t: "text", v: s }], s);
  assert.deepEqual(inline("`**/*.md`"), [{ t: "code", v: "**/*.md" }]); assert.equal(plain("*TBD* dates"), "TBD dates");
});
test("ลิงก์รับเฉพาะ http และ https และ HTML เป็นเพียงข้อความ", () => {
  assert.deepEqual(inline("[x](javascript:alert(1))"), [{ t: "text", v: "[x](javascript:alert(1))" }]); assert.deepEqual(inline("<img src=x onerror=1>"), [{ t: "text", v: "<img src=x onerror=1>" }]);
  const l = inline("See https://e.org/a_b."); assert.deepEqual(l[1], { t: "link", href: "https://e.org/a_b", c: [{ t: "text", v: "https://e.org/a_b" }] });
});
test("ตาราง หัวข้อ โค้ด และข้อความหลายบรรทัด", () => {
  assert.deepEqual(blocks("## H\ntext\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```py\n- x\n```\n---\n> q").map((x) => x.t), ["h", "p", "table", "code", "hr", "quote"]);
  const p = first("a\nb"); assert.ok(p.t === "p" && p.lines.length === 2); assert.deepEqual(blocks(""), []); assert.equal(first("```\nopen").t, "code");
});
test("ข้อความยาวและผิดรูปแบบแยกได้ในเวลาสั้น", () => { const t = process.cpuUsage(), used = () => process.cpuUsage(t).user / 1000; for (const s of ["*".repeat(20000), "`".repeat(20000), "- ".repeat(5000), "**a ".repeat(5000), "[".repeat(20000), "\n - x".repeat(3000), "|".repeat(9000)]) blocks(s); assert.ok(used() < 1500, `${used()} ms`); });
test("บันทึกคำสั่งแสดงตามจริง ส่วนข้อความแสดงโดยไม่มีเครื่องหมาย", () => { assert.equal(lineOf({ kind: "action", text: "Searching files for **/*.md `x`" }), "Searching files for **/*.md `x`"); assert.equal(lineOf({ kind: "message", text: "**Done:** `x`" }), "Done: x"); });
