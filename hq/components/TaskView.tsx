"use client";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { PLAN_READY, QUESTIONS, SIZE, statusOf, time, tone } from "@/lib/labels";
import { currentOf, flowOf, roundOf } from "@/lib/flow";
import { lineOf } from "@/lib/markdown";
import { type Ordered, readingOrder } from "@/lib/review";
import type { Api } from "@/lib/useCompany";
import type { CompanyEvent, State, Step, Task } from "@/server/types";
import { Feed } from "./Headquarters";
import { Checklist, FlowBar, Route, Steps, stepNote } from "./Flow";
import { Criteria } from "./Criteria";
import { Labelled, Line, Markdown } from "./Markdown";
import { Proposed } from "./Notebook";
import { Act } from "./Panel";
import { Attached, MessageField, type Picture, sendPictures } from "./Pictures";

const LEVEL: Record<Ordered["level"], string> = { unrated: "Not rated by QA", core: "Core: read first", feature: "Feature", isolated: "Isolated" };
const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="card grid gap-2"><h3 className="h">{title}</h3>{children}</section>;
/** แผงกว้าง: ซ้ายคือสิ่งที่ต้องทำ ขวาคือข้อมูลประกอบ แผงแคบ: เรียงต่อกัน */
const COLUMN = "grid grid-cols-[minmax(0,1fr)] content-start gap-3";
const Body = ({ children }: { children: ReactNode }) => <p className="text-sm whitespace-pre-wrap wrap-anywhere">{children}</p>;

