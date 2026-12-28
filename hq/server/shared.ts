import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, sep } from "node:path";
import { isDenied } from "./project.ts";
import { redact } from "./redact.ts";
import type { Project, SharedFolder } from "./types.ts";
import { ignored, writeCompany } from "./workspace.ts";

/** โฟลเดอร์นอก repo ที่ CEO เปิดให้อ่าน พนักงานได้สำเนา จึงแก้ต้นฉบับไม่ได้
 * light: ข้อความที่ปิดบังแล้ว วางในพื้นที่ทำงานได้   raw: ไฟล์บันทึกดิบ ให้เฉพาะวิศวกรอ่านด้วยโปรแกรม */
export type Shared = { light: string; raw: string | null; signature: string };
const TEXT = new Set([".py", ".md", ".txt", ".csv", ".json", ".ipynb", ".html", ".log", ".yaml", ".yml"]), RAW = new Set([".csv", ".bin", ".npz", ".npy"]);
const MAX_TEXT = 2e6, MAX_READ = 50e6, VERSION = 3;
const DATA_URI = /data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, IPYNB_IMAGE = /("image\/[\w+.-]+"\s*:\s*)"[^"]*"/g;
const MAC = /(?<![0-9a-f:])(?:[0-9a-f]{2}:){5}[0-9a-f]{2}(?![0-9a-f:])/gi, KEYS = /("(?:tx_ssid|ssid|by|location)"\s*:\s*)"(?:[^"\\]|\\.)*"/g;
export const clean = (text: string) => redact(text.replace(DATA_URI, "[image]").replace(IPYNB_IMAGE, '$1"[image]"')).replace(MAC, "[redacted]").replace(KEYS, '$1"[redacted]"');

/** cp -c ใช้เนื้อไฟล์ร่วมกับต้นฉบับจนกว่าฝ่ายใดจะเปลี่ยน จึงเร็วและไม่กินพื้นที่ ส่วนคำสั่งคัดลอกของ Node คัดลอกจริงทั้งหมด */
const cloneTo = (dir: string, from: string[]) => { for (let i = 0; i < from.length; i += 500) execFileSync("/bin/cp", ["-cR", ...from.slice(i, i + 500), dir], { stdio: ["ignore", "ignore", "pipe"] }); };

