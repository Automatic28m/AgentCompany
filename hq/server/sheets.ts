import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clean } from "./shared.ts";
import type { Project } from "./types.ts";

/** สำเนาอ่านอย่างเดียวของแท็บที่ CEO เลือก ระบบเป็นผู้ดึง พนักงานจึงไม่ต้องใช้เครือข่าย */
type Copy = { text: string; at: string; stale: boolean };
export type FetchTab = (id: string, gid: string, stop?: AbortSignal) => Promise<string>;
const MAX = 2e6;

export async function downloadTab(id: string, gid: string, stop?: AbortSignal, get: typeof fetch = fetch): Promise<string> {
  for (let left = 2; ; left--) {
    const r = await get(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`, { signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(stop ? [stop] : [])]) });
    if ((r.status === 429 || r.status >= 500) && left) { await r.body?.cancel(); await new Promise((ok) => setTimeout(ok, 500)); continue; }
    if (r.ok && !r.headers.get("content-type")?.startsWith("text/csv")) throw new Error('Google asked for a sign-in. Set General access to "Anyone with the link" as Viewer');
    if (!r.ok) throw new Error(`Google answered ${r.status}`);
    const text = await r.text(); if (Buffer.byteLength(text) > MAX) throw new Error("The tab is too large (over 2 MB)");
    return text;
  }
}
const tidy = (csv: string) => `${clean(csv.replace(/\r\n/g, "\n")).replace(/(\n,*)+$/, "")}\n`;
const tabsOf = (p: Project) => (p.googleSheets ?? []).flatMap((s) => s.tabs.map((t) => ({ ...t, id: s.id, sheet: s.name, key: `${s.id}/${t.gid}` })));
const load = (p: Project, root: string): Record<string, Copy> => { const f = join(root, `${p.id}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}; };

/** คืนรายการแท็บที่ดึงไม่ได้ แท็บเหล่านั้นใช้สำเนาก่อนหน้าต่อไป */
export async function syncSheets(p: Project, root: string, get: FetchTab = downloadTab, stop?: AbortSignal): Promise<string[]> {
  const tabs = tabsOf(p); if (!tabs.length) return [];
  const old = load(p, root), next: Record<string, Copy> = {}, problems: string[] = [];
  await Promise.all(tabs.map(async (t) => {
    try { next[t.key] = { text: tidy(await get(t.id, t.gid, stop)), at: new Date().toISOString(), stale: false }; }
    catch (e) { problems.push(`${t.sheet} / ${t.name}: ${(e as Error).message}`); if (old[t.key]) next[t.key] = { ...old[t.key]!, stale: true }; }
  }));
  mkdirSync(root, { recursive: true }); const f = join(root, `${p.id}.json`); writeFileSync(`${f}.tmp`, JSON.stringify(next)); renameSync(`${f}.tmp`, f);
  return problems.sort();
}
/** แฟ้มที่วางใน _company ของพื้นที่ทำงาน */
export function readSheets(p: Project, root: string): Record<string, string> {
  const tabs = tabsOf(p); if (!tabs.length) return {};
  const saved = load(p, root), files: Record<string, string> = {}, rows = tabs.map((t) => {
    const c = saved[t.key], path = `${t.sheet}/${t.name}.csv`; if (!c) return `| ${path} | - | - | Not available: it could not be read |`;
    files[`sheets/${path}`] = c.text; return `| ${path} | ${c.text.split("\n").length - 1} | ${c.at.slice(0, 16).replace("T", " ")} UTC | ${c.stale ? "Older copy: the latest could not be read" : "Current"} |`;
  });
  files["sheets/README.md"] = `# Google Sheets\n\nCopies made by the system. Personal data is hidden.\n\n| File | Lines | Read at | State |\n|---|---|---|---|\n${rows.join("\n")}\n`;
  return files;
}
