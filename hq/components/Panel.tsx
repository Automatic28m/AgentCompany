"use client";
import { type ReactNode, useState } from "react";
import { flowOf, meetingFlow, roundOf } from "@/lib/flow";
import { MODEL, SIZE, statusOf, tone } from "@/lib/labels";
import { plain } from "@/lib/markdown";
import type { Api } from "@/lib/useCompany";
import { ROLES } from "@/server/roles";
import type { CompanyEvent, Employee, State } from "@/server/types";
import type { waitingFor } from "./Headquarters";
import { Avatar } from "./Avatar";
import { Employees } from "./Employees";
import { FlowMini, ShortBar } from "./Flow";
import { Labelled, Line, Markdown } from "./Markdown";
import { MessageField, type Picture, sendPictures } from "./Pictures";
import { Notes, Rules } from "./Notebook";
import { OrderReport, ReportFile } from "./Reports";
import { TaskView } from "./TaskView";

export type Tab = "inbox" | "tasks" | "team" | "meeting" | "report";
export type Props = { s: State; pid: string; waiting: ReturnType<typeof waitingFor>; count: number; tab: Tab; go: (t: Tab) => void; taskId: string | null; setTask: (id: string | null) => void; selected: string[]; setSelected: (ids: string[]) => void; events: CompanyEvent[]; api: Api; find: ((e: Employee) => void) | null };
/** กันการกดซ้ำระหว่างรอผล */
export function Act({ run, main, stop, children, disabled }: { run: () => Promise<unknown>; main?: boolean; stop?: boolean; children: ReactNode; disabled?: boolean }) { const [busy, set] = useState(false); return <button type="button" disabled={busy || disabled} className={main ? "btn-main" : stop ? "btn-stop" : "btn"} onClick={async () => { set(true); try { await run(); } finally { set(false); } }}>{busy ? "Sending" : children}</button>; }
const Card = ({ title, children, warn }: { title: ReactNode; children?: ReactNode; warn?: boolean }) => <section className={`card grid gap-2 ${warn ? "border-warn/45" : ""}`}><h3 className="h">{title}</h3>{children}</section>;
const Text = ({ children }: { children: ReactNode }) => <p className="text-sm whitespace-pre-wrap wrap-anywhere">{children}</p>;

