import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { parseLine, type Parsed } from "./stream.ts";
import type { Outcome, Quota, Tokens } from "./types.ts";

export type RunResult = { outcome: Outcome; output: unknown; text: string; usage?: Tokens };
export type Run = { pid?: number | undefined; stop(): Promise<void>; done: Promise<RunResult> };
export const killGroup = (pid: number | undefined, signal: NodeJS.Signals) => { try { if (pid) process.kill(-pid, signal); } catch { /* จบไปแล้ว */ } };

export function startRun(o: {
  bin?: string; args: string[]; env: Record<string, string>; cwd: string; prompt: string; timeoutMs: number;
  onEvent: (e: Parsed["events"][number]) => void; onQuota: (q: Quota) => void; onLine?: (line: string) => void;
}): Run {
  const child = spawn(o.bin ?? "claude", o.args, { cwd: o.cwd, env: o.env as NodeJS.ProcessEnv, detached: true, stdio: ["pipe", "pipe", "pipe"] });
  let forced: Outcome | null = null, result: Parsed["result"], stderr = "", spawnError = "";
  let hardKill: NodeJS.Timeout | undefined;
  const end = (why: Outcome) => {
    forced ??= why; killGroup(child.pid, "SIGTERM");
    hardKill ??= setTimeout(() => killGroup(child.pid, "SIGKILL"), 3000);
  };
  const timer = setTimeout(() => end("timeout"), o.timeoutMs);
  child.stdin.on("error", () => {}); child.stdin.end(o.prompt);
  child.stderr.on("data", (d) => { stderr = (stderr + d).slice(-2000); });
  createInterface({ input: child.stdout }).on("line", (line) => {
    o.onLine?.(line);
    const p = parseLine(line, o.cwd);
    p.events.forEach(o.onEvent);
    if (p.quota) { o.onQuota(p.quota); if (p.quota.usingOverage) end("usage_limit"); }
    if (p.result) result = p.result;
  });
  const done = new Promise<RunResult>((resolve) => {
    let finished = false;
    const finish = (code: number | null) => {
      if (finished) return; finished = true;
      clearTimeout(timer); clearTimeout(hardKill); killGroup(child.pid, "SIGKILL");
      const text = spawnError || result?.text || stderr.trim() || (code ? `The program exited with code ${code}` : "");
      const failed = !!spawnError || code !== 0 || !result || result.isError;
      const outcome: Outcome = forced ?? (!failed ? "completed" : /\/login|oauth|authenticat|not logged in|401/i.test(text) ? "auth" : /usage limit|limit reached|hit your|rate.?limit|out of .*usage/i.test(text) ? "usage_limit" : "error");
      resolve({ outcome, output: result?.output ?? null, text, ...(result?.usage ? { usage: result.usage } : {}) });
    };
    child.on("error", (e: NodeJS.ErrnoException) => { spawnError = e.code === "ENOENT" ? `Could not find ${o.bin ?? "claude"} or the working folder` : e.message; finish(1); });
    child.on("close", finish);
    child.on("exit", (code) => { killGroup(child.pid, "SIGTERM"); setTimeout(() => finish(code), 1000).unref(); });
  });
  return { pid: child.pid, done, stop: async () => { end("stopped"); await done; } };
}
