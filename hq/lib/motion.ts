import type { P } from "./office.ts";
/** เข้าใกล้เป้าหมายแบบนุ่มนวล ให้ผลเท่ากันไม่ว่าจะวาดกี่ภาพต่อวินาที */
export const damp = (a: number, b: number, speed: number, dt: number) => b + (a - b) * Math.exp(-speed * dt);
export const dampAngle = (a: number, b: number, speed: number, dt: number) => a + (((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * (1 - Math.exp(-speed * dt));

/** ตัดมุมทางเดินให้โค้ง เพื่อไม่ให้พนักงานหักเลี้ยวเป็นมุมฉาก */
export function roundPath(points: P[], radius = 0.6): P[] {
  const pts = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) > 0.01), out: P[] = pts.slice(0, 1);
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1]!, pts[i]!, pts[i + 1]!], toward = (q: P): P => { const len = Math.hypot(q[0] - b[0], q[1] - b[1]), k = Math.min(radius, len / 2) / len; return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k]; }, s = toward(a), e = toward(c);
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]); }
  }
  if (pts.length > 1) out.push(pts.at(-1)!);
  return out;
}
export const pathLength = (p: P[]) => p.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);

export type Walker = { at: P; path: P[]; speed: number };
/** เร่งตอนออกตัวและผ่อนก่อนถึง คืนทิศที่กำลังเดิน หรือ null เมื่อถึงแล้ว */
export function walk(w: Walker, dt: number, max = 2.9, accel = 5): number | null {
  if (!w.path.length) { w.speed = 0; return null; }
  const rest = pathLength([w.at, ...w.path]); w.speed = Math.max(0.25, Math.min(max, w.speed + accel * dt, Math.sqrt(2 * accel * rest)));
  let left = w.speed * dt, heading = 0;
  while (left > 0 && w.path.length) {
    const [tx, tz] = w.path[0]!, dx = tx - w.at[0], dz = tz - w.at[1], len = Math.hypot(dx, dz); if (len > 1e-4) heading = Math.atan2(dx, dz);
    if (len <= left) { w.at = w.path.shift()!; left -= len; } else { w.at = [w.at[0] + (dx / len) * left, w.at[1] + (dz / len) * left]; left = 0; }
  }
  return heading;
}
export const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
/** ทิศบนพื้นตามปุ่มลูกศรที่กดค้าง เทียบกับทิศที่กล้องมอง ปุ่มตรงข้ามหักล้างกัน และแนวทแยงไม่เร็วกว่าแนวตรง */
export function steer(keys: ReadonlySet<string>, theta: number): [number, number] {
  const on = (k: string) => (keys.has(k) ? 1 : 0), side = on("ArrowRight") - on("ArrowLeft"), ahead = on("ArrowUp") - on("ArrowDown"), n = Math.hypot(side, ahead) || 1, c = Math.cos(theta), s = Math.sin(theta);
  return [(side * c - ahead * s) / n, (-side * s - ahead * c) / n];
}