/** กฎที่ปิดทั้งโฟลเดอร์ถูกแทนด้วยการเปิดของ CEO แต่กฎที่ปิดไฟล์ข้างในยังมีผล */
const blocked = (p: Project, folder: string) => {
  const inner = { deniedPaths: p.deniedPaths.filter((rule) => !isDenied({ deniedPaths: [rule], deniedExcept: [] }, folder)), deniedExcept: p.deniedExcept };
  return (path: string) => isDenied(inner, path);
};
type Item = { folder: SharedFolder; path: string; from: string; size: number; mtime: number };
function find(p: Project): Item[] {
  const out: Item[] = [], root = realpathSync(p.root);
  for (const folder of p.sharedFolders ?? []) {
    const top = join(p.root, folder.path); if (!existsSync(top)) continue;
    if (folder.path.split("/").includes("..") || realpathSync(top) !== join(root, folder.path) || !realpathSync(top).startsWith(root + sep)) throw new Error(`A shared folder must be a real folder inside the project: ${folder.path}`);
    const no = blocked(p, folder.path); if (no(folder.path)) continue;
    const walk = (rel: string) => {
      for (const e of readdirSync(join(p.root, rel), { withFileTypes: true })) {
        const path = `${rel}/${e.name}`; if (ignored(e.name) || e.name.startsWith(".") || no(path)) continue;
        if (e.isDirectory()) walk(path); else if (e.isFile()) { const from = join(p.root, path), s = lstatSync(from); out.push({ folder, path, from, size: s.size, mtime: s.mtimeMs }); }
      }
    };
    walk(folder.path);
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
}

const at = (o: any, field: string) => field.split(".").reduce((x, k) => x?.[k], o);
const count = (values: string[]) => { const m = new Map<string, number>(); for (const v of values) m.set(v, (m.get(v) ?? 0) + 1); return [...m].sort(([a], [b]) => (a < b ? -1 : 1)); };
/** ตารางนับที่ระบบคำนวณเอง พนักงานจึงไม่ต้องนับจากไฟล์นับพันไฟล์ */
function overview(p: Project, items: Item[], light: Set<string>, records: Map<string, any>): string {
  const lines = ["# Shared project data", "", "Counted by the system from the files. Read only copies. Refer to people only by the codes in the data."];
  const names = [...records.keys()].map((x) => x.split("/").at(-1)!), repeated = names.length - new Set(names).size;
  if (repeated) lines.push("", `${repeated} metadata files share a file name with another one, so folders may hold copies or edited versions of the same recording. Do not add their counts together without checking.`);
  for (const f of p.sharedFolders ?? []) {
    const mine = items.filter((i) => i.folder === f); lines.push("", `## ${f.path}`, "", `Kind: ${f.kind}. Files: ${count(mine.map((i) => extname(i.path).toLowerCase() || "no extension")).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}. Readable here as text: ${mine.filter((i) => light.has(i.path)).length}.`);
    const own = mine.filter((i) => records.has(i.path)).map((i) => ({ path: i.path, d: records.get(i.path) })); if (f.kind !== "dataset" || !own.length || !f.summarise?.length) continue;
    const groups = new Map<string, any[]>(); for (const { path, d } of own) { const rel = dirname(path).slice(f.path.length + 1) || "."; groups.set(rel, [...(groups.get(rel) ?? []), d]); }
    const show = (o: any, k: string) => String(at(o, k) ?? "-"), [a, b] = f.summarise;
    lines.push("", `| Folder | Recordings | ${f.summarise.join(" | ")} |`, `|---|---|${f.summarise.map(() => "---").join("|")}|`);
    for (const [g, ds] of [...groups].sort(([x], [y]) => (x < y ? -1 : 1))) lines.push(`| ${g} | ${ds.length} | ${f.summarise.map((k) => count(ds.map((d) => show(d, k))).map(([v, n]) => `${v}: ${n}`).join(", ")).join(" | ")} |`);
    if (a && b) { const cols = count(own.map((x) => show(x.d, b))).map(([v]) => v); lines.push("", `All folders above, ${a} by ${b}:`, "", `| ${a} | ${cols.join(" | ")} |`, `|---|${cols.map(() => "---").join("|")}|`); for (const [v] of count(own.map((x) => show(x.d, a)))) lines.push(`| ${v} | ${cols.map((c) => own.filter((x) => show(x.d, a) === v && show(x.d, b) === c).length).join(" | ")} |`); }
  }
  return `${lines.join("\n")}\n`;
}

/** สร้างสำเนาใหม่เฉพาะเมื่อไฟล์ต้นทางหรือรายการที่เปิดเปลี่ยน */
export function syncShared(p: Project, root: string): Shared | null {
  const dir = join(root, p.id);
  if (!p.sharedFolders?.length) { rmSync(dir, { recursive: true, force: true }); return null; }
  const items = find(p), signature = createHash("sha256").update(JSON.stringify([VERSION, p.sharedFolders, p.deniedPaths, p.deniedExcept, items.map((i) => [i.path, i.size, i.mtime])])).digest("hex");
  const mark = join(dir, "signature"), hasRaw = p.sharedFolders.some((f) => f.kind === "dataset");
  const result = { light: join(dir, "light"), raw: hasRaw ? join(dir, "raw") : null, signature };
  if (existsSync(mark) && readFileSync(mark, "utf8") === signature) return result;
  const temp = join(root, `.tmp-${p.id}`); rmSync(temp, { recursive: true, force: true }); mkdirSync(join(temp, "light"), { recursive: true }); mkdirSync(join(temp, "raw"));
  const light = new Set<string>(), raw = new Map<string, string[]>(), records = new Map<string, any>();
  const put = (to: string, make: (to: string) => void) => { mkdirSync(dirname(to), { recursive: true }); make(to); chmodSync(to, 0o444); };
  try {
    for (const i of items) {
      const ext = extname(i.path).toLowerCase(), data = i.folder.kind === "dataset";
      const recording = data && RAW.has(ext) && !(ext === ".csv" && !existsSync(i.from.replace(/\.csv$/i, ".json"))); // csv ที่ไม่มี metadata คู่กันคือตารางสรุป เช่น labels.csv
      if (recording) { const to = dirname(join(temp, "raw", i.path)); raw.set(to, [...(raw.get(to) ?? []), i.from]); continue; }
      if (!TEXT.has(ext) || i.size > MAX_READ) continue;
      const text = clean(readFileSync(i.from, "utf8")); if (Buffer.byteLength(text) > MAX_TEXT) continue;
      if (data && ext === ".json") try { const d = JSON.parse(text); if (d && typeof d === "object" && i.folder.summarise?.some((k) => at(d, k) !== undefined)) records.set(i.path, d); } catch { /* ไม่ใช่ metadata */ }
      put(join(temp, "light", i.path), (to) => writeFileSync(to, text)); light.add(i.path);
    }
    for (const [to, from] of raw) { mkdirSync(to, { recursive: true }); cloneTo(to, from); for (const f of from) chmodSync(join(to, basename(f)), 0o444); }
    put(join(temp, "light", "OVERVIEW.md"), (to) => writeFileSync(to, overview(p, items, light, records)));
    writeFileSync(join(temp, "signature"), signature);
    rmSync(dir, { recursive: true, force: true }); renameSync(temp, dir);
  } catch (e) { rmSync(temp, { recursive: true, force: true }); throw e; }
  return result;
}
/** วางสำเนาข้อความใน _company/shared ของพื้นที่ทำงาน ไม่ทำซ้ำถ้าเป็นชุดเดิมที่พนักงานแก้ไม่ได้ */
export function placeShared(work: string, s: Shared | null, keep: boolean) {
  const mark = join(work, "..", "shared.signature");
  if (keep && s && existsSync(mark) && readFileSync(mark, "utf8") === s.signature && existsSync(join(work, "_company/shared/OVERVIEW.md"))) return;
  rmSync(mark, { force: true }); writeCompany(work, {}, "shared"); if (!s) return;
  cloneTo(join(work, "_company/shared"), [s.light]); writeFileSync(mark, s.signature);
}
