import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { keepAwake, type AgentSpec } from "./company.ts";
import { buildArgs, buildEnv, buildSettings } from "./policy.ts";
import type { JobRun } from "./queue.ts";
import { startRun, type Run } from "./runner.ts";
import type { Store } from "./store.ts";

/** เปิด Claude Code หนึ่งโปรแกรมตามสิทธิ์ของงาน ไฟล์ค่าตั้งอยู่นอกพื้นที่ที่ Agent เข้าถึงได้ */
export function createAgent(store: Store, data: string) {
  return (s: AgentSpec): JobRun => {
    const { job } = s, dir = join(data, "runs"), settingsFile = join(dir, `${job.id}.json`); mkdirSync(dir, { recursive: true });
    writeFileSync(settingsFile, JSON.stringify(buildSettings({ access: s.access, readable: s.readable, uid: process.getuid!() })));
    const where = { projectId: job.projectId, taskId: job.taskId, employeeId: job.employeeId };
    let stopped = false, live: Run;
    const go = (sessionId: string, resume: boolean, prompt: string) => {
      live = startRun({
        args: buildArgs({ access: s.access, model: s.model, settingsFile, sessionId, resume, schema: s.schema }),
        env: { ...buildEnv(process.env), ...(s.path ? { PATH: `${s.path}:${process.env.PATH}`, PYTHONDONTWRITEBYTECODE: "1", OMP_NUM_THREADS: "2" } : {}) },
        cwd: s.cwd, prompt, timeoutMs: s.timeoutMs, onEvent: (e) => store.append({ ...where, ...e }), onQuota: (q) => store.setMeta("quota", q),
      });
      store.setMeta("live", { pid: live.pid, sessionId }); keepAwake(live.pid);
      return live.done;
    };
    const done = go(job.sessionId, job.resume, s.prompt).then((r) => {
      if (r.outcome === "error" && job.resume && !stopped && /no conversation found|session/i.test(r.text)) { // ถูกหยุดก่อนเริ่มบทสนทนา
        const sessionId = crypto.randomUUID(); store.put("jobs", { ...store.get("jobs", job.id)!, sessionId });
        return go(sessionId, false, `${s.prompt}\nRead _company/TASK.md and _company/HANDOFF.md if they exist.`);
      }
      return r;
    }).finally(() => { store.setMeta("live", null); rmSync(settingsFile, { force: true }); });
    return { done, stop: async () => { stopped = true; await live.stop(); } };
  };
}
