import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Markdown } from "./Markdown";

/** เกณฑ์รับงานที่อ่านเป็นรายการ และแก้ได้ทีละข้อ */
export function Criteria({ items, onChange }: { items: string[]; onChange: (v: string[]) => void }) {
  const [at, setAt] = useState<number | null>(null), set = (i: number, v: string) => onChange(items.map((x, k) => (k === i ? v : x))), remove = (i: number) => { onChange(items.filter((_, k) => k !== i)); setAt(null); };
  const done = () => { if (at !== null && !items[at]?.trim()) remove(at); else setAt(null); };
  return (
    <div className="grid gap-2"><p className="sub font-medium">Acceptance criteria</p>
      <ol className="grid gap-2 @xl:grid-cols-2 @4xl:grid-cols-1">{items.map((c, i) => <li key={i} className={`${at === i ? "@xl:col-span-2 @4xl:col-span-1 " : ""}grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-1 rounded-xl bg-ink/5 p-2`}>
        <span className="pt-1 text-sm font-semibold text-muted tabular-nums">{i + 1}.</span>
        {at === i ? <div className="col-span-2 grid gap-2"><textarea autoFocus aria-label={`Criterion ${i + 1}`} className="field [field-sizing:content] max-h-80" rows={3} value={c} onChange={(e) => set(i, e.target.value.replace(/\n+/g, " "))} /><div className="flex gap-2"><button type="button" className="btn" onClick={done}>Done</button><button type="button" className="btn" onClick={() => remove(i)}><Trash2 size={16} aria-hidden />Remove</button></div></div>
          : <><Markdown className="pt-1">{c}</Markdown><button type="button" className="btn-icon size-9" aria-label={`Edit criterion ${i + 1}`} onClick={() => { done(); setAt(i); }}><Pencil size={15} aria-hidden /></button></>}
      </li>)}</ol>
      <div><button type="button" className="btn" disabled={at !== null} onClick={() => { onChange([...items, ""]); setAt(items.length); }}><Plus size={16} aria-hidden />Add a criterion</button></div>
    </div>
  );
}
