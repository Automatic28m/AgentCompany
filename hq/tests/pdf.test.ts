import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { findBrowser, renderPdf, reportHtml } from "../server/pdf.ts";
import { tmp } from "./helpers.ts";

const r = { title: "A & <script>x</script>", body: "## H\n\n<img src=x onerror=1> **b** [l](javascript:1)\n\n| a |\n|---|\n| <b> |", sources: ["<i>"], lang: "en" as const, layout: "pages" as const, at: "2026-12-25T03:00:00Z" };
test("ข้อความในรายงานแทรกโค้ดหรือโหลดของจากภายนอกไม่ได้ และใช้รูปแบบเอกสารที่กำหนด", () => {
  const h = reportHtml(r, "Oliver <b>", "P"); assert.doesNotMatch(h, /<script|<img|<i>&|href="javascript/); assert.match(h, /default-src 'none'/); assert.match(h, /TH Sarabun New/); assert.match(h, /font-size:16pt/); assert.match(h, /A4 landscape/); assert.match(h, /25 December 2026/);
  assert.match(reportHtml({ ...r, lang: "th", layout: "document" }, "x", "P"), /size:A4;[\s\S]*แหล่งอ้างอิง/);
});
test("สร้างไฟล์ PDF จริงได้และไม่เหลือไฟล์ชั่วคราว", { skip: !findBrowser() && "ไม่มีเบราว์เซอร์" }, async () => {
  const dir = tmp(), f = join(dir, "reports", "a.pdf"); await renderPdf(reportHtml(r, "x", "P"), f); assert.equal(readFileSync(f).subarray(0, 5).toString(), "%PDF-"); assert.deepEqual(readdirSync(join(dir, "reports")), ["a.pdf"]); assert.ok(existsSync(f));
});
