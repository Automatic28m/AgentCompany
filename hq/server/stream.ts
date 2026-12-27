import type { EventKind, Quota, Tokens } from "./types.ts";

export type Parsed = {
  events: { kind: EventKind; text: string; data: unknown }[]; quota?: Quota; result?: { isError: boolean; text: string; output: unknown; usage?: Tokens };
};
const tokensOf = (u: any): Tokens => ({ input: Number(u.input_tokens) || 0, cacheWrite: Number(u.cache_creation_input_tokens) || 0, cacheRead: Number(u.cache_read_input_tokens) || 0, output: Number(u.output_tokens) || 0 });
const clip = (s: unknown, n = 300) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };

function describe(name: string, input: any, cwd: string): string | null {
  const file = String(input?.file_path ?? "").replace(`${cwd}/`, "");
  switch (name) {
    case "StructuredOutput": return null;
    case "Read": return `Reading ${file}`;
    case "Edit": case "Write": return `Editing ${file}`;
    case "Bash": return `Running ${clip(input?.command)}`;
    case "Glob": case "Grep": return `Searching files for ${clip(input?.pattern)}`;
    case "WebSearch": return `Searching the web for ${clip(input?.query)}`;
    case "WebFetch": return `Opening ${clip(input?.url)}`;
    default: return `Using ${name}`;
  }
}

export function parseLine(line: string, cwd: string): Parsed {
  let d: any;
  try { d = JSON.parse(line); } catch { return { events: [] }; }
  if (!d || typeof d !== "object") return { events: [] };
  const events: Parsed["events"] = [];
  const content = Array.isArray(d.message?.content) ? d.message.content : [];
  if (d.type === "assistant") for (const c of content) {
    if (c?.type === "tool_use") { const text = describe(c.name, c.input, cwd); if (text) events.push({ kind: "action", text, data: { tool: c.name } }); }
    if (c?.type === "text" && c.text?.trim()) events.push({ kind: "message", text: c.text.trim(), data: null });
    if (c?.type === "thinking" && c.thinking?.trim()) events.push({ kind: "thinking", text: c.thinking.trim(), data: null });
  }
  if (d.type === "system" && d.subtype === "permission_denied") events.push({ kind: "denied", text: `Denied: ${clip(d.message?.content ?? d.message ?? d.tool_name)}`, data: null });
  const w = d.rate_limit_info?.unifiedWindows;
  if (d.type === "rate_limit_event" && w) return {
    events, quota: {
      fiveHour: Number(w.five_hour?.utilization) || 0, sevenDay: Number(w.seven_day?.utilization) || 0,
      fiveHourResetsAt: Number(w.five_hour?.resetsAt) || 0, sevenDayResetsAt: Number(w.seven_day?.resetsAt) || 0,
      usingOverage: d.rate_limit_info.isUsingOverage === true, measuredAt: Math.floor(Date.now() / 1000),
    },
  };
  if (d.type === "result") return { events, result: { isError: d.is_error === true, text: String(d.result ?? d.errors?.join?.(" ") ?? ""), output: d.structured_output ?? null, ...(d.usage ? { usage: tokensOf(d.usage) } : {}) } };
  return { events };
}
