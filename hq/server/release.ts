import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { redact } from "./redact.ts";
import type { Change, Project, Release } from "./types.ts";
import { gitEnv, type Workspace } from "./workspace.ts";

const run = promisify(execFile);
const BRANCH = /^(feat|fix|docs|test|refactor|chore|perf|ci|build)\/[a-z0-9][a-z0-9-]{1,60}$/;
const MARKS = /claude|anthropic|co-authored-by|generated (with|by)|superpowers|chatgpt|openai|copilot|gemini/i;
const NO_HOOKS = ["-c", "core.hooksPath=/dev/null"];
const git = async (cwd: string, args: string[], env = {}) => (await run("git", [...NO_HOOKS, ...args], { cwd, env: { ...gitEnv, ...env }, maxBuffer: 1 << 28, timeout: 180_000 })).stdout.trim();
const remoteHead = async (cwd: string, branch: string) => (await git(cwd, ["ls-remote", "origin", `refs/heads/${branch}`])).split(/\s/)[0] || null;

export const releaseHash = (r: Pick<Release, "commit" | "base" | "branch" | "title" | "body" | "message" | "onto">) =>
  createHash("sha256").update(JSON.stringify([r.commit, r.base, r.branch, r.title, r.body, r.message ?? "", r.onto ?? ""])).digest("hex");
export function scanText(text: string): string[] {
  const found = text.split("\n").filter((l) => MARKS.test(l)).map((l) => `AI tool traces: ${redact(l.trim()).slice(0, 80)}`);
  if (redact(text) !== text) found.push("contains personal data or a network address");
  return found;
}
type Note = { branch: string; title: string; body: string; commitMessage: string };

export async function prepareRelease(o: { project: Project; ws: Workspace; changes: Change[]; note: Note; previous: Release | null; guard?: string }) {
  const { project, ws, changes, previous } = o, { repo, baseBranch } = project;
  const branch = previous?.branch ?? o.note.branch, note = o.note;
  if (!BRANCH.test(branch)) throw new Error(`The branch name doesn't match the format <type>/<area>-<desc>: ${branch}`);
  const [name, email, origin] = await Promise.all([git(repo, ["config", "user.name"]), git(repo, ["config", "user.email"]), git(repo, ["remote", "get-url", "origin"])]);
  const who = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };
  const clone = join(ws.dir, "release"); rmSync(clone, { recursive: true, force: true });
  await git(ws.dir, ["clone", "-q", "--no-checkout", "--shared", repo, clone]);
  await git(clone, ["remote", "set-url", "origin", origin]);
  // CEO อาจเลือก push เองแต่ยังไม่ได้ push จึงดูของจริงบน GitHub
  const onto = previous ? await remoteHead(clone, branch) : null;
  if (onto && onto !== previous!.commit) throw new Error(`branch ${branch} on GitHub has commits the company didn't make, so they won't be overwritten`);
  await git(clone, ["fetch", "-q", "origin", `+refs/heads/${baseBranch}:refs/remotes/origin/${baseBranch}`, ...(onto ? [`+refs/heads/${branch}:refs/remotes/origin/${branch}`] : [])]);
  const head = await git(clone, ["rev-parse", `origin/${baseBranch}`]);
  await git(clone, ["checkout", "-q", "--detach", ws.baseCommit]);
  for (const c of changes) {
    const to = join(clone, c.path);
    if (c.kind === "deleted") rmSync(to, { force: true }); else { mkdirSync(dirname(to), { recursive: true }); cpSync(join(ws.work, c.path), to); }
  }
  await git(clone, ["add", "-A", "-f", "--", ...changes.map((c) => c.path)]);
  await git(clone, ["commit", "-q", "-m", note.commitMessage], who);
  let commit = await git(clone, ["rev-parse", "HEAD"]);
  const moved = head !== ws.baseCommit;
  if (moved) {
    await git(clone, ["checkout", "-q", "--detach", head]);
    try { await git(clone, ["cherry-pick", commit], who); }
    catch { await git(clone, ["cherry-pick", "--abort"]).catch(() => {}); throw new Error(`This task conflicts with the latest ${baseBranch} and must be sent back for changes`); }
    commit = await git(clone, ["rev-parse", "HEAD"]);
  }
  if (onto) { // ต่อจาก commit ที่ push แล้ว จึงไม่ต้อง force push
    const pushed = onto;
    const contains = await git(clone, ["merge-base", "--is-ancestor", head, pushed]).then(() => true, () => false);
    commit = await git(clone, ["commit-tree", `${commit}^{tree}`, "-p", pushed, ...(contains ? [] : ["-p", head]), "-m", note.commitMessage], who);
    await git(clone, ["checkout", "-q", "--detach", commit]);
  }

  const range = [commit, "--not", "--remotes"];
  const tool = async (label: string, bin: string, args: string[]) => {
    try { await run(bin, args, { cwd: clone, env: gitEnv, maxBuffer: 1 << 26, timeout: 180_000 }); return { name: label, ok: true, detail: "Passed" }; }
    catch (e: any) { return { name: label, ok: false, detail: String(e.stdout || e.stderr || e.message).trim().slice(-600) }; }
  };
  const guard = o.guard ?? join(repo, ".git/hooks/pr-guard/pr_guard.py");
  const patch = await git(clone, ["diff", "--text", "--no-ext-diff", "--no-textconv", `${head}..${commit}`]);
  const added = patch.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)).join("\n");
  const log = await git(clone, ["log", "--format=%an <%ae>|%cn <%ce>%n%B", ...range]);
  const authors = await git(clone, ["log", "--format=%an <%ae>%n%cn <%ce>", ...range]);
  const messages = await git(clone, ["log", "--format=%B", ...range]);
  const own = [...scanText(added), ...scanText([messages, branch, note.title, note.body, ...changes.map((c) => c.path)].join("\n"))];
  const author = `${name} <${email}>`, wrong = authors.split("\n").filter((a) => a !== author);
  const files = (await git(clone, ["diff", "--name-only", "-z", `${head}..${commit}`])).split("\0").filter(Boolean);
  const extra = files.filter((f) => !changes.some((c) => c.path === f));
  const scans = [
    ...(project.teamGuard === false ? [] : [existsSync(guard) ? await tool("Team PR guard", "python3", [guard, ...range]) : { name: "Team PR guard", ok: false, detail: `File not found: ${guard}` }]),
    await tool("Gitleaks", "gitleaks", ["git", "--no-banner", "--redact", `--log-opts=--text ${range.join(" ")}`, clone]),
    { name: "Company rules", ok: own.length === 0, detail: own.join("\n") || "No AI tool traces or personal data found" },
    { name: "Committer identity", ok: wrong.length === 0 && !/co-authored-by/i.test(log), detail: author },
    { name: "Files match the reviewed version", ok: extra.length === 0, detail: extra.join(", ") || `${files.length} files` },
  ];
  const draft = { commit, base: head, branch, title: note.title, body: note.body, message: note.commitMessage, onto };
  const release: Release = { ...draft, hash: releaseHash(draft), author, scans };
  return { release, clone, moved };
}

