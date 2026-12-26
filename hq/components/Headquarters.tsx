"use client";
import { Maximize2, Minimize2, ChevronDown, ClipboardList, Clock, FileText, Inbox, MessagesSquare, Users, X } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { daylight } from "@/lib/daylight";
import { dutyOf } from "@/lib/flow";
import { activityOf, given, planWaits, time } from "@/lib/labels";
import { INPUTS, WATCHED } from "@/lib/frames";
import { nextRests, type Rests } from "@/lib/idle";
import { lineOf } from "@/lib/markdown";
import { deskOf, placeOf } from "@/lib/office";
import { useCompany } from "@/lib/useCompany";
import type { CompanyEvent, State } from "@/server/types";
import type { Person } from "./Office3D";
import type { Camera } from "./rig";
import { Office2D } from "./Office2D";
import { Panel, type Tab } from "./Panel";
import { ViewControls } from "./ViewControls";

const Office3D = dynamic(() => import("./Office3D"), { ssr: false, loading: () => <p className="grid h-full place-items-center text-sm">Opening the office</p> });
const TABS = [["inbox", "Inbox", Inbox], ["tasks", "Tasks", ClipboardList], ["team", "Employees", Users], ["meeting", "Meetings", MessagesSquare], ["report", "Reports", FileText]] as const;
class Fallback extends Component<{ children: ReactNode; onFail: () => void }, { bad: boolean }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; } componentDidCatch() { this.props.onFail(); } render() { return this.state.bad ? null : this.props.children; } }
const pct = (n: number) => `${Math.round(n * 100)}%`;
export const waitingFor = (s: State, projectId: string) => {
  const mine = <T extends { projectId: string }>(a: T[]) => a.filter((x) => x.projectId === projectId);
  return { tasks: mine(s.tasks).filter((t) => ["needs_ceo", "failed", "paused"].includes(t.status) || planWaits(t)), hires: mine(s.hires), proposals: mine(s.proposals).filter((p) => p.status === "open"), improvements: mine(s.improvements).filter((i) => i.status === "pending"), reports: mine(s.reports).filter((r) => (r.status === "ready" && !r.seen) || (r.status === "failed" && r.title)), answers: mine(s.questions).filter((q) => q.seen === false), jobs: mine(s.jobs).filter((j) => !j.taskId && ["paused", "failed"].includes(j.status)) };
};

/** ขนาดจอ เพื่อเลือกว่าแผงข้อมูลอยู่ด้านข้างหรือด้านล่าง */
function useScreen() { const [v, set] = useState({ wide: true, w: 1440, h: 900 }); useEffect(() => { const f = () => set({ wide: innerWidth >= 1024, w: innerWidth, h: innerHeight }); f(); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []); return v; }
/** เวลาจริงที่เดินทีละนาที หรือเวลาที่เลือกดูตัวอย่าง */
function useSky() {
  const [now, setNow] = useState(() => new Date()), [preview, setPreview] = useState<number | null>(null);
  useEffect(() => { const f = () => setNow(new Date()), t = setInterval(f, 60_000), v = () => { if (!document.hidden) f(); }; document.addEventListener("visibilitychange", v); return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); }; }, []);
  const at = useMemo(() => { if (preview === null) return now; const d = new Date(now); d.setHours(0, preview, 0, 0); return d; }, [now, preview]);
  return { at, sky: useMemo(() => daylight(at), [at]), preview, setPreview };
}

const latest = (events: CompanyEvent[], id: string) => { const e = events.findLast((x) => x.employeeId === id && x.kind !== "thinking"); return e ? lineOf(e) : ""; };
/** สุ่มเปลี่ยนกิจกรรมของผู้ที่ว่าง นับเวลาเฉพาะช่วงที่มีคนดูหน้าเว็บอยู่ จึงไม่ใช้ GPU โดยไม่จำเป็น */
function useBreaks(pid: string, people: Omit<Person, "spot">[]): Rests {
  const idle = people.filter((p) => p.activity === "idle").map((p) => ({ id: p.employee.id, role: p.employee.role })), key = idle.map((w) => w.id).join(), here = useRef(idle), clock = useRef(0); here.current = idle;
  const [state, set] = useState<{ pid: string; rests: Rests }>({ pid: "", rests: {} }), fresh = useMemo(() => (state.pid === pid ? state.rests : nextRests({}, idle, clock.current, true)), [state, pid, people.length > 0]);
  const move = () => set((old) => { if (old.pid !== pid) return old; const rests = nextRests(old.rests, here.current, clock.current); return rests === old.rests ? old : { pid, rests }; });
  useEffect(() => { if (people.length && state.pid !== pid) set({ pid, rests: fresh }); }, [pid, people.length > 0]);
  useEffect(move, [key]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let until = performance.now() + WATCHED; const on = () => { until = performance.now() + WATCHED; }, t = setInterval(() => { if (document.hidden || performance.now() > until) return; clock.current++; move(); }, 1000);
    for (const n of INPUTS) addEventListener(n, on, { passive: true }); return () => { clearInterval(t); for (const n of INPUTS) removeEventListener(n, on); };
  }, [pid]);
  return fresh;
}

