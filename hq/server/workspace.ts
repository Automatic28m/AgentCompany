import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDenied } from "./project.ts";
import { redact } from "./redact.ts";
import type { Change, Project } from "./types.ts";

export type Workspace = {
  taskId: string; dir: string; base: string; work: string; baseCommit: string; readOnly: string[]; deniedPaths: string[]; deniedExcept: string[];
};
export const MAX_WORKSPACES = 3;
const MIN_FREE = 3e9, MARKER = "company-workspace.json";
const SKIP_BINARY = /\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|heic|gif|webp)$/i;
const IGNORED = new Set(["_company", "__pycache__", ".pytest_cache", ".ruff_cache", ".mypy_cache", "node_modules", ".venv", ".next", ".DS_Store", ".git"]);
export const ignored = (name: string) => IGNORED.has(name) || name.startsWith("._") || name.endsWith(".egg-info");

export const gitEnv = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" };
const git = (cwd: string, args: string[], input?: string) => execFileSync("git", args, { cwd, env: gitEnv, input, maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "pipe"] });

function requireDrive(path: string) {
  const drive = /^\/Volumes\/[^/]+/.exec(path)?.[0];
  if (drive && !existsSync(drive)) throw new Error(`Drive not found: ${drive}. Connect it and try again.`);
}
const write = (file: string, data: string | Buffer, mode?: number) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, data); if (mode) chmodSync(file, mode); };

export function listWorkspaces(root: string): string[] {
  return existsSync(root) ? readdirSync(root).filter((d) => existsSync(join(root, d, MARKER))) : [];
}

/** เขียนไฟล์ของ commit ลงทุกโฟลเดอร์ที่ระบุ คืนรายชื่อไฟล์ที่ถูกปิดบัง ซึ่งแก้ไม่ได้ */
function exportTree(project: Project, repo: string, commit: string, dirs: string[]): string[] {
  const files = git(repo, ["ls-tree", "-r", "-z", "--long", commit]).toString().split("\0").filter(Boolean).flatMap((line) => {
    const tab = line.indexOf("\t"), path = line.slice(tab + 1), [mode, type, sha, size] = line.slice(0, tab).split(/\s+/);
    const ok = type === "blob" && mode !== "120000" && !isDenied(project, path) && !SKIP_BINARY.test(path) && !path.startsWith("_company/");
    return ok ? [{ path, sha: sha!, size: Number(size), exec: mode === "100755" }] : [];
  });
  const readOnly: string[] = [];
  while (files.length) {
    const batch: typeof files = [];
    for (let bytes = 0; files.length && (batch.length === 0 || bytes + files[0]!.size < 16e6);) { bytes += files[0]!.size; batch.push(files.shift()!); }
    const out = git(repo, ["cat-file", "--batch"], batch.map((f) => f.sha).join("\n") + "\n");
    let at = 0;
    for (const f of batch) {
      const start = out.indexOf(10, at) + 1;
      let data: Buffer = out.subarray(start, start + f.size); at = start + f.size + 1;
      if (/\.(md|txt)$/i.test(f.path)) {
        const text = data.toString("utf8"), masked = redact(text);
        if (masked !== text) { data = Buffer.from(masked); readOnly.push(f.path); }
      }
      for (const to of dirs) write(join(to, f.path), data, f.exec ? 0o755 : undefined);
    }
  }
  return readOnly;
}
export function createWorkspace(o: { project: Project; repo: string; ref: string; taskId: string; brief: string; root: string; freeBytes?: number }): Workspace {
  const { project, repo, taskId, root } = o;
  requireDrive(root); requireDrive(repo);
  if (!/^[\w-]+$/.test(taskId)) throw new Error("Invalid task id");
  mkdirSync(root, { recursive: true });
  if (listWorkspaces(root).length >= MAX_WORKSPACES) throw new Error(`There are already ${MAX_WORKSPACES} working copies. Delete copies of finished tasks first.`);
  const fs = statfsSync(root);
  if ((o.freeBytes ?? fs.bavail * fs.bsize) < MIN_FREE) throw new Error("Not enough free space. At least 3 GB must remain.");

  const dir = join(root, taskId), temp = join(root, `.tmp-${taskId}`);
  if (existsSync(dir)) throw new Error(`A working copy of task ${taskId} already exists`);
  rmSync(temp, { recursive: true, force: true });
  try {
    const baseCommit = git(repo, ["rev-parse", "--verify", `${o.ref}^{commit}`]).toString().trim();
    const readOnly = exportTree(project, repo, baseCommit, [join(temp, "base"), join(temp, "work")]);
    for (const f of project.readFirstOutsideRepo) {
      const from = join(project.root, f);
      if (existsSync(from) && !isDenied(project, f)) write(join(temp, "work/_company/context", f), redact(readFileSync(from, "utf8")));
    }
    write(join(temp, "work/_company/TASK.md"), o.brief);
    write(join(temp, "work/_company/HANDOFF.md"), "# Handoff notes\n\nNo work has been done on this task yet\n");
    const ws: Workspace = { taskId, dir, base: join(dir, "base"), work: join(dir, "work"), baseCommit, readOnly, deniedPaths: project.deniedPaths, deniedExcept: project.deniedExcept };
    write(join(temp, MARKER), JSON.stringify(ws));
    renameSync(temp, dir);
    return ws;
  } catch (e) { rmSync(temp, { recursive: true, force: true }); throw e; }
}