export function TaskView({ t, s, api, events, back }: { t: Task; s: State; api: Api; events: CompanyEvent[]; back: () => void }) {
  const who = (id: string | null) => s.employees.find((e) => e.id === id)?.name ?? "", ready = t.reason === PLAN_READY, r = t.release;
  const [criteria, setCriteria] = useState<string[] | null>(null), [replies, setReplies] = useState<Record<number, string>>({}), [note, setNote] = useState(""), [pics, setPics] = useState<Picture[]>([]), [confirm, setConfirm] = useState<"push" | "cancel" | null>(null), [past, setPast] = useState<CompanyEvent[]>([]);
  const [steps, setSteps] = useState<Pick<Step, "title" | "detail">[] | null>(null), [change, setChange] = useState(""), [next, setNext] = useState({ title: `Next round: ${t.title}`.slice(0, 160), brief: "" }), phases = flowOf(t, s), from = s.tasks.find((x) => x.id === t.follows), now = currentOf(phases);
  useEffect(() => { api.get(`tasks/${t.id}/events`).then(setPast, () => {}); }, [t.id, api.get]);
  const log = useMemo(() => { const seen = new Set(past.map((e) => e.id)); return [...past, ...events.filter((e) => e.taskId === t.id && !seen.has(e.id))]; }, [past, events, t.id]);
  const post = (path: string, body = {}) => api.post(`tasks/${t.id}/${path}`, body), talk = s.messages.filter((m) => m.taskId === t.id);
  const open = !["done", "cancelled"].includes(t.status), safe = !!r && r.scans.every((x) => x.ok), deliver = t.status === "needs_ceo" && t.qa?.verdict === "pass", writer = t.employeeId.endsWith("-writer");
  const todo = !ready && t.planApproved && !!t.steps?.length && <Block title={`Steps: ${stepNote(t.steps)}`}><p className="sub">Reported by the engineer. The automatic checks and QA confirm the result.</p><Checklist steps={t.steps} working={now.name === "Build" && now.state === "active"} /></Block>;
  return (
    <>
      <div className="grid grid-cols-[1fr_auto] items-center gap-3 @xl:grid-cols-[auto_minmax(0,1fr)_auto]"><button type="button" className="btn justify-self-start" onClick={back}>Back</button><span className={`tag @xl:order-3 ${tone(t)}`}>{statusOf(t)}</span>
      <div className="col-span-2 @xl:order-2 @xl:col-span-1"><h2 className="text-base font-semibold">#{t.number} <Line>{t.title}</Line></h2><p className="sub">{who(t.employeeId)} · {SIZE[t.size]} task · rework rounds: {t.rework}{from && ` · continues #${from.number}`}</p></div></div>
      <FlowBar phases={phases} round={roundOf(t)} steps={t.steps} />
      {t.reason && <Markdown className="rounded-xl bg-warn/12 px-3 py-2 text-ink">{t.reason}</Markdown>}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 @4xl:grid-cols-[repeat(2,minmax(0,1fr))]"><div className={COLUMN}>
      {t.reason === QUESTIONS && !!t.questions?.length && <Block title="Questions from the PM before planning"><p className="sub">Leave an answer empty to use the recommended one.</p>
        <ol className="grid gap-3">{t.questions.map((q, i) => <li key={i} className="grid gap-2 rounded-xl bg-ink/5 p-3"><Markdown className="font-semibold">{`${i + 1}. ${q.question}`}</Markdown>{q.why && <Labelled name="Why it matters">{q.why}</Labelled>}<Labelled name="Recommended">{q.recommended}</Labelled><textarea aria-label={`Answer to question ${i + 1}`} className="field [field-sizing:content] max-h-60" rows={2} maxLength={2000} placeholder="Your answer, if different" value={replies[i] ?? ""} onChange={(e) => setReplies({ ...replies, [i]: e.target.value })} /></li>)}</ol>
        <div><Act main run={() => post("answer", { answers: t.questions!.map((_, i) => replies[i] ?? "") })}>Send answers and plan</Act></div></Block>}
      {ready && <Block title="Approve the plan"><Markdown>{t.summary}</Markdown>{t.risks && <Labelled name="Risks">{t.risks}</Labelled>}{t.researchQuestion && <Labelled name="Question to research on the web">{t.researchQuestion}</Labelled>}{t.subtasks.length > 0 && <Labelled name="Split into subtasks">{t.subtasks.map((x, i) => `${i + 1}. ${x.title}`).join("\n")}</Labelled>}{!t.subtasks.length && !!t.steps?.length && <Steps items={steps ?? t.steps} onChange={setSteps} />}<Criteria items={criteria ?? t.criteria.map((c) => c.text)} onChange={setCriteria} />
        <div className="grid gap-2"><p className="sub font-medium">Who does what</p><Route phases={phases} /></div>
        <div><Act main run={() => post("approve", { ...(criteria && { criteria }), ...(steps && { steps }) })}>Approve and start work</Act></div>
        <div className="grid gap-2 border-t border-line pt-3"><label className="sub">Not right yet? Tell the PM what to change<textarea className="field [field-sizing:content] mt-1 max-h-60" rows={2} maxLength={4000} value={change} onChange={(e) => setChange(e.target.value)} /></label><div><Act disabled={!change.trim()} run={async () => { if (await post("revise", { note: change })) { setChange(""); setCriteria(null); setSteps(null); } }}>Ask for changes to the plan</Act></div></div></Block>}
      {!deliver && todo}
      {t.status === "done" && !t.subtasks.length && <Block title="Start the next round"><p className="sub">Creates a new task that continues this one. The PM plans it first, and no work starts without your approval.</p><label className="sub">Task title<input className="field mt-1" maxLength={160} value={next.title} onChange={(e) => setNext({ ...next, title: e.target.value })} /></label><label className="sub">What should the next round do?<textarea className="field [field-sizing:content] mt-1 max-h-60" rows={2} maxLength={6000} value={next.brief} onChange={(e) => setNext({ ...next, brief: e.target.value })} /></label><div><Act main disabled={!next.title.trim() || !next.brief.trim()} run={async () => { if (await api.post("tasks", { projectId: t.projectId, ...next, size: t.size, follows: t.id })) setNext({ ...next, brief: "" }); }}>Send to the PM for planning</Act></div></Block>}

      {deliver && r && <Block title="Review before delivery">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm wrap-anywhere @xl:grid-cols-[auto_1fr_auto_1fr] @4xl:grid-cols-[auto_1fr]"><dt className="text-muted">Branch</dt><dd>{r.branch} into develop</dd><dt className="text-muted">Committer</dt><dd>{r.author}</dd><dt className="text-muted">Commit</dt><dd className="font-mono text-xs leading-5">{r.commit.slice(0, 12)}</dd><dt className="text-muted">PR title</dt><dd>{r.title}</dd></dl>
        {r.message && <div className="text-sm"><span className="text-muted">Commit message</span><Body>{r.message}</Body></div>}
        <details className="text-sm"><summary className="cursor-pointer">PR description</summary><Markdown className="mt-2">{r.body}</Markdown></details>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">{r.scans.map((x) => <li key={x.name} className={x.ok ? "" : "text-[#8f2a1d]"}>{x.ok ? "✓ Passed" : "✗ Failed"} {x.name}{!x.ok && <span className="block text-xs whitespace-pre-wrap">{x.detail}</span>}</li>)}</ul>
        {confirm === "push" ? <div className="grid gap-2 rounded-xl bg-amber/20 p-2 text-sm"><p>The system will push branch {r.branch} to GitHub and {t.prUrl ? "update the existing PR" : "open a PR into develop"} from your account</p><div className="flex gap-2"><Act main run={async () => { await post("decide", { action: "push", hash: r.hash }); setConfirm(null); }}>Confirm push</Act><button type="button" className="btn" onClick={() => setConfirm(null)}>Not yet</button></div></div>
          : <div className="flex flex-wrap gap-2"><button type="button" className="btn-main" disabled={!safe} onClick={() => setConfirm("push")}>Approve push and open PR</button><Act disabled={!safe} run={() => post("decide", { action: "self" })}>I'll push it myself</Act></div>}
      </Block>}
      {deliver && writer && <Block title="Accept the work"><Act main run={() => post("decide", { action: "accept" })}>Accept this draft</Act></Block>}
      {t.status === "pr_open" && <Block title="PR status"><Body>{t.prState}</Body>{t.prUrl ? <a className="text-sm text-brand underline" href={t.prUrl} target="_blank" rel="noreferrer">Open PR on GitHub</a> : t.pushed?.command && <pre className="overflow-auto rounded-xl bg-ink/6 p-2 text-xs whitespace-pre-wrap wrap-anywhere select-all">{t.pushed.command}</pre>}<div><Act run={() => api.post("refresh-prs")}>Check latest status</Act></div></Block>}
      {t.violations.length > 0 && <Block title="Files outside the allowed scope"><Body>{t.violations.join("\n")}</Body><div><Act run={() => post("grant")}>Allow for this task only</Act></div></Block>}
      {["needs_ceo", "failed", "pr_open"].includes(t.status) && <Block title="Send back for changes"><MessageField label="What needs to change" rows={2} maxLength={4000} value={note} onChange={setNote} pics={pics} setPics={setPics} /><div><Act run={async () => { const pictures = await sendPictures(pics, api); if (pictures && await post("decide", { action: "rework", note, pictures })) { setNote(""); setPics(() => []); } }}>Send back for changes</Act></div></Block>}

      {open && <div className="flex flex-wrap gap-2">{["paused", "failed"].includes(t.status) && !t.violations.length && <Act main run={() => post("resume")}>Continue</Act>}{["queued", "running", "checking"].includes(t.status) && <Act run={() => post("pause")}>Pause task</Act>}{confirm === "cancel" ? <><Act stop run={async () => { await post("cancel"); setConfirm(null); }}>Confirm and delete this working copy</Act><button type="button" className="btn" onClick={() => setConfirm(null)}>Keep task</button></> : <button type="button" className="btn" onClick={() => setConfirm("cancel")}>Cancel task</button>}</div>}

      {deliver && todo}
      </div><div className={COLUMN}>
      {!ready && !["cancelled"].includes(t.status) && <Block title="Who does what"><Route phases={phases} /></Block>}
      {!ready && t.criteria.length > 0 && <Block title="Acceptance criteria"><ol className="grid gap-2.5 text-sm @xl:grid-cols-2 @xl:gap-x-5 @4xl:grid-cols-1">{t.criteria.map((c, i) => <li key={i}><span className={c.passed ? "text-good" : "text-muted"}>{c.passed ? "✓ Passed" : "○ Not passed yet"}</span><Markdown>{c.text}</Markdown>{c.evidence && <Markdown className="mt-1 border-l-2 border-line pl-2 !text-xs text-muted">{c.evidence}</Markdown>}</li>)}</ol></Block>}
      {(t.checks.length > 0 || t.qa) && <div className="grid grid-cols-[minmax(0,1fr)] gap-3 @xl:grid-cols-2 @xl:[&>:only-child]:col-span-2 @4xl:grid-cols-1 @4xl:[&>:only-child]:col-span-1">
      {t.checks.length > 0 && <Block title="Automatic checks">{t.checks.map((c) => <details key={c.name} className="text-sm"><summary className="cursor-pointer">{c.skipped ? "– Skipped" : c.ok ? "✓ Passed" : "✗ Failed"} {c.name}: before {c.before}, after {c.after}</summary><pre className="mt-1 max-h-48 overflow-auto rounded bg-ink/6 p-2 text-xs whitespace-pre-wrap">{c.detail}</pre></details>)}</Block>}
      {t.qa && <Block title={t.qa.verdict === "pass" ? "QA passed" : "QA sent it back"}><Markdown>{t.qa.summary}</Markdown>{t.qa.simpler?.trim() && <Labelled name="Could be removed">{t.qa.simpler}</Labelled>}</Block>}</div>}
      {t.changes.length > 0 && <Block title={`Files changed: ${t.changes.length}`}>{!!t.qa?.review?.length && <p className="sub">In the reading order QA suggests. Every changed file is listed.</p>}{readingOrder(t.changes, t.qa?.review).map((c) => <Diff key={c.path} c={c} rated={!!t.qa?.review?.length} load={() => api.get(`tasks/${t.id}/diff?path=${encodeURIComponent(c.path)}`)} stamp={t.updatedAt} />)}</Block>}
      {!!t.learned?.length && <Block title={`Notes for later tasks: ${t.learned.length}`}><p className="sub">{t.status === "needs_ceo" ? "Kept in the project notebook when you approve the delivery. Remove any that are wrong." : "Proposed by the engineer. The project notebook is under Reports."}</p><Proposed notes={t.learned} drop={t.status === "needs_ceo" ? (index) => post("drop-note", { index }) : null} /></Block>}
      {talk.length > 0 && <Block title={`Conversation between employees: ${talk.length} of 8 messages`}>{talk.map((m) => <div key={m.id}><p className="text-sm font-semibold">{who(m.from)} to {who(m.to)}</p><Markdown>{m.text}</Markdown></div>)}</Block>}
      {(t.approach || t.research) && <Block title="Approach and research">{t.approach && <Markdown>{t.approach}</Markdown>}{t.research && <Labelled name="Research">{t.research}</Labelled>}</Block>}
      {!!t.answers?.length && <Block title="Decisions made before planning">{t.answers.map((a, i) => <Labelled key={i} name={a.question}>{a.answer}</Labelled>)}</Block>}
      <Block title="What the CEO wants"><Markdown>{t.brief}</Markdown><Attached ids={t.pictures} api={api} /></Block>
      <Block title="Work log"><Feed tall items={log.map((e) => ({ id: e.id, at: time(e.at), who: who(e.employeeId), text: lineOf(e), bad: e.kind === "error" || e.kind === "denied", soft: e.kind === "thinking" }))} /></Block>
      </div></div>
    </>
  );
}
function Diff({ c, rated, load, stamp }: { c: Ordered; rated: boolean; load: () => Promise<{ diff: string }>; stamp: string }) {
  const [open, setOpen] = useState(false), [text, setText] = useState("");
  useEffect(() => { if (open) load().then((d) => setText(d.diff || "Nothing to show. The working copy may have been deleted."), (e) => setText(e.message)); }, [open, stamp]);
  return <details className="text-sm" onToggle={(e) => setOpen(e.currentTarget.open)}><summary className="cursor-pointer wrap-anywhere">{c.path} <span className="text-good">+{c.added}</span> <span className="text-[#8f2a1d]">-{c.removed}</span>{rated && <span className={`tag ml-2 ${["core", "unrated"].includes(c.level) ? "bg-amber/40" : ""}`}>{LEVEL[c.level]}</span>}</summary>{rated && c.why && <Markdown className="mt-1 text-muted">{c.why}</Markdown>}{open && <pre className="mt-1 max-h-96 overflow-auto rounded bg-ink/6 p-2 text-xs leading-5">{text.split("\n").map((l, i) => <span key={i} className={`block ${l.startsWith("+") ? "bg-good/15" : l.startsWith("-") ? "bg-[#9b2f22]/12" : ""}`}>{l || " "}</span>)}</pre>}</details>;
}
