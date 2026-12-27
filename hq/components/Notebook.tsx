"use client";
import { type ReactNode, useState } from "react";
import type { Api } from "@/lib/useCompany";
import { ROLES } from "@/server/roles";
import type { Learned, State } from "@/server/types";
import { Labelled, Markdown } from "./Markdown";
import { Act } from "./Panel";

const KIND: Record<Learned["kind"], string> = { decision: "Decision", tried: "Tried", open: "Open question" };
const Entry = ({ n }: { n: Learned }) => <div className="grid gap-1"><p><span className="tag">{KIND[n.kind]}</span></p><Markdown>{n.text}</Markdown>{n.evidence && <p className="sub wrap-anywhere">Evidence: {n.evidence}</p>}</div>;

/** ข้อความที่ CEO แก้ได้ในที่เดิม */
function Editable({ value, label, save, remove, removeLabel, children }: { value: string; label: string; save: (v: string) => Promise<unknown>; remove: () => Promise<unknown>; removeLabel: string; children: ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  if (text !== null) return <li className="grid gap-2 rounded-xl bg-ink/5 p-3"><textarea aria-label={label} className="field [field-sizing:content] max-h-60" rows={2} value={text} onChange={(e) => setText(e.target.value)} /><div className="flex gap-2"><Act main disabled={!text.trim()} run={async () => { if (await save(text)) setText(null); }}>Save</Act><button type="button" className="btn" onClick={() => setText(null)}>Cancel</button></div></li>;
  return <li className="grid gap-2 rounded-xl bg-ink/5 p-3">{children}<div className="flex gap-2"><button type="button" className="btn" onClick={() => setText(value)}>Edit</button><Act run={remove}>{removeLabel}</Act></div></li>;
}
/** รายการที่วิศวกรเสนอ CEO ตัดออกได้ก่อนส่งมอบ */
export const Proposed = ({ notes, drop }: { notes: Learned[]; drop: ((i: number) => Promise<unknown>) | null }) => <ul className="grid gap-2">{notes.map((n, i) => <li key={`${i}-${n.text}`} className="grid gap-2 rounded-xl bg-ink/5 p-3"><Entry n={n} />{drop && <div><Act run={() => drop(i)}>Don't keep this</Act></div>}</li>)}</ul>;

export function Notes({ s, pid, api }: { s: State; pid: string; api: Api }) {
  const list = s.notes.filter((n) => n.projectId === pid).toReversed();
  return list.length ? <ul className="grid gap-2">{list.map((n) => <Editable key={n.id} value={n.text} label="Note" removeLabel="Remove" save={(text) => api.post(`notes/${n.id}/edit`, { text })} remove={() => api.post(`notes/${n.id}/remove`)}><Entry n={n} /><p className="sub">From task #{n.number}</p></Editable>)}</ul> : <p className="text-sm">None yet. Notes are kept when you approve a delivery.</p>;
}
export function Rules({ s, pid, api }: { s: State; pid: string; api: Api }) {
  const all = s.improvements.filter((i) => i.projectId === pid), rules = all.filter((i) => i.status === "approved"), retired = all.filter((i) => i.status === "retired");
  return <>
    {rules.length ? <ul className="grid gap-2">{rules.map((r) => <Editable key={r.id} value={r.rule} label="Rule" removeLabel="Retire" save={(rule) => api.post(`improvements/${r.id}/edit`, { rule })} remove={() => api.post(`improvements/${r.id}/retire`)}><Labelled name={ROLES[r.role].title}>{r.rule}</Labelled>{!!r.history?.length && <details className="text-sm"><summary className="cursor-pointer">Earlier wording: {r.history.length}</summary>{r.history.map((h) => <Markdown key={h.at} className="mt-2 text-muted">{h.rule}</Markdown>)}</details>}</Editable>)}</ul> : <p className="text-sm">None yet</p>}
    {retired.length > 0 && <details className="text-sm"><summary className="cursor-pointer">Retired rules: {retired.length}</summary><div className="mt-2 grid gap-2">{retired.map((r) => <Labelled key={r.id} name={ROLES[r.role].title}>{r.rule}</Labelled>)}</div></details>}
  </>;
}
