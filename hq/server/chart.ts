import { type Block, blocks } from "../lib/markdown.ts";

/** กราฟในรายงาน พนักงานส่งเฉพาะข้อมูล ระบบเป็นผู้วาด สีและแกนจึงถูกต้องเหมือนกันทุกฉบับ */
export type Chart = { type: "bar" | "line"; title: string; unit: string; categories: string[]; series: { name: string; values: (number | null)[] }[]; target: { label: string; value: number } | null; highlight: string[]; note: string };
export const CHART_HELP = `- Add a chart when it shows a finding faster than text: a comparison of 3 or more values, a before and after across several items, or a change over time. Most reports with such numbers need one or two. Don't chart fewer than 3 numbers, don't repeat a chart's numbers in a table, and use no chart when the evidence isn't numeric.
- Write a chart as a fenced block with the language chart, containing only JSON:
\`\`\`chart
{"type":"bar","title":"A full sentence with the finding","unit":"%","categories":["A","B","C"],"series":[{"name":"Before","values":[71,64,80]},{"name":"Now","values":[79,70,83]}],"target":{"label":"Target","value":85},"note":"What the numbers cover, with the source [1]"}
\`\`\`
  - bar compares items (2 to 8 categories, values of zero or more). line shows change over time (3 to 24 points in time order). Use 1 or 2 series with the same unit, older or reference series first, and null for a missing value. A series needs one value for each category.
  - target and note are optional. With one series in a bar chart, "highlight":["B"] marks the categories that need attention and turns the others grey.
  - Use only numbers found in the cited source or calculated from them, and say in note when you calculated them. Never estimate a value to fill a chart.
  - A section with a chart has at most 50 other words and no table.`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function parseChart(source: string): Chart {
  let o: any; try { o = JSON.parse(source); } catch { throw new Error("the data isn't valid JSON"); }
  const text = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : ""), number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  if (!["bar", "line"].includes(o?.type)) throw new Error("the type must be bar or line");
  const categories: string[] = Array.isArray(o.categories) ? o.categories.map((c: unknown) => text(c, 80)) : [], [min, max] = o.type === "bar" ? [2, 8] : [3, 24];
  if (categories.length < min! || categories.length > max! || categories.some((c) => !c)) throw new Error(`a ${o.type} chart needs ${min} to ${max} named categories`);
  if (!Array.isArray(o.series) || o.series.length < 1 || o.series.length > 2) throw new Error("a chart needs 1 or 2 series");
  const series = o.series.map((s: any) => {
    if (!Array.isArray(s?.values) || s.values.length !== categories.length || !s.values.every((v: unknown) => v === null || number(v))) throw new Error("each series needs one number or null for each category");
    if (o.type === "bar" && s.values.some((v: number | null) => v !== null && v < 0)) throw new Error("a bar chart can't show negative values");
    return { name: text(s.name, 60), values: s.values };
  });
  if (series.length === 2 && series.some((s: { name: string }) => !s.name)) throw new Error("two series need names");
  if (series.flatMap((s: { values: (number | null)[] }) => s.values).filter((v: number | null) => v !== null).length < 2) throw new Error("the chart has fewer than 2 values");
  const target = o.target == null ? null : { label: text(o.target.label, 60), value: o.target.value };
  if (target && (!number(target.value) || (o.type === "bar" && target.value < 0))) throw new Error("the target needs a number");
  const title = text(o.title, 200); if (!title) throw new Error("the chart needs a title");
  return { type: o.type, title, unit: text(o.unit, 24), categories, series, target, highlight: Array.isArray(o.highlight) ? o.highlight.map((h: unknown) => text(h, 80)) : [], note: text(o.note, 300) };
}

// ชุดก่อนหน้าใช้สีอ่อน ชุดปัจจุบันใช้สีเข้ม ส้มสงวนไว้สำหรับจุดที่ต้องสนใจ ทุกคู่ผ่านการตรวจสำหรับผู้มีภาวะตาบอดสี
const DARK = "#1f5f99", LIGHT = "#5b9bd5", ALERT = "#d9480f", QUIET = "#8fa3b5", INK = "#1f2933", MUTED = "#52667a", GRID = "#d9e2ec";
const show = (v: number, unit: string) => `${v.toLocaleString("en-GB", { maximumFractionDigits: 3 })}${unit ? (unit === "%" ? "%" : ` ${unit}`) : ""}`;
const colours = (c: Chart) => (c.series.length === 2 ? [LIGHT, DARK] : [DARK]);

