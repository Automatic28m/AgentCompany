import { Check, CircleAlert, Hand, Minus, Pause, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { type Phase, type PhaseState, type Short, currentOf } from "@/lib/flow";
import type { Step } from "@/server/types";
import { Markdown } from "./Markdown";

const SAY: Record<PhaseState, string> = { done: "Done", active: "In progress", you: "Waiting for you", problem: "Problem", paused: "Paused", skipped: "Skipped", todo: "Not started" };
const LOOK: Record<PhaseState, string> = { done: "bg-good text-white", active: "bg-amber text-ink ring-4 ring-amber/30", you: "bg-warn text-white ring-4 ring-warn/25", problem: "bg-[#9b2f22] text-white ring-4 ring-[#9b2f22]/20", paused: "bg-ink/55 text-white", skipped: "border border-dashed border-muted/60 text-muted", todo: "border border-muted/45 text-muted" };
const Mark = ({ state, n }: { state: PhaseState; n: number }) => { const I = ({ done: Check, you: Hand, problem: CircleAlert, paused: Pause, skipped: Minus } as Partial<Record<PhaseState, typeof Check>>)[state]; return <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums ${LOOK[state]}`}>{I ? <I size={15} strokeWidth={2.5} /> : n}</span>; };
export const stepNote = (steps: Step[] | undefined) => (steps?.length ? `${steps.filter((x) => x.done).length} of ${steps.length} steps reported done` : "");

/** แถบวงจรของงาน */
export function FlowBar({ phases, round, steps }: { phases: Phase[]; round: number; steps?: Step[] | undefined }) {
  const now = currentOf(phases);
  return (
    <section aria-label="Progress" className="card grid gap-3">
      <ol className="grid grid-cols-6">{phases.map((p, i) => <li key={p.name} aria-current={p === now ? "step" : undefined} className="relative grid justify-items-center gap-1.5 text-center">
        {i > 0 && <span aria-hidden className={`absolute top-3.5 right-1/2 -z-0 h-0.5 w-full -translate-y-1/2 ${["done", "skipped"].includes(phases[i - 1]!.state) && p.state !== "todo" ? "bg-good/60" : "bg-ink/12"}`} />}
        <span className="relative rounded-full bg-paper"><Mark state={p.state} n={i + 1} /></span><span className={`text-xs ${p === now ? "font-semibold" : "text-muted"}`}>{p.name}<span className="sr-only">: {SAY[p.state]}</span></span>
      </li>)}</ol>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><b className="font-semibold">{now.name}</b><span className="wrap-anywhere">{now.note || SAY[now.state]}</span>{round > 1 && <span className="tag bg-amber/40">Round {round}</span>}{now.name === "Build" && <span className="sub">{round > 1 ? "Fixing the points that were sent back" : stepNote(steps)}</span>}</div>
    </section>
  );
}
/** แบบย่อในรายการงาน */
export function FlowMini({ phases, round, steps }: { phases: Phase[]; round: number; steps?: Step[] | undefined }) {
  const now = currentOf(phases), extra = [now.name === "Build" && round < 2 ? stepNote(steps) : "", round > 1 ? `round ${round}` : ""].filter(Boolean).join(", ");
  return <span className="mt-2 grid gap-1"><span aria-hidden className="grid grid-cols-6 gap-1">{phases.map((p) => <span key={p.name} className={`h-1.5 rounded-full ${p.state === "skipped" ? "border border-dashed border-muted/60" : { done: "bg-good", active: "bg-amber", you: "bg-warn", problem: "bg-[#9b2f22]", paused: "bg-ink/55", todo: "bg-ink/12" }[p.state]}`} />)}</span><span className="sub">{now.name}: {now.note || SAY[now.state]}{extra && ` (${extra})`}</span></span>;
}
/** ใครทำอะไรในช่วงใด */
export function Route({ phases }: { phases: Phase[] }) {
  return <ol className="grid gap-3 @xl:grid-cols-2 @xl:gap-x-5 @4xl:grid-cols-1">{phases.map((p, i) => <li key={p.name} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2.5 text-sm"><Mark state={p.state} n={i + 1} /><div className="pt-1"><p className="font-semibold">{p.name}{p.state === "skipped" && <span className="font-normal text-muted"> · Skipped</span>}</p>{p.state === "skipped" ? <p className="sub">{p.note}</p> : <ul>{p.parts.map((x) => <li key={x.who + x.does} className="wrap-anywhere">{x.who}<span className="text-muted">: {x.does.charAt(0).toLowerCase() + x.does.slice(1)}</span></li>)}</ul>}</div></li>)}</ol>;
}
/** ขั้นตอนลงมือทำที่ติดตามได้ */
export function Checklist({ steps, working }: { steps: Step[]; working: boolean }) {
  const at = working ? steps.findIndex((x) => !x.done) : -1;
  return <ol className="grid gap-2.5 text-sm">{steps.map((x, i) => <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2.5"><Mark state={x.done ? "done" : i === at ? "active" : "todo"} n={i + 1} /><div className="pt-1"><Markdown className="font-medium">{x.title}</Markdown><span className="sr-only">{x.done ? "Reported done" : i === at ? "In progress" : "Not reported yet"}</span>{x.detail && <Markdown className="text-muted">{x.detail}</Markdown>}</div></li>)}</ol>;
}
type Draft = Pick<Step, "title" | "detail">;
/** แก้ เพิ่ม หรือลบขั้นตอนก่อนอนุมัติ */
export function Steps({ items, onChange }: { items: Draft[]; onChange: (v: Draft[]) => void }) {
  const [at, setAt] = useState<number | null>(null), set = (i: number, v: Partial<Draft>) => onChange(items.map((x, k) => (k === i ? { ...x, ...v } : x))), remove = (i: number) => { onChange(items.filter((_, k) => k !== i)); setAt(null); };
  const done = () => { if (at !== null && !items[at]?.title.trim()) remove(at); else setAt(null); };
  return (
    <div className="grid gap-2"><p className="sub font-medium">Steps</p>
      <ol className="grid gap-2 @xl:grid-cols-2 @4xl:grid-cols-1">{items.map((x, i) => <li key={i} className={`${at === i ? "@xl:col-span-2 @4xl:col-span-1 " : ""}grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-1 rounded-xl bg-ink/5 p-2`}>
        <span className="pt-1 text-sm font-semibold text-muted tabular-nums">{i + 1}.</span>
        {at === i ? <div className="col-span-2 grid gap-2"><input autoFocus aria-label={`Step ${i + 1}`} className="field" maxLength={300} placeholder="What to do" value={x.title} onChange={(e) => set(i, { title: e.target.value })} /><textarea aria-label={`Details of step ${i + 1}`} className="field [field-sizing:content] max-h-80" rows={2} maxLength={1500} placeholder="Details and the result it leaves" value={x.detail} onChange={(e) => set(i, { detail: e.target.value })} /><div className="flex gap-2"><button type="button" className="btn" onClick={done}>Done</button><button type="button" className="btn" onClick={() => remove(i)}><Trash2 size={16} aria-hidden />Remove</button></div></div>
          : <><div className="pt-1 text-sm"><Markdown className="font-medium">{x.title}</Markdown>{x.detail && <Markdown className="text-muted">{x.detail}</Markdown>}</div><button type="button" className="btn-icon size-9" aria-label={`Edit step ${i + 1}`} onClick={() => { done(); setAt(i); }}><Pencil size={15} aria-hidden /></button></>}
      </li>)}</ol>
      <div><button type="button" className="btn" disabled={at !== null || items.length >= 12} onClick={() => { onChange([...items, { title: "", detail: "" }]); setAt(items.length); }}><Plus size={16} aria-hidden />Add a step</button></div>
    </div>
  );
}
/** แถบสั้นของคำถาม รายงาน และการประชุม */
export function ShortBar({ steps, at, failed }: Short) {
  return <ol aria-label="Progress" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">{steps.map((x, i) => { const last = i === steps.length - 1, bad = failed && last && i === at, done = !bad && (i < at || (last && i === at)); return <li key={i} aria-current={i === at ? "step" : undefined} className="flex items-center gap-1.5">{i > 0 && <span aria-hidden className="text-muted">→</span>}<span className={`tag ${bad ? "bg-[#9b2f22]/15 text-[#7f2419]" : done ? "bg-good/15 text-[#244729]" : i === at ? "bg-amber/40" : "text-muted"}`}>{bad ? <CircleAlert size={12} aria-hidden /> : done ? <Check size={12} aria-hidden /> : null}{bad ? "Failed" : x}</span></li>; })}</ol>;
}
