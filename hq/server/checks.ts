import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { cpSync } from "node:fs";
import { join } from "node:path";
import { buildEnv } from "./policy.ts";
import { killGroup } from "./runner.ts";
import type { Check, CheckResult } from "./types.ts";

type Score = { problems: number; passed: number };
const num = (r: RegExp, s: string) => Number(r.exec(s)?.[1] ?? 0);
export function parseCheck(output: string, code: number): Score {
  const unit = /Ran (\d+) tests?/.exec(output);
  if (unit) { const bad = num(/failures=(\d+)/, output) + num(/errors=(\d+)/, output); return { problems: code && !bad ? Infinity : bad, passed: Number(unit[1]) - bad }; }
  const passed = num(/(\d+) passed/, output), bad = num(/(\d+) failed/, output) + num(/(\d+) errors?\b/, output) + num(/✖ (\d+) problems?/, output);
  return { problems: code !== 0 && bad === 0 ? Infinity : bad, passed };
}
export const compare = (before: Score, after: Score) => after.problems !== Infinity && after.problems <= before.problems && after.passed >= before.passed;
export const relevantChecks = (checks: Check[], paths: string[]) => checks.filter((c) => c.path === "." || paths.some((p) => p.startsWith(`${c.path.replace(/\/$/, "")}/`)));

type Proc = { code: number; output: string };
export type Signal = { stop?: () => void; stopped?: boolean };
function exec(bin: string, args: string[], o: { cwd: string; env: Record<string, string>; timeoutMs: number }, signal: Signal = {}): Promise<Proc> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { cwd: o.cwd, env: o.env as NodeJS.ProcessEnv, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const add = (d: Buffer) => { output = (output + d).slice(-60_000); };
    child.stdout.on("data", add); child.stderr.on("data", add);
    const end = (note: string) => { output += `\n${note}`; killGroup(child.pid, "SIGKILL"); };
    const timer = setTimeout(() => end("Timed out"), o.timeoutMs);
    signal.stop = () => { signal.stopped = true; end("Stopped on request"); };
    const finish = (code: number) => { clearTimeout(timer); killGroup(child.pid, "SIGKILL"); delete signal.stop; resolve({ code, output }); };
    child.on("error", (e) => { output += e.message; finish(127); });
    child.on("close", (code) => finish(code ?? 137));
  });
}
const LIGHT = { OMP_NUM_THREADS: "2", OPENBLAS_NUM_THREADS: "2", VECLIB_MAXIMUM_THREADS: "2", MKL_NUM_THREADS: "2", PYTHONDONTWRITEBYTECODE: "1" };
const MACH = ["com.apple.system.logger", "com.apple.system.notification_center", "com.apple.system.opendirectoryd.libinfo", "com.apple.system.opendirectoryd.membership"];
// Mac ไม่มีคำสั่ง python จึงใช้ python3 แทนเมื่อโปรเจกต์ไม่ได้ติดตั้งแพ็กเกจเอง
const PYTHON = "command -v python >/dev/null 2>&1 || python() { python3 \"$@\"; }\n";

export function sandboxed(o: { command: string; cwd: string; writable: string; readable: string[]; path: string; timeoutMs: number }, signal?: Signal) {
  const q = (p: string) => JSON.stringify(p);
  const home = join(o.writable, ".home"); mkdirSync(home, { recursive: true });
  // ปิดช่องทางสั่งโปรแกรมอื่นของ macOS ให้ทำงานแทน เพราะโปรแกรมนั้นจะอยู่นอกกรอบนี้
  const profile = `(version 1)(allow default)(deny network*)(deny lsopen)(deny appleevent-send)(deny job-creation)(deny mach-lookup)
    (allow mach-lookup ${MACH.map((n) => `(global-name ${q(n)})`).join("")})(deny file-read* (subpath "/Users")(subpath "/Volumes"))
    (allow file-read* ${[o.writable, ...o.readable].map((p) => `(subpath ${q(p)})`).join("")})(allow file-read-metadata)
    (deny file-write*)(allow file-write* (subpath ${q(o.writable)})(literal "/dev/null")(literal "/dev/tty"))`;
  return exec("/usr/bin/nice", ["-n", "10", "/usr/bin/sandbox-exec", "-p", profile, "/bin/sh", "-c", PYTHON + o.command],
    { cwd: o.cwd, timeoutMs: o.timeoutMs, env: { PATH: o.path, HOME: home, TMPDIR: home, LANG: "en_US.UTF-8", ...LIGHT } }, signal);
}

const MANIFESTS = ["pyproject.toml", "requirements.txt", "package.json", "package-lock.json"];
const envDirFor = (envRoot: string, base: string, c: Check) => {
  const h = createHash("sha256").update(c.setup ?? "");
  for (const m of MANIFESTS) { const f = join(base, c.path, m); if (existsSync(f)) h.update(readFileSync(f)); }
  return join(envRoot, `${c.path.replace(/\W/g, "") || "root"}-${h.digest("hex").slice(0, 10)}`);
};
const SYSTEM_PATH = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";