export function openWorkspace(root: string, taskId: string): Workspace | null {
  const dir = join(root, taskId), f = join(dir, MARKER);
  // ยึดตำแหน่งปัจจุบัน ไม่ใช่ตำแหน่งที่บันทึกไว้ตอนสร้าง เพราะโฟลเดอร์บริษัทอาจถูกย้าย
  return existsSync(f) ? { ...JSON.parse(readFileSync(f, "utf8")), dir, base: join(dir, "base"), work: join(dir, "work") } : null;
}

/** เขียนแฟ้มของบริษัทโดยไม่ตามทางเชื่อมที่ Agent อาจสร้างไว้ */
export function writeCompany(work: string, files: Record<string, string | Uint8Array>, clear?: string) {
  const root = join(work, "_company"), real = (dir: string) => { if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) { rmSync(dir, { force: true }); mkdirSync(dir); } };
  real(root);
  if (clear) rmSync(join(root, clear), { recursive: true, force: true });
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split("/"); for (let i = 1; i < parts.length; i++) real(join(root, ...parts.slice(0, i)));
    rmSync(join(root, path), { recursive: true, force: true }); writeFileSync(join(root, path), text, { flag: "wx" });
  }
}

/** ฉบับที่ส่งตรวจ: อยู่นอกพื้นที่ที่ Agent เขียนได้ ตัวตรวจ QA CEO และการ push ใช้ฉบับเดียวกันนี้ */
const frozenOf = (ws: Workspace): Workspace => ({ ...ws, work: join(ws.dir, "checked") });
export function freeze(ws: Workspace): Workspace {
  const f = frozenOf(ws); thaw(ws); cpSync(ws.base, f.work, { recursive: true });
  for (const c of listChanges(ws)) {
    const to = join(f.work, c.path); rmSync(to, { recursive: true, force: true });
    if (c.kind !== "deleted") { mkdirSync(dirname(to), { recursive: true }); cpSync(join(ws.work, c.path), to, { verbatimSymlinks: true }); }
  }
  return f;
}
export const thaw = (ws: Workspace) => rmSync(join(ws.dir, "checked"), { recursive: true, force: true });
export const frozen = (ws: Workspace) => (existsSync(join(ws.dir, "checked")) ? frozenOf(ws) : null);

export function removeWorkspace(root: string, taskId: string) {
  if (!/^[\w-]+$/.test(taskId) || !existsSync(join(root, taskId, MARKER))) throw new Error("This isn't a company working copy, so it won't be deleted");
  rmSync(join(root, taskId), { recursive: true, force: true });
}

function walk(root: string, rel = "", out = new Map<string, "file" | "link">()) {
  for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
    if (ignored(e.name)) continue;
    const path = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(root, path, out); else out.set(path, e.isFile() ? "file" : "link");
  }
  return out;
}
const same = (a: string, b: string) => lstatSync(a).size === lstatSync(b).size && readFileSync(a).equals(readFileSync(b));
const diff = (ws: Workspace, path: string, args: string[]) => {
  const side = (s: "base" | "work") => (existsSync(join(ws.dir, s, path)) ? `${s}/${path}` : "/dev/null");
  return spawnSync("git", ["diff", "--no-index", "--no-ext-diff", "--no-textconv", "--no-color", "--text", ...args, "--", side("base"), side("work")], { cwd: ws.dir, env: gitEnv, encoding: "utf8", maxBuffer: 1 << 28 }).stdout ?? "";
};

