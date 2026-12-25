"use client";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { PLAN_READY, SIZE, statusOf, time, tone } from "@/lib/labels";
import { lineOf } from "@/lib/markdown";
import type { Api } from "@/lib/useCompany";
import type { CompanyEvent, State, Task } from "@/server/types";
import { Feed } from "./Headquarters";
import { Criteria } from "./Criteria";
import { Labelled, Line, Markdown } from "./Markdown";
import { Act } from "./Panel";
import { Attached, MessageField, type Picture, sendPictures } from "./Pictures";

const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="card grid gap-2"><h3 className="h">{title}</h3>{children}</section>;
const Body = ({ children }: { children: ReactNode }) => <p className="text-sm whitespace-pre-wrap wrap-anywhere">{children}</p>;

export function TaskView({ t, s, api, events, back }: { t: Task; s: State; api: Api; events: CompanyEvent[]; back: () => void }) {
  const who = (id: string | null) => s.employees.find((e) => e.id === id)?.name ?? "", ready = t.reason === PLAN_READY, r = t.release;
  const [criteria, setCriteria] = useState<string[] | null>(null), [note, setNote] = useState(""), [pics, setPics] = useState<Picture[]>([]), [confirm, setConfirm] = useState<"push" | "cancel" | null>(null), [past, setPast] = useState<CompanyEvent[]>([]);
  useEffect(() => { api.get(`tasks/${t.id}/events`).then(setPast, () => {}); }, [t.id, api.get]);
  const log = useMemo(() => { const seen = new Set(past.map((e) => e.id)); return [...past, ...events.filter((e) => e.taskId === t.id && !seen.has(e.id))]; }, [past, events, t.id]);
  const post = (path: string, body = {}) => api.post(`tasks/${t.id}/${path}`, body), talk = s.messages.filter((m) => m.taskId === t.id);
  const open = !["done", "cancelled"].includes(t.status), safe = !!r && r.scans.every((x) => x.ok), deliver = t.status === "needs_ceo" && t.qa?.verdict === "pass", writer = t.employeeId.endsWith("-writer");
  return (
    <>
      <div className="flex items-center justify-between gap-2"><button type="button" className="btn" onClick={back}>Back</button><span className={`tag ${tone(t)}`}>{statusOf(t)}</span></div>
      <div><h2 className="text-base font-semibold">#{t.number} <Line>{t.title}</Line></h2><p className="sub">{who(t.employeeId)} · {SIZE[t.size]} task · rework rounds: {t.rework}</p></div>
      {t.reason && <Markdown className="rounded-xl bg-warn/12 px-3 py-2 text-ink">{t.reason}</Markdown>}

      {ready && <Block title="Approve the plan"><Markdown>{t.summary}</Markdown>{t.risks && <Labelled name="Risks">{t.risks}</Labelled>}{t.researchQuestion && <Labelled name="Question to research on the web">{t.researchQuestion}</Labelled>}{t.subtasks.length > 0 && <Labelled name="Split into subtasks">{t.subtasks.map((x, i) => `${i + 1}. ${x.title}`).join("\n")}</Labelled>}<Criteria items={criteria ?? t.criteria.map((c) => c.text)} onChange={setCriteria} /><div><Act main run={() => post("approve", criteria === null ? {} : { criteria })}>Approve and start work</Act></div></Block>}

      {deliver && r && <Block title="Review before delivery">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm wrap-anywhere"><dt className="text-muted">Branch</dt><dd>{r.branch} into develop</dd><dt className="text-muted">Committer</dt><dd>{r.author}</dd><dt className="text-muted">Commit</dt><dd className="font-mono text-xs leading-5">{r.commit.slice(0, 12)}</dd><dt className="text-muted">PR title</dt><dd>{r.title}</dd></dl>
        {r.message && <div className="text-sm"><span className="text-muted">Commit message</span><Body>{r.message}</Body></div>}
        <details className="text-sm"><summary className="cursor-pointer">PR description</summary><Markdown className="mt-2">{r.body}</Markdown></details>
        <ul className="grid gap-1 text-sm">{r.scans.map((x) => <li key={x.name} className={x.ok ? "" : "text-[#8f2a1d]"}>{x.ok ? "✓ Passed" : "✗ Failed"} {x.name}{!x.ok && <span className="block text-xs whitespace-pre-wrap">{x.detail}</span>}</li>)}</ul>
        {confirm === "push" ? <div className="grid gap-2 rounded-xl bg-amber/20 p-2 text-sm"><p>The system will push branch {r.branch} to GitHub and {t.prUrl ? "update the existing PR" : "open a PR into develop"} from your account</p><div className="flex gap-2"><Act main run={async () => { await post("decide", { action: "push", hash: r.hash }); setConfirm(null); }}>Confirm push</Act><button type="button" className="btn" onClick={() => setConfirm(null)}>Not yet</button></div></div>
          : <div className="flex flex-wrap gap-2"><button type="button" className="btn-main" disabled={!safe} onClick={() => setConfirm("push")}>Approve push and open PR</button><Act disabled={!safe} run={() => post("decide", { action: "self" })}>I'll push it myself</Act></div>}
      </Block>}
      {deliver && writer && <Block title="Accept the work"><Act main run={() => post("decide", { action: "accept" })}>Accept this draft</Act></Block>}
      {t.status === "pr_open" && <Block title="PR status"><Body>{t.prState}</Body>{t.prUrl ? <a className="text-sm text-brand underline" href={t.prUrl} target="_blank" rel="noreferrer">Open PR on GitHub</a> : t.pushed?.command && <pre className="overflow-auto rounded-xl bg-ink/6 p-2 text-xs whitespace-pre-wrap wrap-anywhere select-all">{t.pushed.command}</pre>}<div><Act run={() => api.post("refresh-prs")}>Check latest status</Act></div></Block>}
      {t.violations.length > 0 && <Block title="Files outside the allowed scope"><Body>{t.violations.join("\n")}</Body><div><Act run={() => post("grant")}>Allow for this task only</Act></div></Block>}
      {["needs_ceo", "failed", "pr_open"].includes(t.status) && <Block title="Send back for changes"><MessageField label="What needs to change" rows={2} maxLength={4000} value={note} onChange={setNote} pics={pics} setPics={setPics} /><div><Act run={async () => { const pictures = await sendPictures(pics, api); if (pictures && await post("decide", { action: "rework", note, pictures })) { setNote(""); setPics(() => []); } }}>Send back for changes</Act></div></Block>}

      {open && <div className="flex flex-wrap gap-2">{["paused", "failed"].includes(t.status) && !t.violations.length && <Act main run={() => post("resume")}>Continue</Act>}{["queued", "running", "checking"].includes(t.status) && <Act run={() => post("pause")}>Pause task</Act>}{confirm === "cancel" ? <><Act stop run={async () => { await post("cancel"); setConfirm(null); }}>Confirm and delete this working copy</Act><button type="button" className="btn" onClick={() => setConfirm(null)}>Keep task</button></> : <button type="button" className="btn" onClick={() => setConfirm("cancel")}>Cancel task</button>}</div>}

      {!ready && t.criteria.length > 0 && <Block title="Acceptance criteria"><ol className="grid gap-2.5 text-sm">{t.criteria.map((c, i) => <li key={i}><span className={c.passed ? "text-good" : "text-muted"}>{c.passed ? "✓ Passed" : "○ Not passed yet"}</span><Markdown>{c.text}</Markdown>{c.evidence && <Markdown className="mt-1 border-l-2 border-line pl-2 !text-xs text-muted">{c.evidence}</Markdown>}</li>)}</ol></Block>}
      {t.checks.length > 0 && <Block title="Automatic checks">{t.checks.map((c) => <details key={c.name} className="text-sm"><summary className="cursor-pointer">{c.skipped ? "– Skipped" : c.ok ? "✓ Passed" : "✗ Failed"} {c.name}: before {c.before}, after {c.after}</summary><pre className="mt-1 max-h-48 overflow-auto rounded bg-ink/6 p-2 text-xs whitespace-pre-wrap">{c.detail}</pre></details>)}</Block>}
      {t.qa && <Block title={t.qa.verdict === "pass" ? "QA passed" : "QA sent it back"}><Markdown>{t.qa.summary}</Markdown></Block>}
      {t.changes.length > 0 && <Block title={`Files changed: ${t.changes.length}`}>{t.changes.map((c) => <Diff key={c.path} c={c} load={() => api.get(`tasks/${t.id}/diff?path=${encodeURIComponent(c.path)}`)} stamp={t.updatedAt} />)}</Block>}
      {talk.length > 0 && <Block title={`Conversation between employees: ${talk.length} of 8 messages`}>{talk.map((m) => <div key={m.id}><p className="text-sm font-semibold">{who(m.from)} to {who(m.to)}</p><Markdown>{m.text}</Markdown></div>)}</Block>}
      {(t.approach || t.research) && <Block title="Approach and research">{t.approach && <Markdown>{t.approach}</Markdown>}{t.research && <Labelled name="Research">{t.research}</Labelled>}</Block>}
      <Block title="What the CEO wants"><Markdown>{t.brief}</Markdown><Attached ids={t.pictures} api={api} /></Block>
      <Block title="Work log"><Feed tall items={log.map((e) => ({ id: e.id, at: time(e.at), who: who(e.employeeId), text: lineOf(e), bad: e.kind === "error" || e.kind === "denied", soft: e.kind === "thinking" }))} /></Block>
    </>
  );
}
function Diff({ c, load, stamp }: { c: Task["changes"][number]; load: () => Promise<{ diff: string }>; stamp: string }) {
  const [open, setOpen] = useState(false), [text, setText] = useState("");
  useEffect(() => { if (open) load().then((d) => setText(d.diff || "Nothing to show. The working copy may have been deleted."), (e) => setText(e.message)); }, [open, stamp]);
  return <details className="text-sm" onToggle={(e) => setOpen(e.currentTarget.open)}><summary className="cursor-pointer wrap-anywhere">{c.path} <span className="text-good">+{c.added}</span> <span className="text-[#8f2a1d]">-{c.removed}</span></summary>{open && <pre className="mt-1 max-h-96 overflow-auto rounded bg-ink/6 p-2 text-xs leading-5">{text.split("\n").map((l, i) => <span key={i} className={`block ${l.startsWith("+") ? "bg-good/15" : l.startsWith("-") ? "bg-[#9b2f22]/12" : ""}`}>{l || " "}</span>)}</pre>}</details>;
}