export function Headquarters() {
  const { state: s, events, link, error, clearError, get, post, file, upload } = useCompany();
  const [projectId, setProject] = useState(""), [selected, setSelected] = useState<string[]>([]), [tab, setTab] = useState<Tab>("inbox"), [taskId, setTask] = useState<string | null>(null);
  const [flat, setFlat] = useState(false), [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [camera, setCamera] = useState<Camera | null>(null), [open, setOpen] = useState(true), [pop, setPop] = useState<"quota" | "clock" | null>(null), [log, setLog] = useState(true), screen = useScreen(), { at, sky, preview, setPreview } = useSky(), first = useRef<HTMLButtonElement>(null);
  const [half, setHalf] = useState(false);
  useEffect(() => { setFlat(localStorage.getItem("hq-flat") === "1"); setHalf(localStorage.getItem("hq-half") === "1"); }, []);
  const setSize = (v: boolean) => { setHalf(v); localStorage.setItem("hq-half", v ? "1" : "0"); };
  const setView = (v: boolean) => { setFlat(v); localStorage.setItem("hq-flat", v ? "1" : "0"); };
  const pid = projectId || s?.projects[0]?.id || "";
  useEffect(() => { if (menu) first.current?.focus(); const off = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(null); setPop(null); } }; addEventListener("keydown", off); return () => removeEventListener("keydown", off); }, [menu]);
  const present = useMemo<Omit<Person, "spot">[]>(() => {
    if (!s) return []; const meeting = s.meetings.find((m) => m.status === "running" && m.projectId === pid);
    return s.employees.filter((e) => e.projectId === pid).map((employee) => { const activity = activityOf(employee, s), duty = activity === "standby" || activity === "waiting" ? dutyOf(employee.id, s) : null; return { employee, activity, seatInMeeting: Math.max(0, meeting?.attendees.indexOf(employee.id) ?? 0), line: activity === "working" ? latest(events, employee.id) : activity === "meeting" ? "In a meeting" : duty ? `Ready for #${duty.task.number}: ${duty.phase}` : "" }; });
  }, [s, events, pid]), spots = useBreaks(pid, present);
  const people = useMemo<Person[]>(() => present.map((p) => ({ ...p, spot: p.activity === "idle" ? spots[p.employee.id]?.spot ?? null : null })), [present, spots]);
  const messages = useMemo(() => s?.messages.filter((m) => m.projectId === pid) ?? [], [s, pid]);

  if (link === "denied") return <Notice title="This session's key has expired" text="Open the site again from the link shown in Terminal after running npm start" />;
  if (!s) return <Notice title={link === "lost" ? "Can't reach headquarters" : "Connecting"} text={link === "lost" ? "Retrying. Check that the program is still running." : "Loading company data"} />;
  const w = waitingFor(s, pid), waiting = w.tasks.length + w.hires.length + w.proposals.length + w.improvements.length + w.jobs.length + w.reports.length + w.answers.length;
  const select = (id: string | null, add: boolean) => { setMenu(null); setSelected((old) => (!id ? [] : add ? (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]) : [id])); };
  const openMenu = (id: string | null, x: number, y: number) => { if (id && !selected.includes(id)) setSelected([id]); setMenu({ x: Math.min(x, innerWidth - 240), y: Math.min(y, innerHeight - 210) }); };
  const go = (t: Tab) => { setTab(t); setTask(null); setMenu(null); setOpen(true); };
  const chosen = people.filter((p) => selected.includes(p.employee.id)), q = s.quota, busy = s.jobs.some((j) => j.status === "running");
  const feed = events.filter((e) => e.projectId === pid || !e.projectId).slice(-60);
  const broad = tab === "team" && chosen.length !== 1 && !taskId, big = half && screen.wide && !broad, width = Math.max(640, Math.round(screen.w / 2)), inset = screen.wide ? { left: open ? (big ? width + 16 : 432) : 0, bottom: log && !(open && broad) ? 120 : 0 } : { left: 0, bottom: open ? Math.round(screen.h * 0.5) + 64 : 64 };
  const status = link !== "live" ? "Connection lost, retrying" : s.halted ? "Not taking work" : busy ? "Working" : "Ready for work", dot = link !== "live" ? "bg-[#9b2f22]" : s.halted ? "bg-warn" : busy ? "bg-good" : "bg-ink/40";
  const press = (t: Tab) => { if (open && tab === t && !taskId && !(t === "team" && chosen.length === 1)) setOpen(false); else { if (t === "team") setSelected([]); go(t); } };
  const minutes = at.getHours() * 60 + at.getMinutes();
  return (
    <div className="relative h-dvh overflow-hidden">
      <main className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 42%, ${sky.inner} 0%, ${sky.outer} 100%)` }} aria-label="Office">
        {flat ? <Office2D left={screen.wide ? inset.left : 0} people={people} selected={selected} onSelect={select} onMenu={openMenu} /> : <Fallback onFail={() => setView(true)}><Office3D sky={sky} at={at} people={people} messages={messages} selected={selected} waiting={waiting} inset={inset} onSelect={select} onMenu={openMenu} onReady={setCamera} /></Fallback>}
      </main>

      <header className="pointer-events-none absolute inset-x-3 top-3 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 *:pointer-events-auto lg:inset-x-4 lg:top-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="panel panel-read flex h-13 w-fit max-w-full items-center gap-2.5 !rounded-full pr-4 pl-2">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-[#fff1d6]"><svg viewBox="0 0 16 16" className="size-5"><path d="M3.5 12.5V6L8 3l4.5 3v6.5z" fill="currentColor" /></svg></span>
          {s.projects.length > 1 ? <select aria-label="Project" className="min-w-0 truncate bg-transparent text-sm font-semibold" value={pid} onChange={(e) => { setProject(e.target.value); setSelected([]); setTask(null); setMenu(null); }}>{s.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select> : <h1 className="truncate text-sm font-semibold" title={s.projects[0]?.name}>{s.projects[0]?.name}</h1>}
        </div>
        <nav aria-label="Main menu" className="panel panel-read !fixed inset-x-0 bottom-0 z-30 flex h-16 items-stretch !rounded-none p-1 lg:!relative lg:inset-auto lg:h-13 lg:!rounded-full">{TABS.map(([id, name, Icon]) => { const on = open && tab === id; return <button key={id} type="button" aria-current={on ? "page" : undefined} onClick={() => press(id)} className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-xs font-medium whitespace-nowrap transition-colors duration-150 lg:flex-row lg:gap-2 lg:px-3 lg:text-sm 2xl:px-4 ${on ? "text-brand lg:bg-brand lg:text-[#fff6e6]" : "hover:bg-hover"}`}><Icon size={18} aria-hidden className="lg:hidden xl:block" /><span>{name}{id === "inbox" && waiting > 0 && <span className="ml-1.5 rounded-full bg-warn px-1.5 py-px text-xs text-white">{waiting}</span>}</span></button>; })}</nav>
        <div className="relative justify-self-end">
          <div className="panel panel-read flex h-13 items-center gap-1 !rounded-full p-1.5">
            <button type="button" aria-expanded={pop === "clock"} aria-label={`Office time ${time(at.toISOString())}, ${sky.phase}`} onClick={() => setPop(pop === "clock" ? null : "clock")} className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap tabular-nums transition-colors hover:bg-hover"><Clock size={16} aria-hidden />{time(at.toISOString())}<span className="hidden font-normal text-muted 2xl:block">{sky.phase}</span></button>
            <button type="button" aria-expanded={pop === "quota"} aria-label={`System status: ${status}`} onClick={() => setPop(pop === "quota" ? null : "quota")} className="flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors hover:bg-hover"><span aria-hidden className={`size-2 rounded-full ${dot}`} /><span role="status" className="hidden max-w-40 truncate xl:block">{status}</span><ChevronDown size={16} aria-hidden className={`transition-transform duration-200 ${pop === "quota" ? "rotate-180" : ""}`} /></button>
            {s.halted ? <button type="button" className="btn-main whitespace-nowrap" onClick={() => post("release")}>Resume work</button> : <button type="button" className="btn-stop whitespace-nowrap" onClick={() => post("stop-all")}>Stop all</button>}
          </div>
          {pop === "clock" && <section aria-label="Office time" className="panel panel-read panel-in !absolute top-full right-0 mt-2 grid w-80 max-w-[calc(100vw-24px)] gap-2 p-4">
            <div className="flex items-baseline justify-between"><p className="text-sm font-semibold">{sky.phase} in Bangkok</p><p className="text-sm tabular-nums">{time(at.toISOString())}</p></div>
            <input type="range" className="slider w-full" min={0} max={1439} step={1} value={minutes} aria-label="Preview another time of day" aria-valuetext={`${time(at.toISOString())}, ${sky.phase}`} onChange={(e) => setPreview(+e.target.value)} />
            <p className="sub">{preview === null ? "Light and the river view follow the real time. Drag to preview another hour." : "You are previewing another hour."}</p>
            {preview !== null && <div><button type="button" className="btn-main" onClick={() => setPreview(null)}>Back to real time</button></div>}
          </section>}
          {pop === "quota" && <section aria-label="System status" className="panel panel-read panel-in !absolute top-full right-0 mt-2 grid w-80 max-w-[calc(100vw-24px)] gap-3 p-4">
            <p className="text-sm font-semibold">{status}</p>
            {([["5-hour quota", q?.fiveHour, 0.7], ["7-day quota", q?.sevenDay, 0.8]] as const).map(([n, v, max]) => <div key={n} className="text-sm"><div className="flex justify-between"><span>{n}</span><span className="tabular-nums">{v === undefined ? "Not measured" : pct(v)}</span></div><div className="relative mt-1.5 h-2 rounded-full bg-ink/12"><div className={`h-full rounded-full transition-[width] duration-300 ${(v ?? 0) >= max ? "bg-warn" : "bg-brand"}`} style={{ width: pct(Math.min(1, v ?? 0)) }} /><span aria-hidden className="absolute -top-0.5 h-3 w-0.5 rounded bg-ink" style={{ left: pct(max) }} /></div><p className="sub mt-1">New work stops at {pct(max)}</p></div>)}
            <p className="sub">{q ? `Measured ${new Date(q.measuredAt * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : "Quota appears after the first agent run"} · Server uses {s.memoryMb} MB of RAM</p>
          </section>}
        </div>
      </header>

      <div className="pointer-events-none absolute inset-x-3 top-20 z-10 grid justify-items-center gap-2 *:pointer-events-auto lg:right-4" style={{ paddingLeft: inset.left }}>
        {error && <div role="alert" className="panel panel-read flex max-w-xl items-center gap-3 !rounded-2xl px-4 py-2 text-sm text-[#7f2419]"><span>{error}</span><button type="button" className="font-medium underline" onClick={clearError}>Close</button></div>}
        {(s.halted || s.wait) && <p className="panel panel-read max-w-xl !rounded-2xl px-4 py-2 text-sm">{s.halted ?? s.wait}</p>}
        {chosen.length > 0 && !(open && tab === "team" && !taskId && chosen.length === 1) && <div className="panel panel-read panel-in flex max-w-full flex-wrap items-center gap-2 !rounded-[2rem] p-1.5 pl-5"><span className="text-sm font-medium">{chosen.map((p) => given(p.employee)).join(", ")}</span><Commands n={chosen.length} go={go} /><button type="button" className="btn-icon size-10" aria-label="Clear selection" onClick={() => setSelected([])}><X size={18} aria-hidden /></button></div>}
      </div>

      {open && <aside className={`panel panel-read panel-in !absolute inset-x-0 bottom-16 z-10 flex h-[50dvh] flex-col !rounded-b-none transition-[width] duration-200 lg:inset-x-auto lg:top-20 lg:bottom-4 lg:left-4 lg:h-auto lg:!rounded-b-[24px] ${broad ? "lg:w-[min(62rem,calc(100vw-7rem))]" : "lg:w-[26rem]"}`} style={big ? { width } : undefined}>
        <div className="flex items-center justify-between py-2 pr-2 pl-5"><p className="h">{TABS.find(([id]) => id === tab)![1]}</p><div className="flex">{screen.wide && !broad && <button type="button" aria-label={big ? "Make panel smaller" : "Expand panel to half the screen"} title={big ? "Smaller" : "Expand to half the screen"} aria-pressed={big} className="btn-icon size-10" onClick={() => setSize(!big)}>{big ? <Minimize2 size={17} aria-hidden /> : <Maximize2 size={17} aria-hidden />}</button>}<button type="button" aria-label="Close panel" className="btn-icon size-10" onClick={() => setOpen(false)}><X size={18} aria-hidden /></button></div></div>
        <div className="scroll @container grid min-h-0 flex-1 auto-rows-max content-start gap-3 rounded-b-[inherit] px-4 pb-4"><Panel key={pid} s={s} pid={pid} waiting={w} count={waiting} tab={tab} go={go} taskId={taskId} setTask={setTask} selected={selected} setSelected={setSelected} events={events} api={{ get, post, file, upload }} find={flat ? null : (e) => { const who = people.find((p) => p.employee.id === e.id), [x, z] = who ? placeOf(who) : deskOf(e.role).seat; camera?.focus(x, z); if (!screen.wide) setOpen(false); }} /></div>
      </aside>}

      {!(open && (!screen.wide || broad)) && <section aria-label="Live activity" className="panel panel-read !absolute right-18 bottom-19 left-3 z-0 max-w-xl px-4 py-2 transition-[left] duration-300 lg:right-56 lg:bottom-4" style={screen.wide ? { left: inset.left + 16 } : undefined}>
        <button type="button" aria-expanded={log} onClick={() => setLog(!log)} className="flex min-h-8 w-full items-center justify-between text-sm font-semibold">Live activity<ChevronDown size={16} aria-hidden className={`transition-transform duration-200 ${log ? "" : "rotate-180"}`} /></button>
        {log && <Feed key={pid} items={feed.map((e) => { const who = s.employees.find((x) => x.id === e.employeeId); return { id: e.id, at: time(e.at), who: who ? given(who) : "", text: lineOf(e), bad: e.kind === "error" || e.kind === "denied", soft: e.kind === "thinking" }; })} />}
      </section>}
      {!(broad && open && !flat) && <div className="pointer-events-none absolute right-3 z-0 flex flex-col items-end gap-2 *:pointer-events-auto lg:right-4 lg:!bottom-4" style={{ bottom: inset.bottom + 12 }}><ViewControls camera={camera} flat={flat} setFlat={setView} compact={!screen.wide && open} /></div>}

      {menu && <div role="menu" className="panel panel-read panel-in !fixed z-40 grid w-56 gap-0.5 !rounded-2xl p-2" style={{ left: menu.x, top: menu.y }} onMouseLeave={() => setMenu(null)}><p className="sub px-3 py-1">{chosen.length ? chosen.map((p) => given(p.employee)).join(", ") : "Company orders"}</p>{([["Assign a task", "tasks", false, true], ["View details and ask", "team", false, chosen.length === 1], [chosen.length > 3 ? "Meetings take up to 3 people" : "Call a meeting", "meeting", chosen.length > 3, chosen.length > 1]] as const).filter((x) => x[3]).map(([name, to, off], i) => <button key={to} ref={i ? undefined : first} role="menuitem" type="button" disabled={off} onClick={() => go(to)} className="min-h-10 rounded-xl px-3 text-left text-sm font-medium transition-colors hover:bg-hover disabled:opacity-50">{name}</button>)}</div>}
    </div>
  );
}
function Commands({ n, go }: { n: number; go: (t: Tab) => void }) { return <>{n === 1 && <button type="button" className="btn-main" onClick={() => go("team")}>View details</button>}{n > 1 && n <= 3 && <button type="button" className="btn-main" onClick={() => go("meeting")}>Call a meeting</button>}{n > 3 && <span className="sub">Meetings take up to 3 people</span>}</>; }
export function Feed({ items, tall }: { items: { id: number; at: string; who: string; text: string; bad: boolean; soft: boolean }[]; tall?: boolean }) {
  const box = useRef<HTMLUListElement>(null), stick = useRef(true), last = items.at(-1)?.id;
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [last]);
  return <ul ref={box} tabIndex={0} onScroll={(e) => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 30; }} className={`scroll mt-1 text-[13px] leading-5 ${tall ? "max-h-72" : "h-14 lg:h-24"}`}>{items.map((i) => <li key={i.id} className={`flex gap-2 ${i.bad ? "text-[#8f2a1d]" : i.soft ? "text-muted italic" : ""}`}><span className="shrink-0 text-muted tabular-nums">{i.at}</span><span className="min-w-0 wrap-anywhere">{i.who && <b className="font-semibold">{i.who}: </b>}{i.text}</span></li>)}{!items.length && <li className="text-muted">No activity yet</li>}</ul>;
}
const Notice = ({ title, text }: { title: string; text: string }) => <main className="grid h-dvh place-items-center p-6 text-center"><div><h1 className="text-lg font-semibold">{title}</h1><p className="mt-1 text-sm text-muted">{text}</p></div></main>;
