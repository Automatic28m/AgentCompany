"use client";
import { questionFlow } from "@/lib/flow";
import { ShortBar } from "./Flow";
import { ArrowLeft, Crown, MapPin, MessageCircleReply, Search } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ACTIVITY, activityOf, given, MODEL, statusOf, tone } from "@/lib/labels";
import { lineOf, plain } from "@/lib/markdown";
import { deskOf, ROOMS } from "@/lib/office";
import { Markdown } from "./Markdown";
import { Attached, MessageField, type Picture, sendPictures } from "./Pictures";
import { type Metric, METRICS, type Ranked, rankEmployees } from "@/lib/ranking";
import { ROLES } from "@/server/roles";
import type { Employee, State } from "@/server/types";
import { Avatar } from "./Avatar";
import { Act, type Props } from "./Panel";

const DOT = { working: "bg-good", meeting: "bg-[#7a4f8a]", waiting: "bg-amber", standby: "bg-amber/60 ring-1 ring-amber", idle: "bg-ink/35" } as const;
const State_ = ({ e, s }: { e: Employee; s: State }) => { const a = activityOf(e, s); return <span className="tag"><span aria-hidden className={`size-1.5 rounded-full ${DOT[a]}`} />{ACTIVITY[a]}</span>; };
const share = (e: Employee) => { const n = e.stats.passed + e.stats.rejected; return n ? `${Math.round((e.stats.passed / n) * 100)}%` : "–"; };

