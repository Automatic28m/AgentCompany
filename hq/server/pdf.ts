import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Block, type Inline, blocks } from "../lib/markdown.ts";
import { CHART_CSS, chartHtml } from "./chart.ts";
import type { Report } from "./types.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const spans = (c: Inline[]): string => c.map((x) => x.t === "text" ? esc(x.v) : x.t === "code" ? `<code>${esc(x.v)}</code>` : x.t === "bold" ? `<b>${spans(x.c)}</b>` : x.t === "italic" ? `<i>${spans(x.c)}</i>` : `<a href="${esc(x.href)}">${spans(x.c)}</a>`).join("");
type Look = { lang: "en" | "th"; wide: boolean };
const part = (b: Block, k: Look): string => {
  const inner = (x: Block) => part(x, k);
  switch (b.t) {
    case "p": return `<p>${b.lines.map(spans).join("<br>")}</p>`;
    case "h": return `<h2>${spans(b.c)}</h2>`;
    case "list": { const li = b.items.map((x) => `<li>${x.map(inner).join("")}</li>`).join(""); return b.start === null ? `<ul>${li}</ul>` : `<ol start="${b.start}">${li}</ol>`; }
    case "code": return b.lang === "chart" ? chartHtml(b.v, k.lang, k.wide) : `<pre>${esc(b.v)}</pre>`;
    case "quote": return `<blockquote>${b.c.map(inner).join("")}</blockquote>`;
    case "table": return `<table><thead><tr>${b.head.map((h) => `<th>${spans(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((v) => `<td>${spans(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    case "hr": return "";
  }
};
// ระยะบรรทัดต้องพอสำหรับสระและวรรณยุกต์ไทย มิฉะนั้นส่วนบนของบรรทัดแรกจะล้นไปท้ายหน้าก่อนหน้า
const CSS = `body{font-family:"TH Sarabun New","TH Sarabun PSK",sans-serif;font-size:16pt;line-height:1.4;color:#1f2933;margin:0;overflow-wrap:break-word}
h1{font-size:26pt;line-height:1.4;color:#1f4e79;margin:0 0 4pt}h2{font-size:20pt;line-height:1.5;color:#1f4e79;border-bottom:1px solid #9fb3c8;padding-bottom:3pt;margin:14pt 0 6pt;break-after:avoid}.meta{color:#52667a;margin:0 0 12pt}
p{margin:4pt 0 6pt}ul,ol{margin:4pt 0 6pt;padding-left:22pt}li{margin:2pt 0}li p{margin:0}blockquote{margin:6pt 0;padding-left:10pt;border-left:3px solid #9fb3c8;color:#334e68}a{color:#1f4e79}
table{width:100%;border-collapse:collapse;margin:6pt 0 10pt;line-height:1.35}th{background:#e4ebf2;text-align:left}th,td{border:1px solid #bcccdc;padding:3pt 6pt;vertical-align:top}tr{break-inside:avoid}thead{display:table-header-group}
code{font-family:Menlo,monospace;font-size:11pt}pre{font-family:Menlo,"TH Sarabun New",monospace;font-size:10pt;line-height:1.35;background:#f3f6f9;border:1px solid #d9e2ec;padding:8pt;white-space:pre-wrap;break-inside:avoid}`;
const WORDS = { en: { by: "Prepared by", sources: "Sources" }, th: { by: "จัดทำโดย", sources: "แหล่งอ้างอิง" } };
/** ข้อความทุกส่วนผ่านการแปลงอักขระ หน้านี้จึงมีเฉพาะโครงสร้างที่ระบบสร้างเอง และห้ามโหลดสิ่งใดจากภายนอก */
export function reportHtml(r: Pick<Report, "title" | "body" | "sources" | "lang" | "layout" | "at">, by: string, project: string): string {
  const w = WORDS[r.lang], wide = r.layout === "pages", date = new Date(r.at).toLocaleDateString(r.lang === "th" ? "th-TH" : "en-GB", { dateStyle: "long", timeZone: "Asia/Bangkok" });
  const page = `@page{size:A4${wide ? " landscape" : ""};margin:${wide ? "16mm 20mm" : "20mm 18mm"};@bottom-right{content:counter(page) " / " counter(pages);font:13pt "TH Sarabun New",sans-serif;color:#52667a}}${wide ? "h2~h2{break-before:page;margin-top:0;padding-top:4pt}" : ""}`;
  return `<!doctype html><html lang="${r.lang}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${esc(r.title)}</title><style>${page}${CSS}${CHART_CSS}</style></head><body><h1>${esc(r.title)}</h1><p class="meta">${esc(project)}<br>${w.by} ${esc(by)} · ${esc(date)}</p>${blocks(r.body).map((b) => part(b, { lang: r.lang, wide })).join("")}${r.sources.length ? `<h2>${w.sources}</h2><ol>${r.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : ""}</body></html>`;
}

/** เบราว์เซอร์ตระกูล Chromium ที่มีอยู่ในเครื่อง ใช้พิมพ์หน้าเป็น PDF โดยไม่ต้องติดตั้งโปรแกรมเพิ่มในโปรเจกต์ */
export function findBrowser(): string | null {
  const own = process.env.HQ_BROWSER, cache = join(homedir(), "Library/Caches/ms-playwright"), apps = ["Google Chrome", "Chromium", "Microsoft Edge", "Brave Browser"].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`);
  const shells = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])).flatMap((d) => readdirSync(join(cache, d)).filter((x) => x.startsWith("chrome-headless-shell")).map((x) => join(cache, d, x, "chrome-headless-shell"))) : [];
  return [...(own ? [own] : []), ...shells, ...apps].find((f) => existsSync(f)) ?? null;
}
export type RenderPdf = (html: string, file: string) => Promise<void>;
/** เปิดเบราว์เซอร์ชั่วคราวด้วยโปรไฟล์ว่าง ไม่มีเครือข่าย แล้วปิดทันทีเมื่อได้ไฟล์ */
export const renderPdf: RenderPdf = async (html, file) => {
  const browser = findBrowser(); if (!browser) throw new Error("No browser for creating PDFs was found. Install Google Chrome, then create the PDF again.");
  const dir = mkdtempSync(join(tmpdir(), "hq-pdf-")), page = join(dir, "r.html"), out = join(dir, "r.pdf"); writeFileSync(page, html);
  try {
    await new Promise<void>((ok, bad) => {
      const p = spawn(browser, ["--headless", "--disable-gpu", "--disable-extensions", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND", `--user-data-dir=${join(dir, "profile")}`, "--no-pdf-header-footer", `--print-to-pdf=${out}`, pathToFileURL(page).href], { stdio: "ignore", env: { HOME: homedir(), PATH: "/usr/bin:/bin", TMPDIR: tmpdir() } as unknown as NodeJS.ProcessEnv });
      const timer = setTimeout(() => { p.kill("SIGKILL"); bad(new Error("Creating the PDF took longer than 40 seconds")); }, 40_000);
      p.on("error", (e) => { clearTimeout(timer); bad(e); }); p.on("close", () => { clearTimeout(timer); ok(); });
    });
    if (!existsSync(out) || readFileSync(out).subarray(0, 5).toString() !== "%PDF-") throw new Error("The browser did not create a PDF");
    mkdirSync(dirname(file), { recursive: true }); const near = `${file}.part`; writeFileSync(near, readFileSync(out)); renameSync(near, file);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
};