function bars(c: Chart): string {
  const top = Math.max(...c.series.flatMap((s) => s.values.map((v) => v ?? 0)), c.target?.value ?? 0) || 1, at = (v: number) => `${((v / top) * 82).toFixed(2)}%`, marked = c.series.length === 1 && c.highlight.some((h) => c.categories.includes(h)), colour = colours(c);
  const goal = c.target ? `<i class="goal" style="left:${at(c.target.value)}"></i>` : "";
  const rows = c.categories.map((name, i) => {
    const hot = marked && c.highlight.includes(name);
    return `<div class="row"><span class="name${hot ? " hot" : ""}">${esc(name)}</span><span class="track">${goal}${c.series.map((s, k) => { const v = s.values[i]; return `<span class="bar">${v == null ? `<em>–</em>` : `<i style="width:${at(v)};background:${marked ? (hot ? ALERT : QUIET) : colour[k]}"></i><b${hot ? ' class="hot"' : ""}>${esc(show(v, c.unit))}</b>`}</span>`; }).join("")}</span></div>`;
  });
  return `<div class="bars">${rows.join("")}${c.target ? `<div class="row"><span class="name"></span><span class="track aim"><span style="left:${at(c.target.value)}">${esc(`${c.target.label} ${show(c.target.value, c.unit)}`.trim())}</span></span></div>` : ""}</div>`;
}
/** ช่วงแกนเป็นเลขกลม ประมาณ 4 ช่วง */
function ticks(low: number, high: number): number[] {
  const span = high - low || Math.abs(high) || 1, raw = span / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999)!, out: number[] = [];
  for (let k = Math.floor(low / step + 1e-9); ; k++) { out.push(Number((k * step).toPrecision(12))); if (k * step >= high - step * 1e-9 && out.length > 1) return out; }
}
function lines(c: Chart, W: number): string {
  const all = [...c.series.flatMap((s) => s.values).filter((v) => v !== null), ...(c.target ? [c.target.value] : [])], low = Math.min(...all), high = Math.max(...all);
  const t = ticks(low >= 0 && low < high * 0.5 ? 0 : low, high), H = 300, L = 78, R = 96, T = 24, B = 34, n = c.categories.length, first = t[0]!, last = t.at(-1)!;
  const x = (i: number) => L + (i / (n - 1)) * (W - L - R), y = (v: number) => T + (1 - (v - first) / (last - first)) * (H - T - B), f = (v: number) => v.toFixed(1), colour = colours(c);
  const label = (px: number, py: number, s: string, anchor = "start", fill = MUTED, weight = 400) => `<text x="${f(px)}" y="${f(py)}" text-anchor="${anchor}" fill="${fill}" font-weight="${weight}">${esc(s)}</text>`;
  const wide = Math.max(...c.categories.map((s) => s.replace(/\p{M}/gu, "").length)) * 8 + 14, every = Math.max(1, Math.ceil((n * wide) / (W - L - R)));
  const grid = t.map((v) => `<line x1="${L}" x2="${W - R}" y1="${f(y(v))}" y2="${f(y(v))}" stroke="${GRID}"/>${label(L - 8, y(v) + 5, show(v, c.unit === "%" ? "%" : ""), "end")}`).join("");
  const names = c.categories.map((s, i) => ((n - 1 - i) % every ? "" : label(x(i), H - 10, s, "middle"))).join("");
  const goal = c.target ? `<line x1="${L}" x2="${W - R}" y1="${f(y(c.target.value))}" y2="${f(y(c.target.value))}" stroke="${MUTED}" stroke-width="1.5" stroke-dasharray="6 4"/>${label(L + 6, y(c.target.value) - 6, `${c.target.label} ${show(c.target.value, c.unit)}`.trim())}` : "";
  const ends: { y: number; s: string }[] = [];
  const paths = c.series.map((s, k) => {
    const pts = s.values.map((v, i) => (v === null ? null : { x: x(i), y: y(v), v })), end = pts.findLast((q) => q)!; let d = "", pen = false;
    for (const q of pts) { if (q) d += `${pen ? "L" : "M"}${f(q.x)} ${f(q.y)}`; pen = !!q; }
    if (end) ends.push({ y: end.y, s: show(end.v, c.unit) });
    return `<path d="${d}" fill="none" stroke="${colour[k]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((q) => (q ? `<circle cx="${f(q.x)}" cy="${f(q.y)}" r="4.5" fill="${colour[k]}" stroke="#fff" stroke-width="2"/>` : "")).join("")}`;
  }).join("");
  const [a, b] = ends; if (a && b && Math.abs(a.y - b.y) < 18) { const mid = (a.y + b.y) / 2, up = a.y <= b.y; a.y = mid + (up ? -9 : 9); b.y = mid + (up ? 9 : -9); }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${grid}${names}${goal}${paths}${ends.map((e) => label(W - R + 10, e.y + 5, e.s, "start", INK, 700)).join("")}</svg>`;
}
export const CHART_CSS = `figure{margin:8pt 0 10pt;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}figcaption{font-weight:700;line-height:1.4;margin-bottom:4pt}figure .unit,figure .note{color:${MUTED};font-size:14pt;font-weight:400;margin:2pt 0}figure svg{display:block;max-width:100%;height:auto;font-family:inherit;font-size:18px}
.key{display:flex;gap:18pt;font-size:14pt}.key i{display:inline-block;width:11pt;height:11pt;border-radius:2pt;margin-right:5pt;vertical-align:-1pt}
.row{display:grid;grid-template-columns:28% 1fr;column-gap:10pt;align-items:center}.name{text-align:right;line-height:1.3;font-size:15pt}.track{position:relative;display:grid;align-self:stretch;align-content:center;gap:2px;padding:4.5pt 0;border-left:1px solid ${QUIET}}.bar{display:flex;align-items:center;height:20px}.bar i{display:block;height:100%;border-radius:0 4px 4px 0}.bar b,.bar em{position:relative;z-index:1;font-size:14pt;font-weight:400;font-style:normal;line-height:1;margin-left:4pt;padding:0 3px;background:#fff}.hot,.bar b.hot{font-weight:700}
.goal{position:absolute;top:0;bottom:0;border-left:1.5px dashed ${MUTED}}.aim{border:0;height:18pt;padding:0;font-size:14pt;color:${MUTED}}.aim span{position:absolute;transform:translateX(-50%);white-space:nowrap}.broken{border:1px solid ${ALERT};padding:6pt}`;

const WORDS = { en: { unit: "Unit", broken: "This chart could not be drawn because" }, th: { unit: "หน่วย", broken: "ไม่สามารถวาดกราฟนี้ได้ เนื่องจาก" } };
/** ข้อมูลผิดรูปแบบต้องเห็นได้ชัดในรายงาน ไม่หายไปเงียบ ๆ */
export function chartHtml(source: string, lang: "en" | "th", wide: boolean): string {
  let c: Chart; try { c = parseChart(source); } catch (e) { return `<p class="broken">${WORDS[lang].broken} ${esc((e as Error).message)}</p>`; }
  const key = c.series.length === 2 ? `<div class="key">${c.series.map((s, k) => `<span><i style="background:${colours(c)[k]}"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
  return `<figure><figcaption>${esc(c.title)}</figcaption>${c.unit && c.unit !== "%" ? `<div class="unit">${WORDS[lang].unit}: ${esc(c.unit)}</div>` : ""}${key}${c.type === "bar" ? bars(c) : lines(c, wide ? 960 : 650)}${c.note ? `<div class="note">${esc(c.note)}</div>` : ""}</figure>`;
}
export function chartProblems(body: string): { count: number; problems: string[] } {
  const found: string[] = [], walk = (b: Block): void => { if (b.t === "code" && b.lang === "chart") found.push(b.v); else if (b.t === "quote") b.c.forEach(walk); else if (b.t === "list") b.items.flat().forEach(walk); }; blocks(body).forEach(walk);
  return { count: found.length, problems: found.flatMap((s) => { try { parseChart(s); return []; } catch (e) { return [(e as Error).message]; } }) };
}
