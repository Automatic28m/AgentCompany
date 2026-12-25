// ลงทะเบียนโปรเจกต์จาก Git repo ที่มีอยู่ โดยไม่แก้ไข repo นั้น: npm run add-project -- <path> [id]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { stringify } from "yaml";
import { loadProject } from "./project.ts";

export function addProject(path: string, projects: string, id?: string) {
  const git = (...a: string[]) => { try { return execFileSync("git", ["-C", path, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).trim(); } catch { return ""; } };
  const top = existsSync(path) ? git("rev-parse", "--show-toplevel") : ""; if (!top) throw new Error(`Not a Git repository: ${path}`);
  const repo = realpathSync(top), name = basename(repo), key = id ?? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) throw new Error("Give an id with lower case letters, numbers and hyphens after the path");
  const has = (b: string) => !!git("rev-parse", "--verify", "--quiet", `refs/heads/${b}`);
  const base = [git("symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//, ""), "develop", "main", "master", git("branch", "--show-current")].find((b) => b && has(b));
  if (!base) throw new Error("The repository needs at least one commit on a branch");
  const files = git("-c", "core.quotePath=false", "ls-tree", "-r", "--name-only", "--full-tree", base).split("\n").filter(Boolean), tracked = (f: string) => files.includes(f);
  const folders = [...new Set(files.filter((f) => f.includes("/")).map((f) => `${f.split("/")[0]}/`))].filter((f) => !f.startsWith("."));
  let scripts: Record<string, string> = {}; if (tracked("package.json")) try { scripts = JSON.parse(git("show", `${base}:package.json`)).scripts ?? {}; } catch { /* ให้ CEO กรอกเอง */ }
  const setup = tracked("package-lock.json") ? { setup: "npm ci" } : {}, checks: object[] = ["test", "lint"].filter((s) => scripts[s] && !/no test specified/.test(scripts[s]!)).map((s) => ({ name: s, path: ".", ...setup, run: `npm run ${s}` }));
  if (files.some((f) => /(^|\/)test_[^/]+\.py$/.test(f))) checks.push({ name: "pytest", path: ".", setup: `pip install pytest${tracked("requirements.txt") ? " -r requirements.txt" : ""}`, run: "python -m pytest" });
  const file = join(projects, key, "project.yaml"); if (existsSync(file)) throw new Error(`Already registered: ${file}`);
  mkdirSync(join(projects, key), { recursive: true });
  writeFileSync(file, `# All fields are explained in projects/project.example.yaml\n${stringify({
    id: key, name, client: "The CEO", location: { root: repo, repo, base_branch: base },
    read_first: ["README.md", "CONTRIBUTING.md", "docs/README.md"].filter(tracked), read_first_outside_repo: [],
    areas: { owned_by_ceo: folders, owned_by_teammates: [], shared: files.filter((f) => !f.includes("/") && !f.startsWith(".")) },
    permissions: { denied_paths: ["**/.env", "**/.env.*", "**/private/**"], denied_paths_except: ["**/.env.example"] },
    quality_targets: {}, checks, team_pr_guard: false,
  })}`);
  return { file, project: loadProject(file) };
}
if (import.meta.main) try {
  const [path, id] = process.argv.slice(2); if (!path) throw new Error("Usage: npm run add-project -- /path/to/your/repository [id]");
  const { file, project: p } = addProject(path, new URL("../../projects", import.meta.url).pathname, id);
  console.log(`Registered ${p.name} (branch ${p.baseBranch})\nFile: ${file}\nChecks found: ${p.checks.map((c) => c.run).join(", ") || "none, so add your test command to the file"}\nReview the file, mainly denied_paths and checks, then start or restart the office.`);
} catch (e) { console.error((e as Error).message); process.exit(1); }