/** คำตอบที่กดเปิดมาจาก Inbox */
type Opened = { answer: string | null; shown: () => void };
export function Employees(p: Props & Opened) {
  const team = p.s.employees.filter((e) => e.projectId === p.pid), one = p.selected.length === 1 ? team.find((e) => e.id === p.selected[0]) : undefined;
  return one ? <Detail key={one.id} {...p} e={one} team={team} /> : <List {...p} team={team} />;
}
function List({ s, pid, team, setSelected, api }: Props & { team: Employee[] }) {
  const [q, setQ] = useState(""), hit = team.filter((e) => `${e.name} ${e.title} ${e.major} ${ROOMS[deskOf(e.role).room].name}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="@container"><div className="grid gap-4 @3xl:grid-cols-[1fr_20rem]">
      <section className="grid content-start gap-3" aria-label="Employee list">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{team.length} employees</h2><label className="relative w-full @lg:w-64"><Search size={16} aria-hidden className="absolute top-3.5 left-3.5 text-muted" /><input type="search" aria-label="Search employees" placeholder="Search name, role or field" className="field rounded-full pl-10" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
        <ul className="grid grid-cols-2 gap-3 @lg:grid-cols-3">{hit.map((e) => (
          <li key={e.id}><button type="button" onClick={() => setSelected([e.id])} className="card group h-full w-full overflow-hidden p-0 text-left transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <Avatar role={e.role} className="aspect-square w-full [&>img]:transition-transform [&>img]:duration-300 group-hover:[&>img]:scale-105" />
            <span className="grid gap-1.5 p-3"><span><span className="block text-sm font-semibold">{e.name}</span><span className="sub block truncate">{e.title}</span></span><span className="flex flex-wrap items-center justify-between gap-1"><State_ e={e} s={s} /><span className="sub tabular-nums">{e.stats.runs} {e.stats.runs === 1 ? "run" : "runs"}</span></span></span>
          </button></li>))}</ul>
        {!hit.length && <p className="text-sm text-muted">No employees match your search</p>}
        <div className="flex flex-wrap gap-2"><Act run={() => api.post("hiring", { projectId: pid })}>Ask HR to review the team</Act>{team.some((e) => e.role === "qa") && <Act run={() => api.post("calibrate", { projectId: pid })}>Calibrate QA</Act>}</div>
      </section>
      <Leaderboard team={team} pick={(id) => setSelected([id])} />
    </div></div>
  );
}
function Leaderboard({ team, pick }: { team: Employee[]; pick: (id: string) => void }) {
  const [m, setM] = useState<Metric>("work"), rows = useMemo(() => rankEmployees(team, m), [team, m]), best = rows.filter((r) => r.rank === 1), rest = best.length === 1 ? rows.slice(1) : rows;
  const vals = rows.flatMap((r) => (r.value === null ? [] : [r.value])), lo = m === "thrift" ? Math.min(...vals) : 0, hi = Math.max(...vals), bar = (r: Ranked) => (r.value === null ? 0 : m === "thrift" ? (hi === lo ? 1 : 0.15 + (0.85 * (r.value - lo)) / (hi - lo)) : hi ? r.value / hi : 0);
  return (
    <section className="card grid content-start gap-3 self-start" aria-label="Leaderboard">
      <h2 className="text-lg font-semibold">Leaderboard</h2>
      <div role="group" aria-label="Rank by" className="grid grid-cols-3 rounded-full bg-ink/8 p-1">{(Object.keys(METRICS) as Metric[]).map((k) => <button key={k} type="button" aria-pressed={m === k} onClick={() => setM(k)} className={`min-h-9 rounded-full text-sm font-medium transition-colors duration-150 ${m === k ? "bg-brand text-[#fff6e6] shadow-sm" : "text-ink hover:bg-hover"}`}>{METRICS[k].name}</button>)}</div>
      <p className="sub">{METRICS[m].hint}</p>
      {best.length === 1 && <button type="button" onClick={() => pick(best[0]!.employee.id)} className="grid justify-items-center gap-1 rounded-2xl bg-linear-to-b from-amber/35 to-amber/5 px-3 pt-3 pb-4 text-center transition-colors hover:from-amber/45"><Crown size={26} aria-hidden className="fill-amber text-[#8a5a12]" /><span className="relative"><Avatar role={best[0]!.employee.role} className="size-24 rounded-full ring-3 ring-amber" /><span className="absolute -bottom-2 left-1/2 grid size-7 -translate-x-1/2 place-items-center rounded-full bg-amber text-sm font-bold text-ink ring-2 ring-surface">1</span></span><span className="mt-2 text-sm font-semibold">{best[0]!.employee.name}</span><span className="sub">{best[0]!.employee.title}</span><span className="tag bg-brand text-[#fff6e6]">{best[0]!.text}</span></button>}
      {!best.length && <p className="rounded-xl bg-ink/5 p-3 text-sm">Not enough data to rank yet. Rankings appear once employees have worked.</p>}
      <ol className="grid">{rest.map((r) => <li key={r.employee.id}><button type="button" onClick={() => pick(r.employee.id)} className="grid w-full grid-cols-[1.75rem_2.5rem_1fr] items-center gap-2.5 rounded-xl px-1 py-1.5 text-left transition-colors hover:bg-hover"><span className={`grid size-7 place-items-center rounded-full text-xs font-semibold tabular-nums ${r.rank ? (r.rank <= 3 ? "bg-amber/50" : "bg-ink/8") : "text-muted"}`}>{r.rank ?? "–"}</span><Avatar role={r.employee.role} /><span className="grid min-w-0 gap-1"><span className="truncate text-sm font-medium">{r.employee.name} <span className="font-normal text-muted">{r.employee.title}</span></span>{r.rank && <span aria-hidden className="h-1 rounded-full bg-ink/10"><span className="block h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${bar(r) * 100}%` }} /></span>}<span className="sub">{r.text}</span></span></button></li>)}</ol>
    </section>
  );
}
const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="grid grid-cols-[7rem_1fr] gap-2 py-2 text-sm"><dt className="text-muted">{name}</dt><dd className="min-w-0 wrap-anywhere">{children}</dd></div>;
function Detail({ s, pid, e, team, setSelected, setTask, find, events, api, answer, shown }: Props & Opened & { e: Employee; team: Employee[] }) {
  const tasks = s.tasks.filter((t) => t.employeeId === e.id).toReversed(), last = events.findLast((x) => x.employeeId === e.id && x.kind !== "thinking");
  const ranks = (Object.keys(METRICS) as Metric[]).map((m) => [METRICS[m].name, rankEmployees(team, m).find((r) => r.employee.id === e.id)!] as const);
  return (
    <>
      <div className="flex items-center justify-between"><button type="button" className="btn" onClick={() => setSelected([])}><ArrowLeft size={16} aria-hidden />All employees</button>{find && <button type="button" className="btn" onClick={() => find(e)}><MapPin size={16} aria-hidden />Show in office</button>}</div>
      <section className="card overflow-hidden p-0"><Avatar role={e.role} className="h-52 w-full [&>img]:object-contain" /><div className="grid gap-1 p-4"><div className="flex items-start justify-between gap-2"><h2 className="text-xl font-semibold">{e.name}</h2><State_ e={e} s={s} /></div><p className="text-sm text-muted">{e.title} · {ROOMS[deskOf(e.role).room].name}</p><p className="text-sm">{ROLES[e.role].duty}</p>{last && <p className="sub mt-1 line-clamp-2">Latest: {lineOf(last)}</p>}</div></section>
      <dl className="grid grid-cols-3 gap-2">{([["Work", `${e.stats.runs}`, e.stats.runs === 1 ? "run" : "runs"], ["QA pass rate", share(e), `${e.stats.passed + e.stats.rejected} ${e.stats.passed + e.stats.rejected === 1 ? "review" : "reviews"}`], ["Total quota", `${Math.round(e.stats.quota * 100)}%`, "of the 5-hour window"]] as const).map(([n, v, u]) => <div key={n} className="card p-3"><dt className="sub">{n}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd><dd className="sub">{u}</dd></div>)}</dl>
      <section className="card"><h3 className="h mb-1">Team ranking</h3><ul className="grid gap-1.5">{ranks.map(([n, r]) => <li key={n} className="flex items-center justify-between gap-2 text-sm"><span>{n}</span><span className="sub flex-1 text-right">{r.text}</span><span className={`tag min-w-16 justify-center ${r.rank === 1 ? "bg-amber/50" : ""}`}>{r.rank ? `#${r.rank} / ${team.length}` : "Unranked"}</span></li>)}</ul></section>
      <section className="card"><h3 className="h mb-1">Profile</h3><dl className="divide-y divide-line"><Fact name="Academy">{e.academy}</Fact><Fact name="Degree">{MODEL[e.model] ?? e.degree}</Fact><Fact name="Major">{e.major}</Fact><Fact name="Can edit">{e.writable.join(", ") || "No edit access"}</Fact><Fact name="Joined">{new Date(e.hiredAt).toLocaleDateString("en-GB", { dateStyle: "long" })}</Fact>{e.calibration && <Fact name="QA calibration">Found {e.calibration.found} of {e.calibration.planted} planted defects</Fact>}</dl></section>
      <Ask {...{ s, pid, e, api, answer, shown }} />
      {tasks.length > 0 && <section className="card grid gap-1"><h3 className="h mb-1">Assigned tasks</h3>{tasks.map((t) => <button key={t.id} type="button" onClick={() => setTask(t.id)} className="flex items-center justify-between gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-hover"><span className="min-w-0 truncate">#{t.number} {plain(t.title)}</span><span className={`tag shrink-0 ${tone(t)}`}>{statusOf(t)}</span></button>)}</section>}
    </>
  );
}

type AskProps = Pick<Props, "s" | "pid" | "api"> & { e: Employee };
/** ถามใหม่หรือถามต่อ โดยเลือกงานที่ถามถึงเพื่อให้พนักงานเปิดโค้ดของงานนั้นได้ */
function QuestionForm({ s, pid, e, api, last, close }: AskProps & { last?: State["questions"][number]; close?: () => void }) {
  const [text, setText] = useState(""), [pics, setPics] = useState<Picture[]>([]), [about, setAbout] = useState(last?.about ?? "");
  const tasks = s.tasks.filter((t) => t.projectId === pid && (t.id === last?.about || !["done", "cancelled"].includes(t.status))).toReversed();
  const send = async () => { const pictures = await sendPictures(pics, api); if (pictures && await api.post("ask", { employeeId: e.id, text, pictures, ...(last ? { follows: last.id } : {}), ...(about ? { about } : {}) })) { setText(""); setPics(() => []); close?.(); } };
  return (
    <div className="grid gap-2">
      <MessageField label={last ? "Follow-up question" : "Question"} rows={last ? 3 : 2} maxLength={3000} value={text} onChange={setText} pics={pics} setPics={setPics} />
      {tasks.length > 0 && <label className="sub">About<select className="field mt-1" value={about} onChange={(x) => setAbout(x.target.value)}><option value="">The project in general</option>{tasks.map((t) => <option key={t.id} value={t.id}>#{t.number} {plain(t.title)}</option>)}</select><span className="mt-1 block">{about ? `${given(e)} reads the code of this task, including changes that aren't merged yet.` : "Select a task to let the employee read code that isn't merged yet."}</span></label>}
      <div className="flex flex-wrap gap-2"><Act main disabled={!text.trim()} run={send}>{last ? "Send follow-up" : "Send question"}</Act>{close && <button type="button" className="btn" onClick={close}>Cancel</button>}</div>
    </div>
  );
}
function Ask({ answer, shown, ...p }: AskProps & Opened) {
  const { s, pid, e } = p, threads = new Map<string, State["questions"]>();
  for (const q of s.questions) if (q.projectId === pid && q.employeeId === e.id) threads.set(q.thread ?? q.id, [...(threads.get(q.thread ?? q.id) ?? []), q]);
  const recent = [...threads].sort((a, b) => b[1].at(-1)!.at.localeCompare(a[1].at(-1)!.at)).filter(([, turns], i) => i < 6 || turns.some((q) => q.id === answer || q.seen === false));
  return <section className="card grid gap-3"><h3 className="h">Ask {given(e)}</h3><QuestionForm {...p} />{recent.map(([id, turns]) => <Thread key={id} {...p} turns={turns} opened={turns.some((q) => q.id === answer)} shown={shown} />)}</section>;
}
function Thread({ turns, opened, shown, ...p }: AskProps & { turns: State["questions"]; opened: boolean; shown: () => void }) {
  const [open, setOpen] = useState(false), last = turns.at(-1)!, box = useRef<HTMLDivElement>(null), post = useRef(p.api.post), unread = turns.filter((q) => q.seen === false).map((q) => q.id).join(); post.current = p.api.post;
  useEffect(() => { if (opened) { box.current?.scrollIntoView({ block: "start" }); shown(); } }, [opened]);
  // นับว่าอ่านแล้วเมื่อคำตอบปรากฏบนจอจริง ไม่ใช่เพียงเปิดหน้าพนักงาน
  useEffect(() => {
    if (!unread || !box.current) return;
    const o = new IntersectionObserver((x) => { if (!x.some((v) => v.isIntersecting)) return; o.disconnect(); for (const id of unread.split(",")) void post.current(`questions/${id}/seen`); });
    o.observe(box.current); return () => o.disconnect();
  }, [unread]);
  const body = (q: State["questions"][number]) => { const t = p.s.tasks.find((x) => x.id === q.about); return <>{t && <p className="mb-1"><span className="tag">About #{t.number}</span></p>}<Attached ids={q.pictures} api={p.api} /><div className="my-2"><ShortBar {...questionFlow(q, p.s.jobs)} /></div>{q.answer !== null && <Markdown className="mt-1">{q.answer}</Markdown>}</>; };
  return (
    <div className="grid gap-3 rounded-xl bg-ink/5 p-3 text-sm">
      {turns.slice(0, -1).map((q) => <details key={q.id} className="border-b border-line pb-3"><summary className="cursor-pointer font-medium wrap-anywhere">{q.text}</summary><div className="mt-2">{body(q)}</div></details>)}
      <div ref={box} className="scroll-mt-3"><p className="mb-1 font-medium wrap-anywhere">{last.text}</p>{body(last)}</div>
      {last.answer !== null && (open ? <div className="border-t border-line pt-3"><QuestionForm key={last.id} {...p} last={last} close={() => setOpen(false)} /></div> : <div><button type="button" className="btn" onClick={() => setOpen(true)}><MessageCircleReply size={16} aria-hidden />Ask a follow-up</button></div>)}
    </div>
  );
}
