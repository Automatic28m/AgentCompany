// รันตัวตรวจทั้งหมดของโปรเจกต์จริงในกรอบป้องกัน โดยไม่แก้ไฟล์ใด ไม่ใช้โควตา: node --test tests/checks.live.ts
import assert from "node:assert/strict";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { prepareEnv, runChecks } from "../server/checks.ts";
import { createWorkspace, removeWorkspace } from "../server/workspace.ts";
import { liveProject } from "./helpers.ts";

test("ตัวตรวจของโปรเจกต์รันได้ในกรอบป้องกัน", { timeout: 10 * 60_000 }, async (t) => {
  const root = new URL("../..", import.meta.url).pathname.replace(/\/$/, ""), project = liveProject(); if (!project) return t.skip("No project is registered");
  const at = join(root, "workspaces/_checks"), log = (s: string) => console.log(s); mkdirSync(join(root, "workspaces/_env"), { recursive: true }); mkdirSync(at, { recursive: true });
  const ws = createWorkspace({ project, repo: project.repo, ref: project.baseBranch, taskId: "probe", brief: "", root: at });
  try {
    const envs = await prepareEnv({ checks: project.checks, base: ws.base, envRoot: realpathSync(join(root, "workspaces/_env")), log });
    const r = await runChecks({ checks: project.checks, before: ws.base, after: () => {}, scratch: realpathSync(ws.dir), envs, cache: { get: () => null, set: () => {} }, baseKey: "live", log });
    for (const c of r) console.log(c.name, c.skipped ? "Skipped" : c.ok, "|", c.before, "|", c.after, c.skipped ? c.detail.slice(-400) : "");
    assert.ok(r.every((c) => c.ok));
  } finally { removeWorkspace(at, "probe"); }
});
