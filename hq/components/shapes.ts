import { BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type V = readonly [number, number, number];
type Pose = { rot?: V; scale?: V };
/** ใส่สีลงในรูปทรงโดยตรง ทุกชิ้นจึงรวมเป็นวัตถุเดียวและใช้วัสดุร่วมกันได้ สีที่สองทำให้ไล่เฉดจากล่างขึ้นบน */
export function paint(g: BufferGeometry, color: string, at: V, { rot = [0, 0, 0], scale = [1, 1, 1] }: Pose = {}, top?: string) {
  const pos = g.getAttribute("position"), n = pos.count, a = new Float32Array(n * 3), low = new Color(color), high = top ? new Color(top) : low, c = new Color();
  g.computeBoundingBox(); const { min, max } = g.boundingBox!;
  for (let i = 0; i < n; i++) { c.lerpColors(low, high, top ? (pos.getY(i) - min.y) / (max.y - min.y || 1) : 0); a.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new BufferAttribute(a, 3)); g.deleteAttribute("uv");
  return g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)));
}
/** ขอบมนเฉพาะชิ้นที่มองเห็น ชิ้นเล็กอย่างแผ่นพื้นและหนังสือใช้กล่องธรรมดาเพื่อลดหน่วยความจำ */
export const box = (size: V, color: string, at: V, r = 0.03, pose?: Pose, top?: string) => paint(r <= 0.012 ? new BoxGeometry(...size) : new RoundedBoxGeometry(...size, r < 0.04 ? 1 : 2, Math.min(r, ...size.map((s) => s / 2.05))), color, at, pose, top);
export const tube = (r: number, h: number, color: string, at: V, top = r, pose?: Pose, tint?: string) => paint(new CylinderGeometry(top, r, h, r > 1 ? 56 : 20), color, at, pose, tint);
export const ball = (r: number, color: string, at: V, scale: V = [1, 1, 1], rot?: V, detail = 18) => paint(new SphereGeometry(r, detail, Math.ceil(detail * 0.7)), color, at, { scale, ...(rot ? { rot } : {}) });
export const dome = (r: number, color: string, at: V, theta: number, rot?: V, scale?: V) => paint(new SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, theta), color, at, { ...(rot ? { rot } : {}), ...(scale ? { scale } : {}) });
export const pill = (r: number, len: number, color: string, at: V, rot?: V) => paint(new CapsuleGeometry(r, len, 6, 12), color, at, rot ? { rot } : {});
export const ring = (r: number, t: number, color: string, at: V, rot?: V, arc = Math.PI * 2, scale?: V) => paint(new TorusGeometry(r, t, 8, 28, arc), color, at, { ...(rot ? { rot } : {}), ...(scale ? { scale } : {}) });
export const lathe = (profile: [number, number][], color: string, at: V, scale?: V, top?: string) => paint(new LatheGeometry(profile.map((p) => new Vector2(...p)), 28), color, at, scale ? { scale } : {}, top);
export function merge(parts: BufferGeometry[]) { const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p)), g = mergeGeometries(flat)!; for (const p of [...parts, ...flat]) p.dispose(); g.computeBoundingSphere(); return g; }
/** วางชุดชิ้นส่วนที่สร้างรอบจุดกำเนิดลงในตำแหน่งจริง */
export const place = (parts: BufferGeometry[], x: number, z: number, turn = 0, y = 0) => parts.map((p) => p.applyMatrix4(new Matrix4().makeRotationY(turn).setPosition(x, y, z)));

export type Label = { texture: CanvasTexture; ratio: number };
const texture = (c: HTMLCanvasElement) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.generateMipmaps = false; t.minFilter = 1006; return t; };
const fontOf = (size: number, weight = 600) => `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`;
/** ป้ายชื่อทรงแคปซูล มีบรรทัดเล็กใต้ชื่อได้ */
export function label(text: string, o: { fg: string; bg?: string; size?: number; edge?: string; sub?: string }): Label {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, size = o.size ?? 40, font = fontOf(size), pad = 4, small = size * 0.66, thin = fontOf(small, 500);
  g.font = thin; const under = o.sub ? g.measureText(o.sub).width : 0; g.font = font; const w = Math.ceil(Math.max(g.measureText(text).width, under) + size * 1.3) + pad * 2, h = Math.ceil(size * (o.sub ? 2.8 : 1.8)) + pad * 2; c.width = w; c.height = h; g.font = font;
  if (o.bg) { g.beginPath(); g.roundRect(pad, pad, w - pad * 2, h - pad * 2, o.sub ? size * 0.9 : h / 2); g.fillStyle = o.bg; g.fill(); if (o.edge) { g.lineWidth = 3; g.strokeStyle = o.edge; g.stroke(); } }
  g.fillStyle = o.fg; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, o.sub ? pad + size * 0.98 : h / 2 + size * 0.06);
  if (o.sub) { g.font = thin; g.globalAlpha = 0.78; g.fillText(o.sub, w / 2, pad + size * 1.97); }
  return { texture: texture(c), ratio: w / h };
}
/** กรอบคำพูดแบบการ์ตูน ตัดบรรทัดตามคำไทย ไม่เกิน 2 บรรทัด */
export function bubble(text: string, tone: "speech" | "work"): Label & { lines: number } {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, size = 36, line = 50, max = 430; g.font = fontOf(size, 500);
  const lines = [""]; for (const { segment } of new Intl.Segmenter("th", { granularity: "word" }).segment(text.replace(/\s+/g, " "))) { if (g.measureText(lines.at(-1)! + segment).width > max && lines.at(-1)) { if (lines.length === 2) { lines[1] += "…"; break; } lines.push(""); } lines[lines.length - 1] += segment; }
  const width = Math.max(...lines.map((l) => g.measureText(l).width)), w = Math.ceil(Math.min(max + 60, width) + 64), h = lines.length * line + 34, tail = 24; c.width = w + 8; c.height = h + tail + 8; g.font = fontOf(size, 500);
  const [bg, fg, edge] = tone === "speech" ? ["#ffffff", "#2b1a12", "#2b1a12"] : ["#fff6e6", "#5a3524", "#c08a5b"], m = w / 2 + 4, b = h + 4;
  g.beginPath(); g.roundRect(4, 4, w, h, 30); g.fillStyle = bg!; g.strokeStyle = edge!; g.lineWidth = 5; g.lineJoin = "round"; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(m - 16, b - 3); g.quadraticCurveTo(m - 4, b + 8, m - 8, b + tail - 3); g.quadraticCurveTo(m + 12, b + 12, m + 18, b - 3); g.fill(); g.beginPath(); g.moveTo(m - 16, b); g.quadraticCurveTo(m - 4, b + 8, m - 8, b + tail - 3); g.quadraticCurveTo(m + 12, b + 12, m + 18, b); g.stroke();
  g.fillStyle = fg!; g.textAlign = "center"; g.textBaseline = "middle"; lines.forEach((l, i) => g.fillText(l, m, 4 + 17 + line * (i + 0.5) + 2, max + 20));
  return { texture: texture(c), ratio: c.width / c.height, lines: lines.length };
}
/** วงไล่จางสำหรับเงาใต้ตัวละครและแสงที่ตกบนพื้น */
export function softDot(): CanvasTexture { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.45, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return texture(c); }
