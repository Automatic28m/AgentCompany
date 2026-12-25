import { Fragment, type ReactNode, memo } from "react";
import { type Block, type Inline, blocks, inline } from "@/lib/markdown";

const Spans = ({ c }: { c: Inline[] }): ReactNode => c.map((x, i) => x.t === "text" ? <Fragment key={i}>{x.v}</Fragment> : x.t === "code" ? <code key={i} className="code">{x.v}</code> : x.t === "bold" ? <strong key={i} className="font-semibold"><Spans c={x.c} /></strong> : x.t === "italic" ? <em key={i}><Spans c={x.c} /></em> : <a key={i} href={x.href} title={x.href} target="_blank" rel="noreferrer noopener" className="text-brand underline underline-offset-2"><Spans c={x.c} /></a>);
function Piece({ b }: { b: Block }): ReactNode {
  switch (b.t) {
    case "p": return <p>{b.lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}<Spans c={l} /></Fragment>)}</p>;
    case "h": return <p className="mt-1 font-semibold first:mt-0"><Spans c={b.c} /></p>;
    case "list": { const items = b.items.map((x, i) => <li key={i} className="pl-1"><div className="grid grid-cols-[minmax(0,1fr)] gap-1.5"><Pieces c={x} /></div></li>), look = "grid grid-cols-[minmax(0,1fr)] gap-1.5 pl-5 marker:text-muted"; return b.start === null ? <ul className={`list-disc ${look}`}>{items}</ul> : <ol start={b.start} className={`list-decimal ${look}`}>{items}</ol>; }
    case "code": return <pre className="overflow-x-auto rounded-xl bg-ink/6 p-3 text-xs leading-5">{b.v}</pre>;
    case "quote": return <blockquote className="grid gap-1.5 border-l-2 border-line pl-3 text-muted"><Pieces c={b.c} /></blockquote>;
    case "table": return <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{b.head.map((h, i) => <th key={i} className="border-b border-line p-1.5 font-semibold"><Spans c={h} /></th>)}</tr></thead><tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((v, k) => <td key={k} className="border-b border-line p-1.5 align-top"><Spans c={v} /></td>)}</tr>)}</tbody></table></div>;
    case "hr": return <hr className="border-line" />;
  }
}
const Pieces = ({ c }: { c: Block[] }) => c.map((b, i) => <Piece key={i} b={b} />);
/** ข้อความยาวจากพนักงาน */
export const Markdown = memo(function Markdown({ children, className = "" }: { children: string; className?: string }) { return <div className={`grid grid-cols-[minmax(0,1fr)] gap-2 text-sm leading-relaxed wrap-anywhere ${className}`}><Pieces c={blocks(children)} /></div>; });
/** ข้อความสั้นในบรรทัดเดียวกับข้อความอื่น */
export const Line = ({ children }: { children: string }) => <Spans c={inline(children)} />;
/** หัวข้อกำกับกับเนื้อหา */
export const Labelled = ({ name, children }: { name: string; children: string }) => <div className="grid gap-0.5"><p className="sub font-medium">{name}</p><Markdown>{children}</Markdown></div>;
