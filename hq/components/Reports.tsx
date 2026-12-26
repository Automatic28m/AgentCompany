import { Download, FileText } from "lucide-react";
import { useState } from "react";
import type { Api } from "@/lib/useCompany";
import type { Employee, State } from "@/server/types";
import { reportFlow } from "@/lib/flow";
import { ShortBar } from "./Flow";
import { Act } from "./Panel";
import { MessageField, type Picture, sendPictures } from "./Pictures";

type Item = State["reports"][number];
const fileName = (t: string) => `${t.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Report"}.pdf`;
async function openPdf(r: Item, api: Api, save: boolean) {
  const tab = save ? null : window.open("", "_blank"), blob = await api.file(`reports/${r.id}/pdf`);
  if (!blob) { tab?.close(); return; }
  const url = URL.createObjectURL(blob);
  if (tab) tab.location.href = url; else { const a = document.createElement("a"); a.href = url; a.download = fileName(r.title); a.click(); }
  setTimeout(() => URL.revokeObjectURL(url), 60_000); if (!r.seen) void api.post(`reports/${r.id}/seen`);
}
export function ReportFile({ r, who, api, stack, jobs }: { r: Item; jobs: State["jobs"]; who: Employee | undefined; api: Api; stack?: boolean }) {
  return (
    <div className={`grid gap-2 text-sm ${stack ? "" : "rounded-xl bg-ink/5 p-3"}`}>
      <div><p className="font-semibold wrap-anywhere">{r.title || r.topic}</p><p className="sub">{who?.name} · {new Date(r.at).toLocaleDateString("en-GB", { dateStyle: "medium" })} · {r.lang === "th" ? "Thai" : "English"}</p></div>
      <ShortBar {...reportFlow(r, jobs)} />
      {r.status === "writing" && <p className="text-muted">In progress. The PDF will appear in your Inbox.</p>}
      {r.status === "failed" && <p className="text-[#8f2a1d] wrap-anywhere">{r.error}</p>}
      {r.status === "failed" && r.title && <div><Act main run={() => api.post(`reports/${r.id}/render`)}>Create the PDF again</Act></div>}
      {r.status === "ready" && <div className="flex flex-wrap gap-2"><Act main run={() => openPdf(r, api, false)}><FileText size={16} aria-hidden />Open PDF</Act><Act run={() => openPdf(r, api, true)}><Download size={16} aria-hidden />Save</Act></div>}
    </div>
  );
}
export function OrderReport({ s, pid, api }: { s: State; pid: string; api: Api }) {
  const team = s.employees.filter((e) => e.projectId === pid), first = team.find((e) => e.role === "writer") ?? team.find((e) => e.role === "pm") ?? team[0];
  const [topic, setTopic] = useState(""), [pics, setPics] = useState<Picture[]>([]), [who, setWho] = useState(""), [lang, setLang] = useState("en"), [layout, setLayout] = useState("pages"), list = s.reports.filter((r) => r.projectId === pid).toReversed();
  return (
    <section className="card grid gap-2"><h3 className="h">PDF reports</h3>
      <MessageField label="What should the report cover?" rows={3} maxLength={3000} value={topic} onChange={setTopic} pics={pics} setPics={setPics} />
      <label className="sub">Written by<select className="field mt-1" value={who || first?.id} onChange={(e) => setWho(e.target.value)}>{team.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.title}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2"><label className="sub">Language<select className="field mt-1" value={lang} onChange={(e) => setLang(e.target.value)}><option value="en">English</option><option value="th">Thai</option></select></label><label className="sub">Page layout<select className="field mt-1" value={layout} onChange={(e) => setLayout(e.target.value)}><option value="pages">Landscape, one point per page</option><option value="document">Portrait document</option></select></label></div>
      <div><Act main disabled={!topic.trim() || !first} run={async () => { const pictures = await sendPictures(pics, api); if (pictures && await api.post("reports", { employeeId: who || first!.id, topic, lang, layout, pictures })) { setTopic(""); setPics(() => []); } }}>Request report</Act></div>
      {list.map((r) => <ReportFile key={r.id} r={r} jobs={s.jobs} who={team.find((e) => e.id === r.employeeId)} api={api} />)}
    </section>
  );
}
