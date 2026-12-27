import type { Access, JobKind, Role } from "./types.ts";

export const MODELS: Record<string, string> = { "claude-opus-5-6": "Opus 5.6", "claude-sonnet-5-6": "Sonnet 5.6", "claude-haiku-5-5": "Haiku 5.5" };
type Info = { title: string; name: string; major: string; model: string; writes: "none" | "code" | "drafts"; duty: string };
const O = "claude-opus-5-6", S = "claude-sonnet-5-6", H = "claude-haiku-5-5";
export const ROLES: Record<Role, Info> = {
  hr: { title: "HR", name: "Charlotte Hughes", major: "Human Resources", model: S, writes: "none", duty: "Analyses the work and proposes hires" },
  secretary: { title: "Secretary", name: "Eleanor Clarke", major: "Office Administration", model: H, writes: "none", duty: "Summarises meetings and the decisions the CEO needs to make" },
  pm: { title: "Project Manager", name: "Oliver Bennett", major: "Project Management", model: S, writes: "none", duty: "Splits up work, tracks risks and proposes next steps" },
  cto: { title: "CTO", name: "Arthur Whitmore", major: "Software Architecture", model: O, writes: "none", duty: "Sets the technical approach and maintains the harness" },
  ai_engineer: { title: "AI / Signal Engineer", name: "Theo Ashworth", major: "AI and Signal Engineering", model: O, writes: "code", duty: "Builds signal processing and models (ai/)" },
  software_engineer: { title: "Software Engineer", name: "Jack Turner", major: "Software Engineering", model: O, writes: "code", duty: "Builds deployment and services (infra/)" },
  qa: { title: "QA", name: "Imogen Shaw", major: "Quality Assurance", model: S, writes: "none", duty: "Reviews work independently and can send it back" },
  release: { title: "Release Engineer", name: "Poppy Lawson", major: "Software Delivery", model: H, writes: "none", duty: "Writes the PR details" },
  research: { title: "Research", name: "Miles Harrington", major: "Research and Literature Review", model: S, writes: "none", duty: "Finds research and checks sources" },
  writer: { title: "Technical Writer", name: "Beatrice Hale", major: "Technical Writing", model: H, writes: "drafts", duty: "Prepares draft reports and slides" },
};
export const DEFAULT_AREAS: Partial<Record<Role, RegExp>> = { ai_engineer: /^ai\//, software_engineer: /^infra\// };

export const ACCESS: Record<Exclude<JobKind, "checks" | "prepare">, Access> = {
  hire: "read", calibrate: "read", plan: "read", criteria: "read", research: "web", design: "read", work: "write", qa: "read", release_note: "none",
  reply: "read", arbitrate: "read", propose: "read", ask: "read", meeting: "read", meeting_summary: "none", harness: "none", report: "read",
};

const str = { type: "string" }, bool = { type: "boolean" }, int = { type: "integer" };
const list = (items: object, maxItems?: number) => ({ type: "array", items, ...(maxItems ? { maxItems } : {}) });
const obj = (properties: Record<string, object>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const role = { type: "string", enum: Object.keys(ROLES) };
const learned = list(obj({ kind: { type: "string", enum: ["decision", "tried", "open"] }, text: str, evidence: str }), 6);
const verdict = {
  criteria: list(obj({ index: int, passed: bool, evidence: str })),
  findings: list(obj({ category: { type: "string", enum: ["logic", "tests", "security", "performance", "scope", "docs", "style"] }, file: str, line: int, text: str })),
  verdict: { type: "string", enum: ["pass", "fail"] }, summary: str,
};
const review = list(obj({ file: str, level: { type: "string", enum: ["core", "feature", "isolated"] }, why: str }));
export const SCHEMAS: Record<Exclude<JobKind, "checks" | "prepare">, object> = {
  hire: obj({ positions: list(obj({ role, reason: str, qualification: str, model: { type: "string", enum: Object.keys(MODELS) }, writable: list(str) })) }),
  calibrate: obj(verdict), qa: obj({ ...verdict, review, simpler: str }),
  plan: obj({ questions: list(obj({ question: str, why: str, recommended: str }), 5), summary: str, assignee: { type: "string", enum: ["ai_engineer", "software_engineer", "writer"] }, steps: list(obj({ title: str, detail: str }), 7), criteria: list(str, 8), research_question: str, risks: str, subtasks: list(obj({ title: str, brief: str }), 5) }),
  criteria: obj({ criteria: list(str, 8), note: str }),
  research: obj({ summary: str, sources: list(str) }), design: obj({ approach: str, concerns: str }),
  work: obj({ summary: str, remaining: list(str), message: { anyOf: [{ type: "null" }, obj({ to: role, type: { type: "string", enum: ["ask", "dispute", "blocked"] }, text: str })] }, notes: learned }),
  release_note: obj({ branch: str, title: str, body: str, commit_message: str }),
  reply: obj({ answer: str, needs_ceo: bool }), arbitrate: obj({ decision: str, escalate: bool }),
  propose: obj({ options: list(obj({ title: str, goal: str, evidence: str, reason: str, cost: str, risk: str }), 3), recommended: int }),
  ask: obj({ answer: str, references: list(str) }), meeting: obj({ opinion: str }),
  meeting_summary: obj({ decisions: list(str), conflicts: list(str), actions: list(str) }),
  report: obj({ title: str, body: str, sources: list(str) }),
  harness: obj({ worthwhile: bool, role, rule: str, reason: str }),
};
