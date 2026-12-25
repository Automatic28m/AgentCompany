import assert from "node:assert/strict";
import { test } from "node:test";
import { createFrames, type Pace } from "../lib/frames.ts";
import { ROOMS, SPOTS, deskOf, meetingSeat, roomAt, route, seatIdle, type P } from "../lib/office.ts";
import { daylight, lightFrom, sunAt } from "../lib/daylight.ts";
import { steer, damp, dampAngle, roundPath, walk, type Walker } from "../lib/motion.ts";
import { rankEmployees } from "../lib/ranking.ts";
import { ROLES } from "../server/roles.ts";
import type { Employee, Role } from "../server/types.ts";

function sim(draw: (t: number) => Pace) {
  let t = 0, hidden = false; const q: (() => void)[] = [];
  const f = createFrames(draw, { now: () => t, raf: (x) => q.push(x), cancel: () => {}, hidden: () => hidden });
  return { f, run: (ms: number) => { for (const end = t + ms; t < end; t += 1000 / 120) q.splice(0).forEach((x) => x()); }, hide: (v: boolean) => { hidden = v; } };
}
test("ไม่มีความเคลื่อนไหวต้องไม่วาดภาพ", () => { const s = sim(() => 0); s.f.request(); s.run(1000); assert.equal(s.f.count(), 1); });
test("เดินไม่เกิน 60 และนั่งทำงานไม่เกิน 30 ภาพต่อวินาที", () => { for (const [pace, max] of [[2, 60], [1, 30]] as const) { const s = sim(() => pace); s.f.request(); s.run(1000); assert.ok(s.f.count() <= max + 2 && s.f.count() >= max - 3, `${pace}: ${s.f.count()}`); } });
test("ซ่อนแท็บแล้วหยุดวาด และกลับมาวาดได้", () => { const s = sim(() => 2); s.f.request(); s.run(200); const n = s.f.count(); s.hide(true); s.run(1000); assert.equal(s.f.count(), n); s.hide(false); s.f.request(); s.run(200); assert.ok(s.f.count() > n); });
test("ทุกตำแหน่งมีโต๊ะของตนเองในห้องของฝ่าย", () => { const seats = (Object.keys(ROLES) as Role[]).map((r) => { const d = deskOf(r); assert.equal(roomAt(d.seat), d.room); return d.seat.join(); }); assert.equal(new Set(seats).size, seats.length); });
test("เดินข้ามห้องผ่านประตูเท่านั้น", () => {
  const pts: P[] = roundPath([deskOf("hr").seat, ...route(deskOf("hr").seat, meetingSeat(1))]);
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1]!, pts[i]!]; for (let k = 0; k <= 50; k++) { const p: P = [a[0] + ((b[0] - a[0]) * k) / 50, a[1] + ((b[1] - a[1]) * k) / 50], q: P = [a[0] + ((b[0] - a[0]) * (k + 1)) / 50, a[1] + ((b[1] - a[1]) * (k + 1)) / 50]; const [r, s] = [roomAt(p), roomAt(q)]; if (k < 50 && r !== s) { const door = ROOMS[(r ?? s)!].at[0]; assert.ok(Math.abs(p[0] - door) < 0.7, `ทะลุผนังที่ ${p}`); } } }
});

