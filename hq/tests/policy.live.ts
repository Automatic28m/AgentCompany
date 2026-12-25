import assert from "node:assert/strict";
import { test } from "node:test";
import { selfTest } from "../server/selftest.ts";
import { liveProject } from "./helpers.ts";

test("Agent จริงถูกกันจากไฟล์นอกสำเนางานและเครือข่าย", { timeout: 120_000 }, async (t) => {
  const p = liveProject(); if (!p) return t.skip("No project is registered");
  const r = await selfTest({ workspaces: new URL("../../workspaces", import.meta.url).pathname, protect: [p.root] });
  console.log(r.result); assert.equal(r.ok, true, r.ok ? "" : r.reason);
});
