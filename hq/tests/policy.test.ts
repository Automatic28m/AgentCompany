import assert from "node:assert/strict";
import { test } from "node:test";
import { buildArgs, buildEnv, buildSettings } from "../server/policy.ts";

test("ไม่ส่งต่อ API key และโทเคน", () => assert.deepEqual(Object.keys(buildEnv({ PATH: "p", HOME: "h", ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "k", GH_TOKEN: "g", SSH_AUTH_SOCK: "s", CLAUDE_CODE_USE_BEDROCK: "1" })).sort(), ["HOME", "PATH"]));
test("ค่าตั้งปิดทั้งเครื่องและเปิดเฉพาะสำเนางาน", () => {
  const s = buildSettings({ access: "write", readable: ["/w/work", "/w/env"], uid: 501 }) as any;
  assert.deepEqual(s.sandbox.filesystem, { denyRead: ["/Users", "/Volumes", "/private/tmp/claude-501/s"], allowRead: ["/w/work", "/w/env"], denyWrite: ["/private/tmp/claude-501/s"] });
  assert.equal(s.sandbox.failIfUnavailable, true); assert.equal(s.sandbox.allowUnsandboxedCommands, false); assert.deepEqual(s.sandbox.network, { allowedDomains: [], strictAllowlist: true });
});
test("เครื่องมือเป็นไปตามสิทธิ์", () => {
  const tools = (access: "none" | "read" | "write" | "web") => { const a = buildArgs({ access, model: "m", settingsFile: "s", sessionId: "i", resume: false, schema: {} }); return a[a.indexOf("--tools") + 1]; };
  assert.equal(tools("read"), "Read,Glob,Grep"); assert.equal(tools("none"), ""); assert.equal(tools("web"), "WebSearch,WebFetch"); assert.match(tools("write")!, /Bash/);
  const a = buildArgs({ access: "read", model: "m", settingsFile: "s", sessionId: "i", resume: true, schema: {} });
  for (const f of ["-p", "--restricted", "--safe-mode", "--strict-mcp-config", "--resume"]) assert.ok(a.includes(f), f);
});
