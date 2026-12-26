import type { Role } from "@/server/types";
import { CHATS, SPOTS, VIEWS, deskSpot } from "./office.ts";

/** กิจกรรมช่วงว่างของพนักงาน เวลาเป็นวินาทีที่มีคนดูหน้าเว็บอยู่ ไม่ใช่เวลาจริง */
export type Kind = "cafe" | "game" | "desk" | "walk" | "chat";
export type Rest = { kind: Kind; spot: number; since: number; until: number; /** จุดที่เหลือในการเดินเล่นรอบนี้ */ legs: number };
export type Rests = Record<string, Rest>;
type Who = { id: string; role: Role };
const WEIGHT: Record<Kind, number> = { chat: 4, cafe: 3, game: 3, walk: 3, desk: 2 };
const CAFE = SPOTS.flatMap((s, i) => (s.play === "drink" ? [i] : [])), GAMES = SPOTS.flatMap((s, i) => (["console", "arcade"].includes(s.play) ? [i] : [])), TENNIS = SPOTS.flatMap((s, i) => (s.play === "tennis" ? [i] : []));
/** พักเงียบ ๆ ที่โต๊ะก่อน ช่วงว่างสั้นระหว่างขั้นตอนของงานจึงไม่ทำให้เดินไปมา */
export const PAUSE = 6;
const SETTLED = 8, ALONE = 15;

/** คืนค่าเดิมเมื่อไม่มีใครเปลี่ยนกิจกรรม first คือเปิดหน้าเว็บครั้งแรก ทุกคนจึงอยู่ตามจุดต่าง ๆ แล้ว */
export function nextRests(before: Rests, idle: Who[], now: number, first = false, rnd: () => number = Math.random): Rests {
  const out: Rests = {}, moved = new Set<string>(), between = (a: number, b: number) => a + rnd() * (b - a), pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
  for (const { id } of idle) if (before[id]) out[id] = before[id];
  const taken = (i: number) => Object.values(out).some((r) => r.spot === i), free = (a: readonly number[]) => a.filter((i) => !taken(i));
  const put = (id: string, kind: Kind, spot: number, until: number, legs = 0) => { out[id] = { kind, spot, since: now, until, legs }; moved.add(id); };
  /** ผู้ที่ชวนได้: อยู่กับกิจกรรมเดิมมาสักพัก และไม่ได้กำลังคุยหรือเล่นเป็นคู่ */
  const guests = (id: string) => idle.map((w) => w.id).filter((g) => g !== id && !moved.has(g) && (!out[g] ? first : now - out[g].since >= SETTLED && out[g].kind !== "chat" && !TENNIS.includes(out[g].spot)));
  const start = (w: Who, kind: Kind): boolean => {
    const until = now + (first ? between(6, 40) : between(20, 48));
    if (kind === "desk") { put(w.id, kind, deskSpot(w.role), until); return true; }
    if (kind === "walk") { const v = free(VIEWS); if (!v.length) return false; put(w.id, kind, pick(v), now + between(9, 14), 1 + Math.floor(rnd() * 3)); return true; }
    if (kind === "cafe") { const v = free(CAFE); if (!v.length) return false; put(w.id, kind, pick(v), until); return true; }
    if (kind === "game") {
      const court = free(TENNIS), rest = free(GAMES), g = guests(w.id);
      if (court.length === 1) { put(w.id, kind, court[0]!, until); return true; } // มีคนรอคู่อยู่
      if (court.length === 2 && g.length && (!rest.length || rnd() < 0.5)) { put(w.id, kind, court[0]!, until); put(pick(g), kind, court[1]!, until); return true; }
      if (!rest.length) return false; put(w.id, kind, pick(rest), until); return true;
    }
    const area = CHATS.filter((c) => c.every((i) => !taken(i))), g = guests(w.id); if (!area.length || !g.length) return false;
    const c = pick(area), size = g.length > 1 && rnd() < 0.45 ? 2 : 1; put(w.id, kind, c[0]!, until);
    for (let i = 1; i <= size; i++) put(g.splice(Math.floor(rnd() * g.length), 1)[0]!, kind, c[i]!, until);
    return true;
  };
  for (const w of idle) {
    const r = out[w.id]; if (moved.has(w.id)) continue;
    if (!r && !first) { put(w.id, "desk", deskSpot(w.role), now + PAUSE); continue; }
    if (r) {
      const mates = r.kind === "chat" ? CHATS.find((c) => c.includes(r.spot))! : TENNIS.includes(r.spot) ? TENNIS : null, alone = !!mates && mates.filter(taken).length < 2;
      if (now < r.until && !(alone && (r.kind === "chat" || now - r.since > ALONE))) continue;
      if (r.kind === "walk" && r.legs > 0) { const v = free(VIEWS); if (v.length) { put(w.id, "walk", pick(v), now + between(9, 14), r.legs - 1); continue; } }
    }
    const kinds = (Object.keys(WEIGHT) as Kind[]).filter((k) => k !== r?.kind);
    while (kinds.length) { let at = rnd() * kinds.reduce((n, k) => n + WEIGHT[k], 0); const i = Math.max(0, kinds.findIndex((k) => (at -= WEIGHT[k]) < 0)); if (start(w, kinds.splice(i, 1)[0]!)) break; }
    if (!moved.has(w.id)) start(w, "desk");
  }
  return moved.size || Object.keys(before).length !== Object.keys(out).length ? out : before;
}
