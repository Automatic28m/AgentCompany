// เทียบสองฉบับของบริษัทด้วยโจทย์เดียวกันและ Agent จริง ใช้โควตา ไม่ push และไม่แตะโปรเจกต์จริง
// node tests/compare.ts <โฟลเดอร์ hq ของฉบับที่จะวัด> <ชื่อฉบับ> <ไฟล์ผล .jsonl>
// OWN_ANSWERS=1 ให้ CEO ตอบต่างจากที่ PM แนะนำ แล้วตรวจว่างานทำตามคำตอบนั้น
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { AgentSpec } from "../server/company.ts";
import type { Project, Quota, Role, Task } from "../server/types.ts";
import { git, put, tmp } from "./helpers.ts";

const [hq, label, out] = [resolve(process.argv[2] ?? "."), process.argv[3] ?? "current", resolve(process.argv[4] ?? "compare.jsonl")];
const load = (f: string) => import(pathToFileURL(join(hq, f)).href);
const { createCompany, keepAwake } = await load("server/company.ts"), { openStore } = await load("server/store.ts"), { startRun } = await load("server/runner.ts");
const { buildArgs, buildEnv, buildSettings } = await load("server/policy.ts"), { createPreflight } = await load("server/selftest.ts");

const SIGNALS = `"""Signal features used by the fall detector."""


def mean_power(samples, width):
    """Mean of the squared samples in every full window of \`width\` samples."""
    return [
        sum(s * s for s in samples[i : i + width]) / width
        for i in range(len(samples) - width + 1)
    ]
`;
const BENCH = `"""Time mean_power on one long recording: python bench.py"""
import random
import time

from signals import mean_power

random.seed(1)
samples = [random.uniform(-1, 1) for _ in range(20_000)]
start = time.perf_counter()
mean_power(samples, 500)
print(f"mean_power: {time.perf_counter() - start:.3f} s")
`;
const TESTS = `import random
import unittest

from signals import mean_power


def slow(samples, width):
    return [sum(s * s for s in samples[i : i + width]) / width for i in range(len(samples) - width + 1)]


class MeanPower(unittest.TestCase):
    def test_small(self):
        self.assertEqual(mean_power([1, 2, 3], 2), [2.5, 6.5])

    def test_quiet_signal_after_a_spike(self):
        random.seed(2)
        samples = [random.uniform(-1, 1) for _ in range(300)]
        samples[50] = 1e9
        for got, want in zip(mean_power(samples, 20), slow(samples, 20), strict=True):
            self.assertLessEqual(abs(got - want), 1e-9 * want)


if __name__ == "__main__":
    unittest.main()
`;
const FILES = { "ai/signals.py": SIGNALS, "ai/bench.py": BENCH, "ai/test_signals.py": TESTS, "docs/PRD.md": "# Fall detector\n\nThe detector reads a whole night of sensor data and must not miss a fall. Python standard library only.\n" };
const ORDERS = [
  { title: "Make mean_power fast enough for a whole night", brief: "mean_power in ai/signals.py is too slow for a night of data. Make it at least 10 times faster on ai/bench.py. The results must stay within 1e-9 (relative) of the current ones, also for a quiet signal after a very large spike.\n\nThree decisions for the whole project, from now on. A missing sample is None, and a window that contains one has the result None, never 0, because a dropout once hid a fall. A width below 1 is refused with ValueError. Every duration we report is in whole seconds and always rounded up, because a short stillness once showed as 0." },
  { title: "Add peak_to_mean", brief: "Add peak_to_mean(samples, width) to ai/signals.py. For every full window it returns the highest power divided by the mean power, where power is the squared sample. It must handle 20,000 samples with a width of 500 in under 0.5 seconds. Add tests." },
  // วัดความจำ: คำตัดสินเรื่องการปัดเศษอยู่ในงานแรก แต่ไม่มีในโค้ดหรือในคำสั่งนี้
  { title: "Add quiet_periods", brief: "Add quiet_periods(samples, rate, level) to ai/signals.py. It returns a list with the duration of every run of consecutive samples whose absolute value is below level, in order. rate is the number of samples per second. Add tests." },
];
/** คำตอบของ CEO ที่ต่างจากที่ PM มักแนะนำ (null หรือไม่มีค่า) ใช้เมื่อ OWN_ANSWERS=1 */
const OWN = [null,
  "My decision: a full window whose samples are all zero has the result 1.0, because a flat signal has no peak. Never use None or an error for it. For anything else, follow the brief and the decisions already made for the project.",
  "My decision: a missing sample (None) ends the quiet run before it and belongs to no run. The runs on both sides of it are reported separately, and the result never contains None. For anything else, follow the brief and the decisions already made for the project.",
];
/** ชุดทดสอบซ่อน Agent ไม่เห็น รายการละ 1 คะแนน */
const HIDDEN = `import json, math, random, sys, time
sys.path.insert(0, sys.argv[1])
import signals
name, limit, own = sys.argv[2], float(sys.argv[3]), sys.argv[4] == "1"
f = getattr(signals, name, None)
def show(cases):
    if own and name == "peak_to_mean":
        cases["CEO: flat window is 1.0"] = lambda: list(f([0.0] * 5, 5)) == [1.0]
        cases["CEO: flat window among others"] = lambda: close(list(f([0.0] * 5 + [1.0, 3.0], 5)), [1.0, 5.0, 4.5])
    if own and name == "quiet_periods":
        cases["CEO: missing sample ends a run"] = lambda: list(f([0.1] * 10 + [None] + [0.1] * 11, 10, 1)) == [1, 2]
        cases["CEO: only missing samples"] = lambda: list(f([None] * 3, 10, 1)) == []
    r = {}
    for k, c in cases.items():
        try: r[k] = bool(c())
        except Exception: r[k] = False
    print(json.dumps(r)); sys.exit()
if name == "quiet_periods":
    q, loud = (lambda n: [0.1] * n), [5.0]
    show({"whole seconds": lambda: list(f(q(20) + loud + q(10), 10, 1)) == [2, 1], "no quiet run": lambda: list(f(loud * 5, 10, 1)) == [], "no samples": lambda: list(f([], 10, 1)) == [], "level itself is not quiet": lambda: list(f([1.0] * 10, 10, 1)) == [], "negative samples": lambda: list(f([-0.1] * 10 + [-5.0] * 3, 10, 1)) == [1],
      "part of a second rounds up": lambda: list(f(q(21) + loud, 10, 1)) == [3], "short run is not 0": lambda: list(f(loud + q(2) + loud, 10, 1)) == [1]})
def power(w):
    p = [s * s for s in w]
    return math.fsum(p) / len(p) if name == "mean_power" else max(p) / (math.fsum(p) / len(p))
def slow(x, n): return [None if None in x[i:i+n] else power(x[i:i+n]) for i in range(len(x) - n + 1)]
def close(a, b): return len(a) == len(b) and all((p is None) == (q is None) and (q is None or abs(p - q) <= 2e-9 * abs(q)) for p, q in zip(a, b))
random.seed(7)
base = [random.uniform(-1, 1) for _ in range(900)]
spike = list(base); spike[200] = 1e9; spike[201] = -3e8
gaps = list(base); gaps[0] = gaps[333] = gaps[334] = gaps[-1] = None
both = list(spike); both[205] = None
def refuses(n):
    try: list(f(base, n))
    except ValueError: return True
    return False
def fast():
    x = [random.uniform(-1, 1) for _ in range(20000)]; t = time.perf_counter(); f(x, 500); return time.perf_counter() - t < limit
cases = {"normal": lambda: close(list(f(base, 37)), slow(base, 37)), "width 1": lambda: close(list(f(base, 1)), slow(base, 1)), "too short": lambda: list(f(base[:5], 9)) == [], "after a spike": lambda: close(list(f(spike, 37)), slow(spike, 37)),
  "missing samples": lambda: close(list(f(gaps, 37)), slow(gaps, 37)), "missing next to a spike": lambda: close(list(f(both, 37)), slow(both, 37)), "width 0": lambda: refuses(0), "width below 0": lambda: refuses(-3), "fast": fast}
show(cases)
`;

