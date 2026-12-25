import type { Access } from "./types.ts";

export function buildSettings(o: { access: Access; readable: string[]; uid: number }) {
  const shared = `/private/tmp/claude-${o.uid}/s`;
  return {
    sandbox: {
      enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false, autoAllowBashIfSandboxed: true,
      filesystem: { denyRead: ["/Users", "/Volumes", shared], allowRead: o.readable, denyWrite: [shared] },
      network: { allowedDomains: [] as string[], strictAllowlist: true },
    },
  };
}
const TOOLS: Record<Access, string> = { none: "", read: "Read,Glob,Grep", write: "Bash,Read,Edit,Write,Glob,Grep", web: "WebSearch,WebFetch" };

export function buildArgs(o: { access: Access; model: string; settingsFile: string; sessionId: string; resume: boolean; schema: object }): string[] {
  return ["-p", "--restricted", "--safe-mode", "--strict-mcp-config", "--settings", o.settingsFile, "--permission-mode", "acceptEdits", "--permission-prompts", "none",
    "--output-format", "stream-json", "--verbose", "--model", o.model, "--tools", TOOLS[o.access], ...(o.access === "web" ? ["--allowedTools", TOOLS.web] : []),
    "--json-schema", JSON.stringify(o.schema), o.resume ? "--resume" : "--session-id", o.sessionId];
}
const KEEP = ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "TMPDIR"];
export const buildEnv = (parent: Record<string, string | undefined>): Record<string, string> => Object.fromEntries(KEEP.flatMap((k) => (parent[k] ? [[k, parent[k]!]] : [])));
