import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { loadProject } from "../server/project.ts";
import type { Project } from "../server/types.ts";

export const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "hq-")));
export const git = (cwd: string, ...a: string[]) =>
  execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", ...a], { cwd, encoding: "utf8", stdio: "pipe" }).trim();
export function put(root: string, files: Record<string, string>) {
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
}
export function tree(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? tree(join(dir, e.name), root) : [relative(root, join(dir, e.name))]).sort();
}
export function fakeProject(files: Record<string, string> = {}): Project {
  const root = tmp(), repo = join(root, "repo");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "develop");
  put(repo, { "ai/a.py": "x = 1\n", "ai/README.md": "contact a@b.com\n", "web/b.js": "1\n", "docs/c.md": "hello\n", ".env.example": "A=\n",
    "บทที่ 1 พร้อมลายเซ็น.pdf": "signed", "docs/pic.png": "p", ...files });
  git(repo, "add", "-A"); git(repo, "commit", "-qm", "init");
  put(repo, { "ai/.env": "SECRET=1\n" });
  put(root, { "rules.md": "host 100.94.1.2\n" });
  return {
    id: "demo", name: "Demo", client: "อาจารย์", root, repo, baseBranch: "develop", readFirst: ["docs/c.md"], readFirstOutsideRepo: ["rules.md"],
    checks: [], targets: {}, areas: { ownedByCeo: ["ai/", "infra/"], ownedByTeammates: ["web/"], shared: ["docs/"] },
    deniedPaths: ["**/.env", "**/.env.*", "extra/**", "**/*พร้อมลายเซ็น*"], deniedExcept: ["**/.env.example"],
  };
}
/** โปรเจกต์จริงในเครื่องสำหรับ *.live.ts เลือกด้วย HQ_PROJECT ถ้าไม่ระบุจะใช้โปรเจกต์แรก */
export function liveProject(): Project | null {
  const at = new URL("../../projects/", import.meta.url).pathname, ids = readdirSync(at).sort().filter((d) => existsSync(join(at, d, "project.yaml"))), id = process.env.HQ_PROJECT ?? ids[0];
  return id ? loadProject(join(at, id, "project.yaml")) : null;
}