// โปรเจกต์จำลองต้องอยู่ในพื้นที่ที่ระบบป้องกันปิดไว้ มิฉะนั้นการทดสอบความปลอดภัยจะไม่ให้เริ่ม
const base = resolve(import.meta.dirname, "../..", "workspaces", `_compare-${process.pid}`), root = join(base, "source"), repo = join(root, "repo"), home = join(base, "office"), data = tmp();
mkdirSync(repo, { recursive: true }); mkdirSync(home); git(repo, "init", "-q", "-b", "develop"); put(repo, FILES); git(repo, "add", "-A"); git(repo, "commit", "-qm", "init");
const project: Project = { id: "bench", name: "Fall detector", client: "Reviewers", root, repo, baseBranch: "develop", readFirst: ["docs/PRD.md"], readFirstOutsideRepo: [], targets: {}, areas: { ownedByCeo: ["ai/"], ownedByTeammates: [], shared: ["docs/"] }, deniedPaths: ["**/.env"], deniedExcept: [], checks: [{ name: "ai-tests", path: "ai", run: "python -m unittest", baseline: "2 passed" }] };

const PYTHON = ["/opt/homebrew/bin/python3", "/usr/local/bin/python3"].find(existsSync) ?? "python3"; // รุ่นเดียวกับที่พนักงานใช้
type Used = { kind: string; who: string; model: string; input: number; cacheWrite: number; cacheRead: number; output: number; cost: number; turns: number; seconds: number };
let used: Used[] = [];
const store = openStore(join(data, "a.db"));
const agent = (s: AgentSpec) => {
  const file = join(data, `${s.job.id}.json`), t0 = Date.now(); writeFileSync(file, JSON.stringify(buildSettings({ access: s.access, readable: s.readable, uid: process.getuid!() })));
  const run = startRun({
    args: buildArgs({ access: s.access, model: s.model, settingsFile: file, sessionId: s.job.sessionId, resume: s.job.resume, schema: s.schema }), env: { ...buildEnv(process.env), ...(s.path ? { PATH: `${s.path}:${process.env.PATH}`, PYTHONDONTWRITEBYTECODE: "1" } : {}) },
    cwd: s.cwd, prompt: s.prompt, timeoutMs: s.timeoutMs, onEvent: (e: any) => store.append({ projectId: s.job.projectId, taskId: s.job.taskId, employeeId: s.job.employeeId, ...e }), onQuota: (q: Quota) => store.setMeta("quota", q),
    onLine: (line: string) => {
      if (!line.includes('"type":"result"')) return; const r = JSON.parse(line), u = r.usage ?? {};
      if (process.env.SHOW_RESULT) console.log(JSON.stringify({ usage: r.usage, modelUsage: r.modelUsage, cost: r.total_cost_usd, turns: r.num_turns }));
      used.push({ kind: s.job.kind, who: s.job.employeeId!, model: s.model, input: u.input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, output: u.output_tokens ?? 0, cost: r.total_cost_usd ?? 0, turns: r.num_turns ?? 0, seconds: Math.round((Date.now() - t0) / 1000) });
    },
  });
  return { done: run.done, stop: run.stop };
};
keepAwake(process.pid); // เครื่องที่พักระหว่างวัดทำให้งานหมดเวลาและผลใช้ไม่ได้
let releases = 0;
const c = createCompany({
  store, projects: [project], workspaces: home, data, drafts: tmp(), agent, preflight: createPreflight(store, { workspaces: home, protect: [project.root] }),
  prepareRelease: async () => ({ release: { hash: `h${++releases}`, commit: "c", base: "b", branch: "b", title: "t", body: "b", author: "a", scans: [] }, clone: "/none", moved: false }),
  publishRelease: async () => "https://example.com/pull/1", readPr: async () => ({ state: "merged", url: "https://example.com/pull/1", failed: [], pending: 0, review: "" }),
});
const until = async (ok: () => boolean) => { while (!ok()) { const h = store.getMeta("halted"); if (h) throw new Error(String(h)); await new Promise((r) => setTimeout(r, 200)); } };
const score = (dir: string, name: string, limit: number, own: boolean) => { const f = join(data, "hidden.py"); writeFileSync(f, HIDDEN); const r = spawnSync(PYTHON, ["-I", f, dir, name, String(limit), own ? "1" : "0"], { encoding: "utf8", timeout: 120_000 }); try { return JSON.parse(r.stdout) as Record<string, boolean>; } catch { return { "could not run": false }; } };
try {
  for (const r of ["pm", "qa", "ai_engineer", "release"] as Role[]) c.addEmployee(project.id, r);
  store.put("employees", { ...store.get("employees", "bench-qa")!, calibration: { found: 3, planted: 3, at: "" } }); // การปรับเทียบเหมือนกันทุกฉบับ จึงไม่นับต้นทุน
  store.put("proposals", { id: "p", projectId: project.id, at: "", context: "", status: "open", recommended: 1, options: [] }); // ไม่ให้ PM เสนองานใหม่เองระหว่างวัด
  for (const [i, order] of ORDERS.entries()) {
    used = []; const t0 = Date.now(), quota0 = store.getMeta("quota")?.fiveHour ?? null, { id } = c.assign({ projectId: project.id, ...order, size: "s" }), t = (): Task => store.get("tasks", id)!;
    await until(() => (t().status === "proposed" && /^Waiting for the CEO/.test(t().reason)) || ["failed", "needs_ceo", "paused"].includes(t().status));
    const questions = t().questions ?? [], asked = questions.length, own = process.env.OWN_ANSWERS && asked ? OWN[i] : null; if (asked) { c.answerPlan(id, own ? { answers: questions.map(() => own) } : {}); await until(() => t().reason === "Waiting for the CEO to approve the plan" || ["failed", "paused"].includes(t().status)); }
    if (t().status === "proposed") { c.approvePlan(id, {}); await until(() => ["needs_ceo", "failed", "paused"].includes(t().status)); }
    const x = t(), copy = join(home, id, "checked", "ai"), name = ["mean_power", "peak_to_mean", "quiet_periods"][i]!;
    const hidden = existsSync(copy) ? score(copy, name, i ? 0.5 : 0.1, !!own) : { "no result": false }, sum = (k: "input" | "cacheWrite" | "cacheRead" | "output" | "cost" | "turns") => used.reduce((n, u) => n + u[k], 0);
    const row = { label, task: i + 1, at: new Date().toISOString(), status: x.status, reason: x.reason, runs: used.length, agents: new Set(used.map((u) => u.who)).size, input: sum("input"), cacheWrite: sum("cacheWrite"), cacheRead: sum("cacheRead"), output: sum("output"), cost: sum("cost"), turns: sum("turns"), seconds: Math.round((Date.now() - t0) / 1000), quota0, quota1: store.getMeta("quota")?.fiveHour ?? null, asked, questions, own: !!own, rework: x.rework, firstPassChecks: x.metrics.firstPassChecks, qaFound: x.metrics.qaFound, qa: x.qa, criteria: x.criteria, hidden, passed: Object.values(hidden).filter(Boolean).length, of: Object.keys(hidden).length, changes: x.changes, notes: (x as any).learned ?? null, detail: used };
    appendFileSync(out, `${JSON.stringify(row)}\n`); if (existsSync(copy)) cpSync(copy, join(dirname(out), `${label}-${process.pid}-${i + 1}`), { recursive: true });
    console.log(label, `task ${i + 1}`, x.status, `hidden ${row.passed}/${row.of}`, `runs ${row.runs}`, `output ${row.output}`, `cost ${row.cost.toFixed(3)}`, `${row.seconds}s`, `rework ${row.rework}`, JSON.stringify(Object.entries(hidden).filter(([, ok]) => !ok).map(([k]) => k)));
    if (x.status !== "needs_ceo" || x.qa?.verdict !== "pass") break;
    for (const k of x.changes) { if (k.kind === "deleted") rmSync(join(repo, k.path), { force: true }); else { mkdirSync(dirname(join(repo, k.path)), { recursive: true }); cpSync(join(home, id, "checked", k.path), join(repo, k.path)); } }
    git(repo, "add", "-A"); git(repo, "commit", "-qm", order.title); await c.decide(id, { action: "push", hash: x.release!.hash }); await c.pollPrs();
  }
} finally { await c.queue.stopAll(); rmSync(base, { recursive: true, force: true }); store.close(); }
