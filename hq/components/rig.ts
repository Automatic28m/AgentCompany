import { type PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { ARROWS, damp, dampAngle, steer } from "@/lib/motion";
import { BUILDING } from "@/lib/office";

type View = { theta: number; phi: number; dist: number; x: number; z: number; ox: number; oy: number };
export type Camera = { zoom(k: number): void; turn(bearing: number, quick?: boolean): void; tilt(deg: number, quick?: boolean): void; reset(): void; focus(x: number, z: number): void; read(): Heading; subscribe(f: () => void): () => void };
export type Heading = { bearing: number; tilt: number };
export const TILT = { min: 15, max: 78, home: 50 };
const TURN = -0.36; // มุมเริ่มต้นเห็นกระจกทั้งสองด้าน
const RAD = Math.PI / 180, NEAR = 7, FAR = 100, AIM = { x: BUILDING.mid + 0.3, z: 0 }, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** กล้องที่เลื่อนเข้าหาเป้าหมายอย่างนุ่มนวล: ลากเพื่อหมุน เลื่อนล้อเพื่อซูมเข้าหาเมาส์ Shift+ลากหรือกดปุ่มลูกศรเพื่อเลื่อน และใช้สองนิ้วบนจอสัมผัส */
export function createRig(camera: PerspectiveCamera, el: HTMLElement, wake: () => void) {
  const home = (): View => ({ theta: TURN, phi: TILT.home * RAD, dist: homeDist, ...AIM, ox: goal?.ox ?? 0, oy: goal?.oy ?? 0 });
  let homeDist = 34, goal: View = { theta: TURN, phi: TILT.home * RAD, dist: 34, ...AIM, ox: 0, oy: 0 }, now = { ...goal }, speed = 12, size = [1, 1] as [number, number], touched = false, heading: Heading = { bearing: 0, tilt: TILT.home };
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), subs = new Set<() => void>(), ray = new Raycaster(), floor = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3();
  const set = (v: Partial<View>, s: number) => { Object.assign(goal, v); goal.phi = clamp(goal.phi, TILT.min * RAD, TILT.max * RAD); goal.dist = clamp(goal.dist, NEAR, FAR); goal.x = clamp(goal.x, BUILDING.west, BUILDING.east); goal.z = clamp(goal.z, -8, 8); speed = s; wake(); };
  const apply = () => {
    const s = Math.sin(now.phi); camera.position.set(now.x + now.dist * s * Math.sin(now.theta), now.dist * Math.cos(now.phi), now.z + now.dist * s * Math.cos(now.theta)); camera.lookAt(now.x, 0.4, now.z);
    camera.setViewOffset(size[0], size[1], now.ox, now.oy, size[0], size[1]); camera.updateMatrixWorld();
    const b = ((-now.theta / RAD + 180) % 360 + 360) % 360 - 180, t = now.phi / RAD; if (Math.abs(b - heading.bearing) > 0.2 || Math.abs(t - heading.tilt) > 0.2) { heading = { bearing: b, tilt: t }; subs.forEach((f) => f()); }
  };
  const ground = (x: number, y: number) => { const r = el.getBoundingClientRect(); ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera); return ray.ray.intersectPlane(floor, hit); };
  const zoomAt = (k: number, x: number, y: number, s: number) => { const d = clamp(goal.dist * k, NEAR, FAR), f = 1 - d / goal.dist, p = ground(x, y); touched = true; set({ dist: d, ...(p && f > 0 ? { x: goal.x + (clamp(p.x, BUILDING.west - 1, BUILDING.east + 1) - goal.x) * f, z: goal.z + (clamp(p.z, -9, 9) - goal.z) * f } : {}) }, s); };
  const pan = (dx: number, dy: number) => { const k = goal.dist * 0.0011, c = Math.cos(goal.theta), s = Math.sin(goal.theta); set({ x: goal.x - (dx * c + dy * s) * k, z: goal.z + (dx * s - dy * c) * k }, 16); };
  const fingers = new Map<number, [number, number]>(); let moved = 0;
  const pair = () => { const [a, b] = [...fingers.values()] as [[number, number], [number, number]]; return { len: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  const down = (e: PointerEvent) => { if (e.button === 2) return; if (!fingers.size) moved = 0; fingers.set(e.pointerId, [e.clientX, e.clientY]); };
  const move = (e: PointerEvent) => {
    const old = fingers.get(e.pointerId); if (!old) return; const dx = e.clientX - old[0], dy = e.clientY - old[1]; moved += Math.abs(dx) + Math.abs(dy);
    if (fingers.size === 1) { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (moved < 4) return; if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId); touched = true; if (e.shiftKey || e.buttons === 4) pan(dx, dy); else set({ theta: goal.theta - dx * 0.0055, phi: goal.phi - dy * 0.0042 }, 16); return; }
    if (fingers.size > 2) return; const a = pair(); fingers.set(e.pointerId, [e.clientX, e.clientY]); const b = pair(); touched = true;
    let turn = b.angle - a.angle; if (Math.abs(turn) > Math.PI) turn -= Math.sign(turn) * Math.PI * 2; goal.theta += turn; zoomAt(a.len / (b.len || 1), b.x, b.y, 18); pan(b.x - a.x, b.y - a.y);
  };
  const up = (e: PointerEvent) => { fingers.delete(e.pointerId); };
  const wheel = (e: WheelEvent) => { e.preventDefault(); const d = e.deltaMode ? e.deltaY * 18 : e.deltaY; zoomAt(Math.exp(clamp(d, -240, 240) * (e.ctrlKey ? 0.009 : 0.0016)), e.clientX, e.clientY, 9); };
  const held = new Set<string>(); let reading = false; // กำลังอ่านแผงข้อมูล ปุ่มลูกศรจึงเลื่อนข้อความในแผงแทน
  const inside = (t: EventTarget | null, css: string) => t instanceof Element && !!t.closest(css);
  const look = (e: Event) => { reading = inside(e.target, ".scroll"); }, release = () => held.clear(), keyup = (e: KeyboardEvent) => { held.delete(e.key); };
  const keydown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return release();
    if (!ARROWS.includes(e.key) || e.defaultPrevented || reading || inside(e.target, "input, textarea, select, [contenteditable], [role=menu]")) return;
    e.preventDefault(); held.add(e.key); touched = true; wake();
  };
  /** เลื่อนต่อเนื่องขณะกดปุ่มค้าง มุมกว้างเลื่อนเร็วกว่ามุมใกล้ คืนค่า false เมื่อชนขอบอาคาร */
  const drive = (dt: number) => {
    if (!held.size) return false; const [dx, dz] = steer(held, goal.theta), k = clamp(goal.dist * 0.45, 6, 22) * dt, x = clamp(goal.x + dx * k, BUILDING.west, BUILDING.east), z = clamp(goal.z + dz * k, -8, 8), going = x !== goal.x || z !== goal.z;
    goal.x = x; goal.z = z; if (going) speed = 12; return going;
  };
  addEventListener("keydown", keydown); addEventListener("keyup", keyup); addEventListener("blur", release); addEventListener("pointerdown", look, true); addEventListener("focusin", look);
  el.style.touchAction = "none"; el.addEventListener("pointerdown", down); el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointermove", move); for (const n of ["pointerup", "pointercancel"] as const) window.addEventListener(n, up);
  const api: Camera = {
    zoom: (k) => { touched = true; set({ dist: goal.dist * k }, 6); }, turn: (b, quick) => { touched = true; set({ theta: -b * RAD }, quick ? 20 : 5); }, tilt: (d, quick) => { touched = true; set({ phi: d * RAD }, quick ? 20 : 5); },
    reset: () => { touched = false; set(home(), 5); }, focus: (x, z) => { touched = true; reading = false; set({ x, z, dist: Math.min(goal.dist, 15) }, 4.5); }, read: () => heading, subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
  };
  return {
    api,
    /** ส่วนที่แผงข้อมูลบังอยู่ เพื่อให้สำนักงานอยู่กลางพื้นที่ที่เหลือ */
    frame(w: number, h: number, left: number, bottom: number) { const first = size[0] === 1; size = [w, h]; homeDist = clamp(Math.max(72 / ((w - left) / h), (38 * h) / (h - bottom)), 28, FAR); goal.ox = -left / 2; goal.oy = bottom / 2; if (!touched) goal.dist = homeDist; if (first || calm.matches) { now = { ...goal }; apply(); } speed = 5; wake(); },
    tick(dt: number): boolean {
      const going = drive(dt);
      if (calm.matches) now = { ...goal };
      const far = Math.abs(now.dist - goal.dist) / goal.dist + Math.abs(now.x - goal.x) + Math.abs(now.z - goal.z) + Math.abs(Math.sin((now.theta - goal.theta) / 2)) + Math.abs(now.phi - goal.phi) + (Math.abs(now.ox - goal.ox) + Math.abs(now.oy - goal.oy)) / 100;
      if (!going && far < 0.0015) { now = { ...goal }; apply(); return false; }
      now.theta = dampAngle(now.theta, goal.theta, speed, dt); for (const k of ["phi", "dist", "x", "z", "ox", "oy"] as const) now[k] = damp(now[k], goal[k], speed, dt); apply(); return true;
    },
    dispose() { removeEventListener("keydown", keydown); removeEventListener("keyup", keyup); removeEventListener("blur", release); removeEventListener("pointerdown", look, true); removeEventListener("focusin", look); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("wheel", wheel); for (const n of ["pointerup", "pointercancel"] as const) window.removeEventListener(n, up); subs.clear(); },
  };
}
