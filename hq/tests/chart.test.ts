import assert from "node:assert/strict";
import { test } from "node:test";
import { CHART_HELP, chartHtml, chartProblems, parseChart } from "../server/chart.ts";
import { reportHtml } from "../server/pdf.ts";

const bar = { type: "bar", title: "B needs work", unit: "%", categories: ["A", "B"], series: [{ name: "x", values: [80, 40] }] }, line = { type: "line", title: "Up", categories: ["1", "2", "3"], series: [{ name: "x", values: [1, null, 3] }] };
const draw = (o: object) => chartHtml(JSON.stringify(o), "en", true);
test("ตัวอย่างในคำสั่งใช้ได้จริง และกราฟอยู่ในรายงานแทนข้อความดิบ", () => {
  assert.deepEqual(chartProblems(CHART_HELP), { count: 1, problems: [] });
  const h = reportHtml({ title: "T", body: `## H\n\n\`\`\`chart\n${JSON.stringify(bar)}\n\`\`\`\n\n\`\`\`json\n{}\n\`\`\``, sources: [], lang: "en", layout: "pages", at: "2026-12-25T03:00:00Z" }, "x", "P"); assert.match(h, /<figure>[\s\S]*B needs work/); assert.match(h, /<pre>/); assert.doesNotMatch(h, /&#34;categories/);
});
test("ความยาวแท่งเริ่มจากศูนย์และได้สัดส่วนกับค่า", () => {
  const w = [...draw(bar).matchAll(/width:([\d.]+)%/g)].map((m) => Number(m[1])); assert.equal(w[0]! / w[1]!, 2);
  assert.match(draw({ ...bar, target: { label: "Goal", value: 160 } }), /left:82\.00%[\s\S]*width:41\.00%/); assert.match(draw({ ...bar, highlight: ["B"] }), /8fa3b5[\s\S]*d9480f/); assert.doesNotMatch(draw(bar), /d9480f/);
});
test("กราฟเส้นเว้นช่วงที่ไม่มีข้อมูล และตำแหน่งตรงกับแกน", () => {
  const h = draw(line); assert.match(h, /d="M[\d. ]+M[\d. ]+"/); assert.equal(h.match(/<circle/g)!.length, 2);
  for (const v of [[0, 0, 0], [0.88, 0.881, 0.882], [-5, 3, 10], [1e6, 2e6, 9e6], [97, 98, 99]]) { const s = draw({ ...line, series: [{ name: "x", values: v }] }); assert.doesNotMatch(s, /NaN|Infinity/); for (const m of s.matchAll(/cy="([\d.-]+)"/g)) assert.ok(Number(m[1]) >= 24 && Number(m[1]) <= 266, `${v} ${m[1]}`); }
});
test("ข้อมูลผิดรูปแบบแสดงเหตุผล และแทรกโค้ดไม่ได้", () => {
  for (const [o, why] of [[{ ...bar, type: "pie" }, /bar or line/], [{ ...bar, series: [{ name: "x", values: [1] }] }, /one number/], [{ ...bar, series: [{ name: "x", values: [1, "2"] }] }, /one number/], [{ ...bar, series: [{ name: "x", values: [1, -2] }] }, /negative/], [{ ...bar, series: [bar.series[0], bar.series[0], bar.series[0]] }, /1 or 2/], [{ ...bar, target: { label: "x" } }, /target/], [{ ...bar, title: "" }, /title/], [null, /bar or line/]] as [object, RegExp][]) { assert.throws(() => parseChart(JSON.stringify(o)), why); assert.match(draw(o), /could not be drawn/); }
  assert.match(chartHtml("{", "th", true), /ไม่สามารถวาดกราฟ/); assert.deepEqual(chartProblems("```chart\n{\n```").problems.length, 1);
  const x = "<script>\"'"; assert.doesNotMatch(draw({ ...bar, title: x, unit: x, note: x, categories: [x, "B"], highlight: [x], series: [{ name: x, values: [1, 2] }], target: { label: x, value: 3 } }), /<script/);
});