/** ติดตั้งแพ็กเกจตามแฟ้มโปรเจกต์จากฉบับตั้งต้นที่ Agent แก้ไม่ได้ และใช้ซ้ำระหว่างงาน */
export async function prepareEnv(o: { checks: Check[]; base: string; envRoot: string; log: (t: string) => void }, signal: Signal = {}): Promise<Map<string, string>> {
  const dirs = new Map<string, string>();
  for (const c of o.checks.filter((x) => x.setup)) {
    const dir = envDirFor(o.envRoot, o.base, c); dirs.set(c.path, dir);
    if (existsSync(join(dir, "ready"))) continue;
    const src = join(o.envRoot, ".tmp-src"); rmSync(src, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true }); cpSync(join(o.base, c.path), src, { recursive: true });
    o.log(`Installing packages for ${c.path} (first time only)`);
    const env = { ...buildEnv(process.env), ...LIGHT, PIP_DISABLE_PIP_VERSION_CHECK: "1", PIP_NO_INPUT: "1", PATH: `${join(dir, "venv/bin")}:${process.env.PATH ?? SYSTEM_PATH}` };
    const python = ["/opt/homebrew/bin/python3.11", "/usr/local/bin/python3.11"].find(existsSync) ?? "python3";
    const isNode = c.setup!.startsWith("npm ");
    const steps: [string, string[]][] = isNode ? [["/bin/sh", ["-c", `${c.setup} --ignore-scripts --no-audit --no-fund`]]] : [[python, ["-m", "venv", join(dir, "venv")]], ["/bin/sh", ["-c", c.setup!]]];
    for (const [bin, args] of steps) {
      const r = await exec(bin, args, { cwd: src, env, timeoutMs: 15 * 60_000 }, signal);
      if (r.code !== 0) { rmSync(src, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); throw new Error(`Installing packages for ${c.path} failed: ${r.output.trim().slice(-300)}`); }
    }
    if (isNode) renameSync(join(src, "node_modules"), join(dir, "node_modules"));
    rmSync(src, { recursive: true, force: true }); writeFileSync(join(dir, "ready"), "");
  }
  return dirs;
}
export const envPath = (dirs: Map<string, string>) => [...[...dirs.values()].map((d) => join(d, "venv/bin")).filter(existsSync), SYSTEM_PATH].join(":");

/** รันตัวตรวจกับฉบับก่อนและหลังแก้ ในสำเนาชั่วคราวที่ Agent ไม่เคยแตะ */
export async function runChecks(o: {
  checks: Check[]; before: string; after: (dir: string) => void; scratch: string; envs: Map<string, string>; cache: { get(k: string): Score | null; set(k: string, v: Score): void }; baseKey: string; log: (t: string) => void;
}, signal: Signal = {}): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  const one = async (c: Check, side: "before" | "after") => {
    const dir = join(o.scratch, "checks"); rmSync(dir, { recursive: true, force: true }); cpSync(o.before, dir, { recursive: true });
    if (side === "after") o.after(dir);
    const env = o.envs.get(c.path), modules = env && join(env, "node_modules");
    if (modules && existsSync(modules)) symlinkSync(modules, join(dir, c.path, "node_modules"));
    try { const r = await sandboxed({ command: c.run, cwd: join(dir, c.path), writable: dir, readable: [...o.envs.values()], path: envPath(o.envs), timeoutMs: 10 * 60_000 }, signal); return { ...parseCheck(r.output, r.code), output: r.output.replaceAll(`${dir}/`, "").trim() }; }
    finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const label = (s: Score) => s.problems === Infinity ? "Could not run" : [`${s.problems} problems`, ...(s.passed ? [`${s.passed} passed`] : [])].join(", ");
  for (const c of o.checks) {
    if (signal.stopped) break;
    o.log(`Checking ${c.name}`);
    const key = `baseline:${o.baseKey}:${c.name}`;
    let before = o.cache.get(key);
    if (!before) { const { problems, passed } = await one(c, "before"); before = { problems, passed }; if (!signal.stopped && problems !== Infinity) o.cache.set(key, before); }
    if (signal.stopped) break;
    const after = await one(c, "after");
    // ฉบับก่อนแก้ก็รันไม่ได้ จึงใช้เปรียบเทียบไม่ได้ ต้องแจ้งว่าข้าม ไม่ใช่ผ่าน
    const skipped = before.problems === Infinity && after.problems === Infinity;
    out.push({ name: c.name, ok: skipped || compare(before, after), ...(skipped ? { skipped } : {}), before: label(before), after: label(after), detail: after.output.slice(-3000) });
  }
  return out;
}
