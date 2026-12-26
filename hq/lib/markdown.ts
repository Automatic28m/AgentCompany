/** ข้อความจากพนักงานเป็น Markdown แยกเป็นโครงสร้างก่อนแสดง ไม่สร้าง HTML จากข้อความโดยตรง จึงแทรกโค้ดเข้าหน้าเว็บไม่ได้ */
export type Inline = { t: "text"; v: string } | { t: "code"; v: string } | { t: "bold"; c: Inline[] } | { t: "italic"; c: Inline[] } | { t: "link"; href: string; c: Inline[] };
export type Block = { t: "p"; lines: Inline[][] } | { t: "h"; c: Inline[] } | { t: "list"; start: number | null; items: Block[][] } | { t: "code"; v: string; lang?: string } | { t: "quote"; c: Block[] } | { t: "table"; head: Inline[][]; rows: Inline[][][] } | { t: "hr" };

// ไม่ถือว่า _ เป็นตัวเอียง และไม่ถือว่า **/ เป็นตัวหนา เพราะพบบ่อยในชื่อไฟล์
const INLINE = /(`+)(.+?)\1(?!`)|\*\*(?=[^\s*/])(.+?)(?<=\S)\*\*|(?<![\w*])\*(?=[^\s*/])([^*\n]*[^\s*])\*(?![\w*])|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)`*]*[^\s<>)`*.,;:!?])/;
export function inline(s: string): Inline[] {
  const out: Inline[] = [];
  while (s) {
    const m = INLINE.exec(s); if (!m) { out.push({ t: "text", v: s }); break; }
    if (m.index) out.push({ t: "text", v: s.slice(0, m.index) });
    out.push(m[2] !== undefined ? { t: "code", v: m[2].trim() || m[2] } : m[3] !== undefined ? { t: "bold", c: inline(m[3]) } : m[4] !== undefined ? { t: "italic", c: inline(m[4]) } : m[5] !== undefined ? { t: "link", href: m[6]!, c: [{ t: "text", v: m[5] }] } : { t: "link", href: m[7]!, c: [{ t: "text", v: m[7]! }] });
    s = s.slice(m.index + m[0].length);
  }
  return out;
}
const ITEM = /^(\s*)(?:[-*+•]|(\d{1,3})[.)])\s+(.*)$/, FENCE = /^\s*(```|~~~)/, HEAD = /^\s{0,3}#{1,6}\s+(.*?)\s*#*$/, RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/, QUOTE = /^\s{0,3}>\s?/;
const indent = (l: string) => l.length - l.trimStart().length, cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => inline(c.trim().replaceAll("\\|", "|")));
const divider = (l: string | undefined) => !!l && l.includes("|") && /^[\s|:-]+$/.test(l) && l.includes("-");

export function blocks(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").replaceAll("\t", "    ").split("\n"), out: Block[] = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i]!, fence = FENCE.exec(l), head = HEAD.exec(l), item = ITEM.exec(l);
    if (!l.trim()) i++;
    else if (fence) { const body: string[] = []; for (i++; i < lines.length && !lines[i]!.trimStart().startsWith(fence[1]!); i++) body.push(lines[i]!); i++; const lang = l.trim().replace(/^[`~]+/, "").trim().toLowerCase(); out.push({ t: "code", v: body.join("\n"), ...(lang ? { lang } : {}) }); }
    else if (head) { out.push({ t: "h", c: inline(head[1]!) }); i++; }
    else if (RULE.test(l)) { out.push({ t: "hr" }); i++; }
    else if (QUOTE.test(l)) { const body: string[] = []; for (; i < lines.length && QUOTE.test(lines[i]!); i++) body.push(lines[i]!.replace(QUOTE, "")); out.push({ t: "quote", c: blocks(body.join("\n")) }); }
    else if (l.includes("|") && divider(lines[i + 1])) { const rows: Inline[][][] = []; const top = cells(l); for (i += 2; i < lines.length && lines[i]!.includes("|"); i++) rows.push(cells(lines[i]!)); out.push({ t: "table", head: top, rows }); }
    else if (item) {
      const base = item[1]!.length, ordered = item[2] !== undefined, items: string[][] = [];
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]!), blank = !lines[i]!.trim();
        if (m && m[1]!.length <= base + 1) { if ((m[2] !== undefined) !== ordered || m[1]!.length < base) break; items.push([m[3]!]); i++; }
        else if (blank) { let k = i; while (k < lines.length && !lines[k]!.trim()) k++; const next = lines[k], n = next === undefined ? null : ITEM.exec(next); if (next === undefined || !(indent(next) > base + 1 || (n && indent(next) >= base && (n[2] !== undefined) === ordered))) break; items.at(-1)!.push(""); i = k; }
        else if (indent(lines[i]!) > base) { items.at(-1)!.push(lines[i]!); i++; }
        else break;
      }
      out.push({ t: "list", start: ordered ? Number(item[2]) : null, items: items.map(([first, ...rest]) => { const pad = Math.min(...rest.filter((r) => r.trim()).map(indent)); return blocks([first, ...rest.map((r) => r.slice(Number.isFinite(pad) ? pad : 0))].join("\n")); }) });
    } else {
      const body = [l.trim()]; for (i++; i < lines.length && lines[i]!.trim() && !FENCE.test(lines[i]!) && !HEAD.test(lines[i]!) && !ITEM.test(lines[i]!) && !QUOTE.test(lines[i]!) && !RULE.test(lines[i]!) && !divider(lines[i + 1]); i++) body.push(lines[i]!.trim());
      out.push({ t: "p", lines: body.map(inline) });
    }
  }
  return out;
}
const textOf = (c: Inline[]): string => c.map((x) => ("v" in x ? x.v : textOf(x.c))).join("");
const flat = (b: Block): string => (b.t === "p" ? b.lines.map(textOf).join(" ") : b.t === "h" ? textOf(b.c) : b.t === "list" ? b.items.map((x) => x.map(flat).join(" ")).join(" · ") : b.t === "code" ? b.v.replace(/\s+/g, " ") : b.t === "quote" ? b.c.map(flat).join(" ") : b.t === "table" ? [b.head, ...b.rows].map((r) => r.map(textOf).join(", ")).join(" · ") : "");
/** บรรทัดเดียวไม่มีเครื่องหมาย สำหรับกิจกรรมสด กรอบคำพูด และชื่องาน */
export const plain = (s: string) => blocks(s).map(flat).filter(Boolean).join(" ");
const seen = new WeakMap<object, string>();
/** ข้อความของเหตุการณ์ในบรรทัดเดียว คำสั่งและคำค้นแสดงตามจริง เพราะ * และ ` ในนั้นมีความหมาย */
export function lineOf(e: { kind: string; text: string }): string { let v = seen.get(e); if (v === undefined) { v = e.kind === "action" || e.kind === "denied" ? e.text : plain(e.text); if (v.length > 240) v = `${v.slice(0, 240)}…`; seen.set(e, v); } return v; }