export function Panel(p: Props) {
  const [answer, setAnswer] = useState<string | null>(null), task = p.s.tasks.find((t) => t.id === p.taskId), tab = p.tab;
  const read = (q: State["questions"][number]) => { setAnswer(q.id); p.setSelected([q.employeeId]); p.go("team"); };
  return task ? <TaskView key={task.id} t={task} s={p.s} api={p.api} events={p.events} back={() => p.setTask(null)} /> : tab === "inbox" ? <Inbox {...p} read={read} /> : tab === "tasks" ? <Tasks {...p} /> : tab === "team" ? <Employees {...p} answer={answer} shown={() => setAnswer(null)} /> : tab === "meeting" ? <Meetings {...p} /> : <Report {...p} />;
}
function Inbox({ s, pid, waiting: w, count, setTask, api, go, read }: Props & { read: (q: State["questions"][number]) => void }) {
  const team = s.employees.filter((e) => e.projectId === pid), hiring = s.jobs.find((j) => j.projectId === pid && j.kind === "hire" && ["queued", "running"].includes(j.status)), qa = team.find((e) => e.role === "qa");
  return (
    <>
      {team.length === 1 && !w.hires.length && <Card title="Start your company"><Text>{hiring ? "HR is reading the project documents and choosing the roles it needs" : "HR is your only employee. Ask HR to read the project and propose a team for your approval."}</Text>{!hiring && <div><Act main run={() => api.post("hiring", { projectId: pid })}>Ask HR to propose a team</Act></div>}</Card>}
      {qa?.calibration && qa.calibration.found < qa.calibration.planted && <Card warn title="QA failed calibration"><Text>{`Found ${qa.calibration.found} of ${qa.calibration.planted} planted defects, so QA can't review work yet`}</Text><div><Act main run={() => api.post("calibrate", { projectId: pid })}>Calibrate again</Act></div></Card>}
      {w.tasks.map((t) => <button key={t.id} type="button" className="card border-warn/45 text-left hover:bg-warn/8" onClick={() => setTask(t.id)}><span className={`tag ${tone(t)}`}>{statusOf(t)}</span><span className="mt-1 block text-sm font-semibold">#{t.number} <Line>{t.title}</Line></span><span className="mt-0.5 block text-sm wrap-anywhere"><Line>{t.reason}</Line></span></button>)}
      {w.jobs.map((j) => <Card key={j.id} warn title={`${s.employees.find((e) => e.id === j.employeeId)?.title ?? "System"} ${j.status === "failed" ? "failed" : "is paused"}`}><Markdown>{j.reason}</Markdown><div className="flex gap-2"><Act main run={() => api.post(`jobs/${j.id}/resume`)}>Continue</Act><Act run={() => api.post(`jobs/${j.id}/cancel`)}>Cancel</Act></div></Card>)}
      {w.answers.map((q) => { const e = s.employees.find((x) => x.id === q.employeeId), t = s.tasks.find((x) => x.id === q.about); return <Card key={q.id} warn title={<span className="flex items-center gap-2.5">{e && <Avatar role={e.role} />}{e?.name ?? "An employee"} answered your question</span>}><p className="line-clamp-2 text-sm font-medium wrap-anywhere">{q.text}</p>{t && <p><span className="tag">About #{t.number}</span></p>}<p className="line-clamp-3 text-sm text-muted wrap-anywhere">{plain(q.answer ?? "")}</p><div className="flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => read(q)}>Read the answer</button><Act run={() => api.post(`questions/${q.id}/seen`)}>Mark as read</Act></div></Card>; })}
      {w.reports.map((r) => <Card key={r.id} warn title={r.status === "ready" ? "Your report is ready" : "The PDF could not be created"}><ReportFile stack jobs={s.jobs} r={r} who={s.employees.find((e) => e.id === r.employeeId)} api={api} /></Card>)}
      {w.hires.map((h) => <Hire key={h.id} h={h} api={api} />)}
      {w.proposals.map((x) => <Card key={x.id} warn title="Proposal from the PM"><Markdown className="text-muted">{x.context || "Requested by the CEO"}</Markdown>{x.options.map((o, i) => <div key={o.title} className="grid grid-cols-[minmax(0,1fr)] gap-2.5 rounded-xl bg-ink/5 p-3 text-sm"><b className="font-semibold">{i + 1}. <Line>{o.title}</Line> {x.recommended === i + 1 && <span className="tag bg-amber/40">Recommended</span>}</b><div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 @xl:grid-cols-2 @xl:gap-x-5"><Labelled name="Goal">{o.goal}</Labelled><Labelled name="Reason">{o.reason}</Labelled><Labelled name="Evidence">{o.evidence}</Labelled><Labelled name="Cost">{o.cost}</Labelled><Labelled name="Risk">{o.risk}</Labelled></div><div className="flex flex-wrap gap-2">{(["s", "m", "l"] as const).map((z) => <Act key={z} main={z === "m"} run={() => api.post(`proposals/${x.id}`, { index: i, size: z })}>Create {SIZE[z].toLowerCase()} task</Act>)}</div></div>)}<div><Act run={() => api.post(`proposals/${x.id}`, { index: null })}>Dismiss this proposal</Act></div></Card>)}
      {w.improvements.map((i) => <Card key={i.id} warn title={`New rule proposed for ${s.employees.find((e) => e.role === i.role)?.title ?? i.role}`}><Markdown>{i.rule}</Markdown><Labelled name="Reason">{i.reason}</Labelled><div className="flex gap-2"><Act main run={() => api.post(`improvements/${i.id}`, { ok: true })}>Approve</Act><Act run={() => api.post(`improvements/${i.id}`, { ok: false })}>Reject</Act></div></Card>)}
      {count === 0 && team.length > 1 && <Card title="Nothing is waiting for you"><div className="flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => go("tasks")}>Assign a task</button><Act run={() => api.post("proposals", { projectId: pid })}>Ask the PM for proposals</Act></div></Card>}
    </>
  );
}
function Hire({ h, api }: { h: State["hires"][number]; api: Api }) {
  const [model, setModel] = useState(h.model);
  return <Card warn title={<span className="flex items-center gap-3"><Avatar role={h.role} className="size-12 rounded-2xl" />Hire: {ROLES[h.role].title}</span>}><Markdown>{h.reason}</Markdown><Labelled name="Qualification">{h.qualification}</Labelled><p className="sub">Can edit: {h.writable.join(", ") || "None"}</p><label className="sub">Degree (model)<select className="field mt-1" value={model} onChange={(e) => setModel(e.target.value)}>{Object.entries(MODEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><div className="flex gap-2"><Act main run={() => api.post(`hires/${h.id}`, { ok: true, model })}>Hire</Act><Act run={() => api.post(`hires/${h.id}`, { ok: false })}>Don't hire</Act></div></Card>;
}
function Tasks({ s, pid, setTask, api }: Props) {
  const [title, setTitle] = useState(""), [brief, setBrief] = useState(""), [pics, setPics] = useState<Picture[]>([]), [size, setSize] = useState<"s" | "m" | "l">("s"), list = s.tasks.filter((t) => t.projectId === pid).toReversed();
  return (
    <>
      <Card title="Assign a task">
        <label className="sub">Task title<input className="field mt-1" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} /></label>
        <MessageField label="What you need" rows={4} maxLength={6000} value={brief} onChange={setBrief} pics={pics} setPics={setPics} />
        <label className="sub">Task size<select className="field mt-1" value={size} onChange={(e) => setSize(e.target.value as "s")}><option value="s">Small: engineer and QA</option><option value="m">Medium: adds a CTO design</option><option value="l">Large: adds Research and subtasks</option></select></label>
        <div><Act main disabled={!title.trim()} run={async () => { const pictures = await sendPictures(pics, api); if (pictures && await api.post("tasks", { projectId: pid, title, brief, size, pictures })) { setTitle(""); setBrief(""); setPics(() => []); } }}>Send to the PM for planning</Act></div><p className="sub">The PM and QA will send a plan with acceptance criteria for your approval before any file is changed</p>
      </Card>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">{list.map((t) => <button key={t.id} type="button" className="card text-left hover:bg-hover" onClick={() => setTask(t.id)}><span className={`tag ${tone(t)}`}>{statusOf(t)}</span><span className="mt-1 block text-sm font-semibold">#{t.number} <Line>{t.title}</Line></span><span className="sub block">{s.employees.find((e) => e.id === t.employeeId)?.name} · {SIZE[t.size]} task</span>{t.status !== "cancelled" && <FlowMini phases={flowOf(t, s)} round={roundOf(t)} steps={t.steps} />}</button>)}</div>
      {!list.length && <p className="text-sm text-muted">No tasks yet</p>}
    </>
  );
}
function Meetings({ s, pid, selected, setSelected, api }: Props) {
  const [topic, setTopic] = useState(""), team = s.employees.filter((e) => e.projectId === pid), who = selected.filter((id) => team.some((e) => e.id === id)), name = (id: string) => team.find((e) => e.id === id)?.title ?? "";
  return (
    <>
      <Card title="Call a meeting"><label className="sub">Topic<input className="field mt-1" maxLength={400} value={topic} onChange={(e) => setTopic(e.target.value)} /></label><fieldset className="grid grid-cols-2 gap-1 @xl:grid-cols-3"><legend className="sub mb-1">Attendees, 2 to 3 people</legend>{team.map((e) => <label key={e.id} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="size-4 shrink-0 accent-brand" checked={who.includes(e.id)} disabled={!who.includes(e.id) && who.length >= 3} onChange={() => setSelected(who.includes(e.id) ? who.filter((x) => x !== e.id) : [...who, e.id])} />{e.name} · {e.title}</label>)}</fieldset><div><Act main disabled={!topic.trim() || who.length < 2 || who.length > 3} run={async () => { if (await api.post("meetings", { projectId: pid, topic, attendees: who })) setTopic(""); }}>Start meeting</Act></div></Card>
      {s.meetings.filter((m) => m.projectId === pid).toReversed().map((m) => <Card key={m.id} title={m.topic}><ShortBar {...meetingFlow(m, s.jobs)} /><p className="sub">{m.status === "running" ? `In progress, opinions given: ${m.turns.length} of ${m.attendees.length * 2}` : m.status === "failed" ? "The meeting failed" : "Finished"}</p>{m.summary && ([["Decisions", m.summary.decisions], ["Disagreements", m.summary.conflicts], ["Actions", m.summary.actions]] as const).map(([h, items]) => <div key={h} className="text-sm"><b className="font-semibold">{h}</b><ul className="list-disc pl-5">{items.length ? items.map((x) => <li key={x}><Line>{x}</Line></li>) : <li>None</li>}</ul></div>)}<details className="text-sm"><summary className="cursor-pointer">Minutes</summary><div className="mt-2 grid gap-2">{m.turns.map((t, i) => <div key={i}><p className="text-sm font-semibold">{name(t.employeeId)}, round {t.round}</p><Markdown>{t.text}</Markdown></div>)}</div></details></Card>)}
    </>
  );
}
function Report({ s, pid, api }: Props) {
  const [text, setText] = useState(""), rows = s.tasks.filter((t) => t.projectId === pid && t.metrics.startedAt), tokens = (t: State["tasks"][number]) => { const k = t.metrics.tokens; return k ? (k.input + k.cacheWrite + k.output).toLocaleString("en-GB") : "-"; };
  return (
    <>
      <OrderReport s={s} pid={pid} api={api} />
      <Card title="Daily status report"><p className="sub">Built from data already in the system, so it uses no quota</p><div><Act main run={async () => setText((await api.get(`report?projectId=${encodeURIComponent(pid)}`)).text)}>Create report</Act></div>{text && <Markdown>{text}</Markdown>}</Card>
      <Card title="Results by team size"><p className="sub">Shows whether a bigger team gives better results. The first 3 tasks are only a rough guide.</p>{rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{["Task", "Team", "Checks passed first time", "QA findings", "Rework", "Quota", "New tokens", "Minutes"].map((h) => <th key={h} className="border-b border-line p-1 font-semibold">{h}</th>)}</tr></thead><tbody>{rows.map((t) => <tr key={t.id}>{[`#${t.number}`, SIZE[t.size], t.metrics.firstPassChecks === null ? "-" : t.metrics.firstPassChecks ? "Passed" : "Failed", t.metrics.qaFound, t.rework, `${Math.round(t.metrics.quota * 100)}%`, tokens(t), Math.round((+new Date(t.updatedAt) - +new Date(t.metrics.startedAt!)) / 60000)].map((v, i) => <td key={i} className="border-b border-line p-1">{v}</td>)}</tr>)}</tbody></table><p className="sub mt-1">New tokens are input, cache writes and output. Text read again from the cache costs much less and is not included.</p></div> : <Text>No task has started yet</Text>}</Card>
      <Card title="Project notebook"><p className="sub">Employees read these notes before they plan, build or answer. QA doesn't, so that its review stays independent.</p><Notes s={s} pid={pid} api={api} /></Card>
      <Card title="Extra rules approved by the CEO"><Rules s={s} pid={pid} api={api} /></Card>
    </>
  );
}