test("เดินด้วยความเร็วที่ค่อยเพิ่มและค่อยลด จนถึงปลายทางพอดี", () => {
  const w: Walker = { at: [0, 0], path: [[4, 0], [4, 3]], speed: 0 }, v: number[] = []; for (let i = 0; i < 400 && w.path.length; i++) { walk(w, 1 / 60); v.push(w.speed); }
  assert.deepEqual(w.at, [4, 3]); assert.ok(v[0]! < 0.5 && Math.max(...v) > 2.5 && v.at(-1)! < 1); for (let i = 1; i < v.length; i++) assert.ok(Math.abs(v[i]! - v[i - 1]!) < 0.3);
});
test("การเคลื่อนไหวให้ผลเท่ากันทุกอัตราภาพ และหันทางที่สั้นกว่า", () => {
  let a = 0, b = 0; for (let i = 0; i < 60; i++) a = damp(a, 1, 5, 1 / 60); for (let i = 0; i < 30; i++) b = damp(b, 1, 5, 1 / 30); assert.ok(Math.abs(a - b) < 1e-9); assert.ok(dampAngle(3, -3, 5, 0.05) > 3);
});
test("จัดอันดับเฉพาะผู้มีข้อมูล และคะแนนเท่ากันได้อันดับเดียวกัน", () => {
  const e = (id: string, runs: number, passed = 0, rejected = 0, quota = 0) => ({ id, stats: { runs, passed, rejected, quota } }) as Employee, team = [e("a", 0), e("b", 4, 1, 1, 0.4), e("c", 4, 3, 0, 0.04), e("d", 9)];
  const at = (m: Parameters<typeof rankEmployees>[1]) => rankEmployees(team, m).map((x) => `${x.employee.id}${x.rank ?? "-"}`);
  assert.deepEqual(at("work"), ["d1", "b2", "c2", "a-"]); assert.deepEqual(at("quality"), ["c1", "b2", "a-", "d-"]); assert.deepEqual(at("thrift"), ["d1", "c2", "b3", "a-"]);
});
test("ดวงอาทิตย์เหนือกรุงเทพฯ ตรงกับเวลาจริง และแสงเปลี่ยนต่อเนื่อง", () => {
  const at = (t: string) => daylight(new Date(`2026-12-25T${t}:00+07:00`)), phases = ["03:00", "06:35", "08:30", "12:15", "15:30", "17:15", "18:10", "21:00"].map((t) => at(t).phase);
  assert.deepEqual(phases, ["Night", "Dawn", "Morning", "Noon", "Afternoon", "Evening", "Dusk", "Night"]);
  assert.ok(Math.abs(sunAt(new Date("2026-12-25T06:42:00+07:00")).elevation) < 1.5, "พระอาทิตย์ขึ้นราว 06:42"); assert.ok(Math.abs(sunAt(new Date("2026-12-25T17:57:00+07:00")).elevation) < 1.5, "พระอาทิตย์ตกราว 17:57");
  const am = lightFrom(at("08:00")), pm = lightFrom(at("16:30")); assert.ok(am[0] > 5 && pm[0] < -5 && am[1] > 0 && pm[1] > 0);
  for (let m = 1; m < 1440; m++) { const t = (k: number) => daylight(new Date(+new Date("2026-12-25T00:00:00+07:00") + k * 60_000)), a = t(m - 1), b = t(m); assert.ok(Math.abs(a.power - b.power) < 0.06 && Math.abs(a.lamp - b.lamp) < 0.04, `แสงกระโดดที่นาที ${m}`); }
});
test("โต๊ะทุกตัวหันหน้าเข้าหาทางเดิน", () => { for (const r of Object.keys(ROLES) as Role[]) { const { desk, seat, face } = deskOf(r); assert.ok(Math.abs(desk[1]) < Math.abs(seat[1]), r); assert.equal(Math.sign(Math.cos(face)), -Math.sign(seat[1]), r); } });
test("พนักงานที่ว่างได้ที่พักไม่ซ้ำ อยู่ที่เดิมเมื่อผู้อื่นเปลี่ยน และผู้ที่กลับมามาเติมที่ว่าง", () => {
  const a = seatIdle(["a", "b", "c", "d"], {}); assert.equal(new Set(Object.values(a)).size, 4); assert.deepEqual([a.c, a.d].map((i) => SPOTS[i!]!.play), ["tennis", "tennis"]);
  const b = seatIdle(["b", "c", "d"], a); assert.deepEqual(b, { b: a.b, c: a.c, d: a.d }); assert.equal(seatIdle(["b", "c", "d", "x"], b).x, a.a);
  const many = Array.from({ length: SPOTS.length + 2 }, (_, i) => `e${i}`); assert.equal(Object.keys(seatIdle(many, {})).length, SPOTS.length); for (const s of SPOTS) assert.equal(roomAt(s.at), "lounge");
});
test("ทุกโต๊ะและทุกที่ประชุมเดินไปกลับห้องพักได้โดยไม่ทะลุผนัง", () => {
  const seats = [...(Object.keys(ROLES) as Role[]).map((r) => deskOf(r).seat), ...[0, 1, 2].map(meetingSeat)];
  for (const spot of SPOTS) for (const seat of seats) for (const [from, to] of [[seat, spot.at], [spot.at, seat]] as const) {
    const pts = roundPath([from, ...route(from, to)]); assert.deepEqual(pts.at(-1), to); let last = roomAt(from);
    for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 20; k++) { const p: P = [pts[i - 1]![0] + ((pts[i]![0] - pts[i - 1]![0]) * k) / 20, pts[i - 1]![1] + ((pts[i]![1] - pts[i - 1]![1]) * k) / 20], now = roomAt(p); if (now !== last) { const r = (now ?? last)!; assert.ok(r === "lounge" || last === "lounge" ? Math.abs(p[1]) < 1 : Math.abs(p[0] - ROOMS[r].at[0]) < 0.7, `ทะลุผนังที่ ${p}`); last = now; } }
  }
});
test("ปุ่มลูกศรเลื่อนตามทิศที่กล้องมอง และแนวทแยงไม่เร็วกว่าแนวตรง", () => {
  const near = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-9, `${a} ≠ ${b}`)), go = (t: number, ...k: string[]) => steer(new Set(k), t);
  near(go(0, "ArrowUp"), [0, -1]); near(go(0, "ArrowRight"), [1, 0]); near(go(Math.PI / 2, "ArrowUp"), [-1, 0]); near(go(Math.PI / 2, "ArrowRight"), [0, -1]);
  near(go(1, "ArrowUp", "ArrowDown"), [0, 0]); assert.ok(Math.abs(Math.hypot(...go(0.4, "ArrowUp", "ArrowLeft")) - 1) < 1e-9);
});