export function listChanges(ws: Workspace): Change[] {
  const before = walk(ws.base), after = walk(ws.work), out: Change[] = [];
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const kind = !before.has(path) ? "added" : !after.has(path) ? "deleted" : "modified";
    if (after.get(path) === "link") { out.push({ path, kind, added: 0, removed: 0, link: true }); continue; }
    if (kind === "modified" && same(join(ws.base, path), join(ws.work, path))) continue;
    const [added, removed] = diff(ws, path, ["--numstat"]).split("\t").map((n) => Number(n) || 0);
    out.push({ path, kind, added: added ?? 0, removed: removed ?? 0 });
  }
  return out;
}
/** ย้ายงานที่ทำค้างไว้มาอยู่บนฉบับล่าสุด รวมทีละไฟล์ จุดที่ชนกันมีเครื่องหมายของ Git ให้วิศวกรแก้ */
export function updateWorkspace(o: { project: Project; repo: string; ref: string; root: string; ws: Workspace }): { ws: Workspace; moved: boolean; conflicts: string[] } {
  const { ws } = o, latest = git(o.repo, ["rev-parse", "--verify", `${o.ref}^{commit}`]).toString().trim(), conflicts: string[] = [];
  if (latest === ws.baseCommit) return { ws, moved: false, conflicts };
  const temp = join(o.root, `.tmp-${ws.taskId}`), base = join(temp, "base"), work = join(temp, "work"); rmSync(temp, { recursive: true, force: true });
  try {
    const readOnly = exportTree(o.project, o.repo, latest, [base, work]);
    for (const c of listChanges(ws)) {
      const was = join(ws.base, c.path), mine = join(ws.work, c.path), theirs = join(base, c.path), to = join(work, c.path), there = existsSync(theirs);
      const untouched = c.kind === "added" ? !there : there && same(was, theirs);
      if (c.kind === "deleted") { if (untouched) rmSync(to); else if (there) conflicts.push(c.path); continue; }
      if (!untouched && there && !c.link && same(mine, theirs)) continue;
      if (!untouched && there && !c.link) {
        const r = spawnSync("git", ["merge-file", "-p", "-L", "your work", "-L", "before", "-L", "latest", mine, c.kind === "added" ? "/dev/null" : was, theirs], { cwd: ws.dir, env: gitEnv, maxBuffer: 1 << 28 });
        if (r.status !== null && r.status >= 0 && r.status < 128) { if (r.status) conflicts.push(c.path); writeFileSync(to, r.stdout); continue; }
      }
      if (!untouched) conflicts.push(c.path);
      mkdirSync(dirname(to), { recursive: true }); rmSync(to, { force: true }); cpSync(mine, to, { verbatimSymlinks: true });
    }
    if (existsSync(join(ws.work, "_company"))) cpSync(join(ws.work, "_company"), join(work, "_company"), { recursive: true, verbatimSymlinks: true });
    const next: Workspace = { ...ws, baseCommit: latest, readOnly, deniedPaths: o.project.deniedPaths, deniedExcept: o.project.deniedExcept }, marker = JSON.stringify(next);
    // สลับทั้งสองโฟลเดอร์แล้วจึงบันทึก หากสลับไม่สำเร็จให้คืนของเดิม
    renameSync(ws.base, join(temp, "old-base"));
    try { renameSync(ws.work, join(temp, "old-work")); renameSync(base, ws.base); renameSync(work, ws.work); writeFileSync(join(ws.dir, MARKER), marker); }
    catch (e) { for (const [old, at] of [["old-base", ws.base], ["old-work", ws.work]] as const) if (existsSync(join(temp, old))) { rmSync(at, { recursive: true, force: true }); renameSync(join(temp, old), at); } throw e; }
    thaw(next); rmSync(temp, { recursive: true, force: true });
    return { ws: next, moved: true, conflicts };
  } catch (e) { rmSync(temp, { recursive: true, force: true }); throw e; }
}
// ไฟล์นี้ซ่อนความเปลี่ยนแปลงจากตัวตรวจได้ จึงต้องให้ CEO อนุญาตเป็นรายไฟล์
const HIDES = /(^|\/)\.git(attributes|modules)$/i;
export function findViolations(ws: Workspace, changes: Change[], writable: string[]): string[] {
  const inside = (p: string) => writable.some((w) => p === w || p.startsWith(w.endsWith("/") ? w : `${w}/`));
  return changes.filter((c) => c.link || !inside(c.path) || (HIDES.test(c.path) && !writable.includes(c.path)) || ws.readOnly.includes(c.path) || isDenied(ws, c.path)).map((c) => c.path);
}
export function diffText(ws: Workspace, path: string, limit = 200_000): string {
  const change = listChanges(ws).find((c) => c.path === path);
  if (!change) return "";
  if (change.link) return "This file is a symbolic link, so its content isn't shown";
  const text = diff(ws, path, []).split("\n").filter((l) => !/^(diff --git|index )/.test(l)).join("\n");
  return text.length > limit ? `${text.slice(0, limit)}\n… rest omitted` : text;
}