/** คำสั่งตายตัว: push branch ของงานและเปิด PR ไม่ force ไม่ merge */
export async function publishRelease(o: { project: Project; clone: string; release: Release; approvedHash: string; gh?: string; prUrl?: string | null }): Promise<string> {
  const { project, clone, release: r } = o;
  if (releaseHash(r) !== o.approvedHash || r.hash !== o.approvedHash) throw new Error("The content changed after approval, so approval is needed again");
  if (!BRANCH.test(r.branch) || [project.baseBranch, "main", "master", "develop"].includes(r.branch)) throw new Error(`Pushing is not allowed to branch ${r.branch}`);
  const failed = r.scans.filter((s) => !s.ok);
  if (failed.length || !r.scans.length) throw new Error(`Pre-delivery checks failed: ${failed.map((s) => s.name).join(", ")}`);
  const origin = await git(project.repo, ["remote", "get-url", "origin"]);
  if (await git(clone, ["remote", "get-url", "origin"]) !== origin) throw new Error("The destination doesn't match the registered repo");
  await git(clone, ["cat-file", "-e", `${r.commit}^{commit}`]);
  const there = await remoteHead(clone, r.branch);
  if (there && there !== r.commit && there !== r.onto) throw new Error(`Branch ${r.branch} already exists on GitHub and isn't the version this task builds on, so it won't be overwritten`);
  await git(clone, ["push", "origin", `${r.commit}:refs/heads/${r.branch}`]);
  if (o.prUrl) return o.prUrl;
  const slug = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(origin)?.[1];
  const { stdout } = await run(o.gh ?? "gh", ["pr", "create", ...(slug ? ["--repo", slug] : []), "--base", project.baseBranch, "--head", r.branch, "--title", r.title, "--body", r.body], { cwd: clone, timeout: 90_000, env: { ...process.env, GH_PROMPT_DISABLED: "1" } });
  const url = /https:\/\/\S+\/pull\/\d+/.exec(stdout)?.[0];
  if (!url) throw new Error("The push succeeded, but no PR address was returned");
  return url;
}

export async function readPr(project: Project, ref: string, gh = "gh"): Promise<{ state: "open" | "merged" | "closed"; url: string; failed: string[]; pending: number; review: string }> {
  const origin = await git(project.repo, ["remote", "get-url", "origin"]);
  const slug = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(origin)?.[1] ?? "";
  const { stdout } = await run(gh, ["pr", "view", ref, "--repo", slug, "--json", "state,url,statusCheckRollup,reviewDecision"], { timeout: 60_000, env: { ...process.env, GH_PROMPT_DISABLED: "1" } });
  const d = JSON.parse(stdout), checks: any[] = d.statusCheckRollup ?? [];
  const bad = (c: any) => ["FAILURE", "TIMED_OUT", "ERROR", "CANCELLED", "ACTION_REQUIRED"].includes(c.conclusion ?? c.state);
  return { state: d.state.toLowerCase(), url: d.url, failed: checks.filter(bad).map((c) => c.name ?? c.context), pending: checks.filter((c) => !bad(c) && (c.status ? c.status !== "COMPLETED" : c.state === "PENDING")).length, review: d.reviewDecision ?? "" };
}
