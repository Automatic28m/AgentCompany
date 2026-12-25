import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Api } from "@/lib/useCompany";

const MAX = 5, SIDE = 2000, LIMIT = 4.5 * 1024 * 1024;
export type Picture = { key: string; blob: Blob; url: string };
/** วาดรูปใหม่ในเบราว์เซอร์: ย่อรูปใหญ่ และตัดข้อมูลแฝง เช่น ตำแหน่งที่ถ่าย ออกก่อนส่ง */
async function prepare(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file), k = Math.min(1, SIDE / Math.max(image.width, image.height)), c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = Math.max(1, Math.round(image.width * k)); c.height = Math.max(1, Math.round(image.height * k));
  const draw = (type: string, q?: number) => { g.clearRect(0, 0, c.width, c.height); if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); } g.drawImage(image, 0, 0, c.width, c.height); return new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("empty"))), type, q)); };
  try { let out = file.type === "image/jpeg" ? await draw("image/jpeg", 0.9) : await draw("image/png"); if (out.size > LIMIT) out = await draw("image/jpeg", 0.85); return out; } finally { image.close(); }
}
/** ส่งรูปทั้งหมดก่อนส่งคำสั่ง คืนค่า null เมื่อส่งไม่สำเร็จ */
export async function sendPictures(pics: Picture[], api: Api): Promise<string[] | null> { const ids: string[] = []; for (const p of pics) { const id = await api.upload(p.blob); if (!id) return null; ids.push(id); } return ids; }

/** ช่องข้อความที่วางรูป ลากรูปมาวาง หรือเลือกไฟล์ได้ */
export function MessageField({ label, value, onChange, pics, setPics, rows, maxLength }: { label: string; value: string; onChange: (v: string) => void; pics: Picture[]; setPics: (f: (old: Picture[]) => Picture[]) => void; rows: number; maxLength: number }) {
  const input = useRef<HTMLInputElement>(null), [note, setNote] = useState(""), [over, setOver] = useState(false), live = useRef(pics); live.current = pics;
  useEffect(() => () => { for (const p of live.current) URL.revokeObjectURL(p.url); }, []);
  const add = async (files: File[]) => {
    const list = files.filter((f) => f.type.startsWith("image/")); setNote(files.length > list.length ? "Only pictures can be attached" : ""); let room = MAX - live.current.length;
    for (const f of list) { if (room <= 0) { setNote(`Attach at most ${MAX} pictures`); break; } try { const blob = await prepare(f); setPics((old) => (old.length >= MAX ? old : [...old, { key: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) }])); room--; } catch { setNote("This picture can't be opened. Use PNG, JPEG or WebP."); } }
  };
  return (
    <div className="grid gap-2" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { if (!e.dataTransfer.types.includes("Files")) return; e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); }}>
      <label className="sub">{label}<textarea className={`field mt-1 ${over ? "outline-2 outline-brand" : ""}`} rows={rows} maxLength={maxLength} value={value} onChange={(e) => onChange(e.target.value)} onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length && !e.clipboardData.getData("text/plain")) { e.preventDefault(); void add(f); } }} /></label>
      {pics.length > 0 && <ul className="flex flex-wrap gap-2">{pics.map((p, i) => <li key={p.key} className="relative"><img src={p.url} alt={`Picture ${i + 1}`} className="size-16 rounded-xl border border-line object-cover" /><button type="button" aria-label={`Remove picture ${i + 1}`} onClick={() => { URL.revokeObjectURL(p.url); setPics((old) => old.filter((x) => x.key !== p.key)); }} className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-ink text-surface"><X size={14} aria-hidden /></button></li>)}</ul>}
      <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn" disabled={pics.length >= MAX} onClick={() => input.current?.click()}><ImagePlus size={16} aria-hidden />Add pictures</button><span className="sub">or paste or drop them here</span></div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {note && <p role="status" className="text-xs text-[#8f2a1d]">{note}</p>}
      {pics.length > 0 && <p className="sub">Employees can see these pictures. Leave out passwords and other people's personal data.</p>}
    </div>
  );
}
/** รูปที่แนบไว้กับคำสั่งเดิม */
export function Attached({ ids, api }: { ids: string[] | undefined; api: Api }) {
  const [urls, setUrls] = useState<string[]>([]), key = (ids ?? []).join();
  useEffect(() => { let off = false; const made: string[] = []; void (async () => { for (const id of key ? key.split(",") : []) { const b = await api.file(`pictures/${id}`); if (off) return; if (b) made.push(URL.createObjectURL(b)); } setUrls([...made]); })(); return () => { off = true; made.forEach((u) => URL.revokeObjectURL(u)); }; }, [key, api.file]);
  return urls.length ? <ul className="flex flex-wrap gap-2">{urls.map((u, i) => <li key={u}><a href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Attached picture ${i + 1}`} className="size-20 rounded-xl border border-line object-cover" /></a></li>)}</ul> : null;
}
