import type { Employee, State, Task } from "@/server/types";
import { dutyOf } from "./flow.ts";
export const STATUS: Record<Task["status"], string> = { proposed: "Awaiting plan approval", queued: "Queued", running: "In progress", checking: "Checking", needs_ceo: "Waiting for CEO", pr_open: "PR in review", done: "Done", paused: "Paused", failed: "Failed", cancelled: "Cancel" };
export const SIZE = { s: "Small", m: "Medium", l: "Large" } as const;
export const PLAN_READY = "Waiting for the CEO to approve the plan";
export const QUESTIONS = "Waiting for the CEO to answer the PM's questions";
/** งานที่ยังวางแผนไม่จบแต่รอ CEO อยู่ */
export const planWaits = (t: Task) => t.reason === PLAN_READY || t.reason === QUESTIONS;
export const statusOf = (t: Task) => (t.reason === QUESTIONS ? "Questions for you" : t.status === "proposed" && t.reason !== PLAN_READY ? "Planning" : STATUS[t.status]);
export const tone = (t: Task) => (t.status === "needs_ceo" || planWaits(t) ? "bg-warn/15 text-[#7d2c10]" : t.status === "failed" ? "bg-[#9b2f22]/15 text-[#7f2419]" : ["running", "checking"].includes(t.status) ? "bg-amber/35 text-ink" : t.status === "done" ? "bg-good/15 text-[#244729]" : "");
export const MODEL: Record<string, string> = { "claude-opus-5-6": "Opus 5.6", "claude-sonnet-5-6": "Sonnet 5.6", "claude-haiku-5-5": "Haiku 5.5" };
export const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export type Activity = "working" | "meeting" | "waiting" | "standby" | "idle";
export function activityOf(e: Employee, s: State): Activity {
  if (s.jobs.some((j) => j.employeeId === e.id && j.status === "running" && j.kind !== "meeting")) return "working";
  if (s.meetings.some((m) => m.status === "running" && m.attendees.includes(e.id))) return "meeting";
  return s.jobs.some((j) => j.employeeId === e.id && j.status === "queued") ? "waiting" : dutyOf(e.id, s) ? "standby" : "idle";
}
export const ACTIVITY: Record<Activity, string> = { working: "Working", meeting: "In a meeting", waiting: "Up next", standby: "Stand-by", idle: "Available" };
export const given = (e: { name: string }) => e.name.split(" ")[0]!;
