import { execFile, execFileSync } from "node:child_process";
import type { Signal } from "./checks.ts";
import type { Project } from "./types.ts";
import { gitEnv } from "./workspace.ts";

const has = (p: Project, args: string[]) => { try { execFileSync("git", args, { cwd: p.repo, env: gitEnv, stdio: "ignore" }); return true; } catch { return false; } };
const remote = (p: Project) => `refs/remotes/origin/${p.baseBranch}`;
/** ฉบับที่งานใช้เริ่ม: ของ origin ถ้ามี มิฉะนั้นใช้ branch ในเครื่อง */
export const baseRef = (p: Project) => (has(p, ["rev-parse", "--verify", "--quiet", `${remote(p)}^{commit}`]) ? remote(p) : p.baseBranch);
export const baseLabel = (p: Project) => execFileSync("git", ["show", "-s", "--format=%h (%cs)", "--abbrev=7", baseRef(p)], { cwd: p.repo, env: gitEnv, encoding: "utf8" }).trim();

const SHAKY = /unable to access|could not read from remote|connection|timed out|reset|early EOF|hung up/i;
/** ดึงเฉพาะ base branch ไม่ merge จึงไม่แตะ branch และไฟล์ที่ CEO เปิดค้างไว้ เครือข่ายสะดุดให้ลองใหม่ คืน false เมื่อ repo ไม่มี origin */
export async function fetchBase(p: Project, signal: Signal = {}, waitMs = 2000, bin = "git"): Promise<boolean> {
  if (!has(p, ["remote", "get-url", "origin"])) return false;
  const once = () => new Promise<string | null>((done) => {
    const child = execFile(bin, ["fetch", "-q", "--no-tags", "origin", `+refs/heads/${p.baseBranch}:${remote(p)}`], { cwd: p.repo, env: gitEnv, timeout: 60_000 }, (err, _, stderr) => {
      delete signal.stop; done(err ? stderr.trim().split("\n")[0]?.replace(/\/\/[^/@\s]+@/g, "//").slice(0, 200) || "the connection timed out" : null);
    });
    signal.stop = () => { child.kill("SIGKILL"); };
  });
  for (let left = 2; ; left--) {
    const why = await once(); if (why === null) return true;
    if (!left || signal.stopped || !SHAKY.test(why)) throw new Error(`Couldn't get the latest ${p.baseBranch} from origin: ${why}. Check the connection and your GitHub sign-in, then resume.`);
    await new Promise((ok) => setTimeout(ok, waitMs));
  }
}
