import type { Employee } from "../server/types.ts";
export type Metric = "work" | "quality" | "thrift";
export const METRICS: Record<Metric, { name: string; hint: string }> = {
  work: { name: "Output", hint: "Completed runs. More runs rank higher." },
  quality: { name: "Quality", hint: "Share of work passed by QA. Ranks only people whose work was reviewed." },
  thrift: { name: "Efficiency", hint: "Average quota per run. Lower ranks higher." },
};
const pct = (n: number) => `${Math.round(n * 100)}%`;
function score(e: Employee, m: Metric): { value: number | null; text: string } {
  const { runs, passed, rejected, quota } = e.stats, checked = passed + rejected;
  if (m === "quality") return checked ? { value: passed / checked, text: `Passed ${pct(passed / checked)} of ${checked} Task` } : { value: null, text: "No reviewed work yet" };
  if (!runs) return { value: null, text: "Hasn't worked yet" };
  if (m === "work") return { value: runs, text: `${runs} ${runs === 1 ? "run" : "runs"} completed` };
  const each = quota / runs; return { value: -each, text: each < 0.005 ? "under 1% per run" : `${(each * 100).toFixed(1)}% per run` };
}
export type Ranked = { employee: Employee; rank: number | null; value: number | null; text: string };
/** ผู้ที่ยังไม่มีข้อมูลไม่ได้อันดับและอยู่ท้ายรายการ คะแนนเท่ากันได้อันดับเดียวกัน */
export function rankEmployees(list: Employee[], m: Metric): Ranked[] {
  const all = list.map((employee) => ({ employee, ...score(employee, m) }));
  return all.map((x) => ({ ...x, rank: x.value === null ? null : 1 + all.filter((y) => y.value !== null && y.value > x.value!).length })).sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
}
