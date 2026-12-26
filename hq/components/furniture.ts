import type { BufferGeometry } from "three";
import { BUILDING, COLORS, ROOMS, SPOTS, ceoDesk, ceoSeat, deskOf, meetingSeat, sizeOf, type RoomId } from "@/lib/office";
import type { Role } from "@/server/types";
import { ball, box, lathe, merge, paint, pill, place, ring, tube, type V } from "./shapes";

/** ไม้เชอร์รี ผนังครีม หินสีเข้ม และผ้าสีอ่อน ตามสำนักงานของ Notion ที่ซานฟรานซิสโก */
const W = { dark: "#46301f", cherry: "#71482f", mid: "#8d6242", honey: "#b98a5c", cream: "#f3e6d0", wall: "#dcc6a2", glow: "#fff1d6", linen: "#efe3cf", cane: "#dcb888", leather: "#8a5233", stone: "#6a5a50", brass: "#c79a55", ink: "#33241c" };
type Parts = BufferGeometry[];
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const shade = (hex: string, k: number) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("")}`;
const legs = (w: number, d: number, h: number, color = W.dark, r = 0.035) => [-1, 1].flatMap((a) => [-1, 1].map((b) => tube(r * 0.65, h, color, [(a * w) / 2, h / 2, (b * d) / 2], r)));

const LEAF = ["#50683f", "#627c4a", "#3f5836", "#748c58"];
const potted = (pot: string): Parts => [lathe([[0, 0], [0.2, 0], [0.27, 0.12], [0.29, 0.38], [0.25, 0.42], [0.23, 0.38], [0, 0.36]], pot, [0, 0, 0], undefined, shade(pot, 1.06)), tube(0.235, 0.03, "#4a3426", [0, 0.375, 0])];
/** ไม้พุ่ม: ใบโค้งออกจากกลางกระถางรอบทิศ */
function plant(h = 1, pot = W.cream): Parts {
  const out = potted(pot);
  for (let i = 0; i < 14; i++) {
    const lean = 0.12 + (i / 14) * 0.95, len = (0.36 - (i / 14) * 0.08) * h, g = ball(1, LEAF[i % 4]!, [0, len * 0.94, 0], [0.1 * h, len, 0.028], undefined, 12);
    g.rotateX(lean); g.rotateY(i * 2.4); g.translate(0, 0.36, 0); out.push(g);
  }
  return out;
}
/** ต้นไม้ในร่ม: ลำต้น กิ่ง และพุ่มใบกลม */
function tree(h = 1, pot = W.cream): Parts {
  const out = potted(pot), top = 0.36 + 0.95 * h; out.push(tube(0.05, 0.95 * h, "#7a5638", [0, 0.36 + 0.475 * h, 0], 0.035));
  for (const [i, [x, y, z, r]] of ([[0, 0.12, 0, 0.36], [0.27, -0.06, 0.08, 0.27], [-0.25, -0.02, 0.12, 0.28], [0.04, -0.08, -0.27, 0.27], [0.08, 0.36, 0.03, 0.25]] as const).entries()) out.push(paint(ball(r * h, LEAF[i % 4]!, [0, 0, 0], [1, 0.88, 1], undefined, 16), shade(LEAF[i % 4]!, 0.9), [x * h, top + y * h, z * h], {}, shade(LEAF[i % 4]!, 1.32)));
  return out;
}
const books = (w: number, h: number): Parts => { const out: Parts = []; for (let x = -w / 2; x < w / 2 - 0.05;) { const t = 0.045 + rnd() * 0.045; if (rnd() < 0.12) { x += 0.12; continue; } const bh = h * (0.62 + rnd() * 0.32); out.push(box([t, bh, 0.19], pick(["#a8433a", "#d9a13d", "#e9dcc4", "#3f6f73", "#c46a4a", "#6b7d55", "#2f3a4d", "#d8b48a", "#8b5a7a", "#f2ead8"]), [x + t / 2, bh / 2, 0], 0.008)); x += t + 0.006; } return out; };
function bookcase(w: number, h: number, glow: Parts, x: number, z: number, turn: number): Parts {
  const rows = Math.round(h / 0.52), out: Parts = [box([w, h, 0.05], shade(W.dark, 0.8), [0, h / 2, -0.15]), box([w + 0.1, 0.07, 0.42], W.cherry, [0, h, 0]), box([w, 0.1, 0.36], W.dark, [0, 0.05, 0])];
  for (const s of [-1, 0, 1]) out.push(box([0.06, h, 0.36], W.cherry, [(s * w) / 2, h / 2, 0]));
  for (let r = 0; r < rows; r++) { const y = 0.1 + (r * (h - 0.12)) / rows; out.push(box([w, 0.04, 0.34], W.mid, [0, y, 0])); for (const s of [-1, 1]) out.push(...place(books(w / 2 - 0.2, 0.42), (s * w) / 4, 0.02, 0, y + 0.02)); if (r) glow.push(...place([box([w - 0.12, 0.016, 0.03], "#ffd795", [0, y - 0.03, 0.13], 0.005)], x, z, turn)); }
  return place(out, x, z, turn);
}
const chair = (cushion = W.linen): Parts => [
  ...legs(0.46, 0.44, 0.46), box([0.56, 0.05, 0.54], W.cherry, [0, 0.46, 0], 0.02), box([0.52, 0.09, 0.5], cushion, [0, 0.52, 0], 0.045),
  pill(0.028, 0.62, W.cherry, [-0.27, 0.78, -0.26], [-0.12, 0, 0]), pill(0.028, 0.62, W.cherry, [0.27, 0.78, -0.26], [-0.12, 0, 0]), pill(0.03, 0.5, W.cherry, [0, 1.07, -0.3], [0, 0, Math.PI / 2]), box([0.48, 0.38, 0.025], W.cane, [0, 0.83, -0.27], 0.01, { rot: [-0.12, 0, 0] }),
  ...[-1, 1].map((s) => pill(0.025, 0.36, W.cherry, [s * 0.3, 0.74, -0.04], [Math.PI / 2, 0, 0])),
];
const laptop = (): Parts => [box([0.52, 0.025, 0.34], "#d9cbb8", [0, 0, 0], 0.01), box([0.52, 0.34, 0.02], "#cdbda8", [0, 0.16, 0.2], 0.01, { rot: [0.25, 0, 0] }), ball(0.028, W.cream, [0, 0.17, 0.222], [1, 1, 0.4], undefined, 10)];
const monitor = (accent: string): Parts => [box([0.74, 0.46, 0.05], W.cream, [0, 0.42, 0], 0.03), box([0.7, 0.42, 0.012], "#2b2430", [0, 0.42, -0.026], 0.01), ball(0.045, accent, [0, 0.42, 0.028], [1, 1, 0.3], undefined, 12), tube(0.025, 0.22, W.brass, [0, 0.13, 0.02]), tube(0.13, 0.02, W.brass, [0, 0.01, 0])];
const lamp = (glow: Parts, x: number, z: number, y: number): Parts => { glow.push(ball(0.15, "#ffe2ad", [x, y + 0.31, z], [1, 0.62, 1])); return place([tube(0.09, 0.025, W.brass, [0, 0.012, 0]), tube(0.018, 0.28, W.brass, [0, 0.15, 0])], x, z, 0, y); };
function desk(x: number, z: number, accent: string, i: number, glow: Parts, turn: number, burl = false): Parts {
  const top = burl ? W.honey : W.mid, side = i % 2 ? -1 : 1, out: Parts = [box([2.0, 0.07, 0.98], top, [0, 0.8, 0], 0.03, {}, shade(top, 1.12)), box([1.9, 0.12, 0.88], W.cherry, [0, 0.71, 0], 0.02), ...legs(1.74, 0.74, 0.68), box([0.4, 0.3, 0.7], W.cherry, [side * 0.72, 0.52, 0], 0.03), tube(0.018, 0.12, W.brass, [side * 0.72, 0.56, 0.36], undefined, { rot: [0, 0, Math.PI / 2] })];
  out.push(...place(laptop(), 0, -0.02, 0, 0.85), ...place(monitor(accent), side * 0.66, 0.1, side * -0.35, 0.835), ...place(books(0.3, 0.26), side * -0.78, 0.22, 0, 0.835), tube(0.045, 0.1, accent, [side * -0.42, 0.885, 0.12], 0.05), ring(0.032, 0.009, accent, [side * -0.42 + 0.055, 0.885, 0.12]));
  if (i % 3 === 0) out.push(...place(plant(0.34, accent).map((p) => p.scale(0.5, 0.5, 0.5)), side * -0.78, -0.2, 0, 0.835));
  const light: Parts = [], stand = lamp(light, side * -0.62, -0.24, 0.835); if (i % 3) out.push(...stand); glow.push(...place(light, x, z, turn)); return place(out, x, z, turn);
}
const rug = (x: number, z: number, w: number, d: number, a: string, b: string, c: string): Parts => [box([w, 0.02, d], a, [x, 0.052, z], 0.01), box([w - 0.3, 0.02, d - 0.3], b, [x, 0.056, z], 0.01), box([w - 0.5, 0.02, d - 0.5], a, [x, 0.06, z], 0.01), ...(w > d ? [-1.2, 0, 1.2].map((k) => [k, 0] as const) : [-0.95, 0, 0.95].map((k) => [0, k] as const)).map(([a, b]) => box([0.42, 0.012, 0.42], c, [x + a, 0.066, z + b], 0.005, { rot: [0, Math.PI / 4, 0] }))];
const disc = (x: number, z: number, r: number, a: string, b: string): Parts => [tube(r, 0.02, a, [x, 0.052, z]), tube(r - 0.18, 0.02, b, [x, 0.056, z]), tube(r - 0.3, 0.02, a, [x, 0.06, z])];
const sofa = (w: number, color: string): Parts => [box([w, 0.26, 0.86], color, [0, 0.3, 0], 0.12), box([w, 0.52, 0.26], color, [0, 0.58, -0.34], 0.13), ...[-1, 1].map((s) => box([0.24, 0.42, 0.86], color, [(s * (w - 0.2)) / 2, 0.44, 0], 0.12)), ...[-1, 1].map((s) => box([w / 2 - 0.26, 0.16, 0.62], shade(color, 1.04), [(s * (w - 0.46)) / 4, 0.48, 0.06], 0.07)), ...legs(w - 0.3, 0.6, 0.18), box([0.38, 0.36, 0.13], "#b9603f", [-w / 2 + 0.42, 0.68, -0.12], 0.06, { rot: [-0.25, 0.3, 0.1] }), box([0.34, 0.32, 0.12], "#d3a24a", [w / 2 - 0.42, 0.66, -0.12], 0.06, { rot: [-0.25, -0.3, -0.1] })];
const lounge = (): Parts => [box([0.72, 0.05, 0.66], W.cherry, [0, 0.34, 0.02], 0.02, { rot: [-0.14, 0, 0] }), box([0.66, 0.15, 0.6], W.leather, [0, 0.42, 0.03], 0.07, { rot: [-0.14, 0, 0] }), box([0.7, 0.72, 0.05], W.cherry, [0, 0.76, -0.4], 0.02, { rot: [-0.42, 0, 0] }), box([0.64, 0.36, 0.14], W.leather, [0, 0.64, -0.31], 0.07, { rot: [-0.42, 0, 0] }), box([0.64, 0.34, 0.14], W.leather, [0, 0.98, -0.46], 0.07, { rot: [-0.42, 0, 0] }), ...[-1, 1].map((s) => box([0.1, 0.06, 0.5], W.leather, [s * 0.41, 0.62, 0], 0.03)), tube(0.04, 0.24, W.ink, [0, 0.18, 0]), ...[0, 1, 2, 3, 4].map((k) => pill(0.022, 0.32, W.ink, [Math.cos(k * 1.257) * 0.17, 0.06, Math.sin(k * 1.257) * 0.17], [0, -k * 1.257, Math.PI / 2]))];
const table = (r: number, h: number, color = W.mid): Parts => [tube(r, 0.06, color, [0, h, 0], r, {}, shade(color, 1.12)), lathe([[r * 0.42, 0], [r * 0.4, 0.05], [r * 0.12, 0.12], [r * 0.1, h * 0.6], [r * 0.24, h]], W.cherry, [0, 0, 0])];
const floorLamp = (glow: Parts, x: number, z: number): Parts => { glow.push(paint(ball(0.27, "#ffe4b3", [0, 0, 0], [1, 0.72, 1]), "#ffd79a", [x, 1.72, z], {}, "#fff2d4")); return place([tube(0.2, 0.03, W.brass, [0, 0.05, 0]), tube(0.02, 1.55, W.brass, [0, 0.82, 0])], x, z); };
const art = (w: number, h: number, colors: V | string[], x: number, y: number, z: number, turn = 0): Parts => place([box([w + 0.1, h + 0.1, 0.05], W.dark, [0, 0, 0], 0.012), box([w, h, 0.02], W.cream, [0, 0, 0.03], 0.005), ball(w * 0.2, String(colors[0]), [-w * 0.13, h * 0.1, 0.042], [1, 1, 0.05]), box([w * 0.42, h * 0.3, 0.008], String(colors[1]), [w * 0.12, -h * 0.17, 0.045], 0.003), ring(w * 0.13, 0.014, String(colors[2]), [w * 0.2, h * 0.18, 0.045], undefined, Math.PI)], x, z, turn, y);

const H = 3.2;
/** ช่วงกระจกของผนังที่มองเห็นเมือง */
export const GLASS = { y: 1.68, h: 2.36 };
/** ผนังสูง: แผ่นไม้เชอร์รีครึ่งล่าง ผนังครีมครึ่งบนที่สว่างจากแสงซ่อนใต้บัวไม้ */
function tallWall(len: number, glow: Parts, gaps: [number, number][] = []): Parts {
  const out: Parts = [box([len, 1.15, 0.16], W.cherry, [0, 0.575, 0], 0.01, {}, shade(W.cherry, 1.12)), box([len, 0.06, 0.24], W.dark, [0, 1.17, 0.01], 0.015), box([len, 0.14, 0.2], W.dark, [0, 0.07, 0.01], 0.01), box([len, H - 1.2, 0.12], W.wall, [0, (H + 1.2) / 2, 0], 0.005, {}, W.glow), box([len, 0.16, 0.34], W.cherry, [0, H, 0.06], 0.02)];
  for (let x = -len / 2 + 0.5; x < len / 2; x += 1) if (!gaps.some(([c, w]) => Math.abs(x - c) < w / 2)) out.push(box([0.76, 0.74, 0.03], shade(W.cherry, 1.16), [x, 0.64, 0.085], 0.012));
  glow.push(box([len - 0.1, 0.035, 0.05], "#ffe3ad", [0, H - 0.1, 0.17], 0.01)); return out;
}
/** ผนังกระจกสูงกรอบไม้ มองเห็นแม่น้ำ มีม่านโปร่งคั่นเป็นช่วง */
function glassWall(len: number, bays: number, glow: Parts): Parts {
  const top = GLASS.y + GLASS.h / 2, low = GLASS.y - GLASS.h / 2, out: Parts = [box([len, low, 0.2], W.cherry, [0, low / 2, 0], 0.01, {}, shade(W.cherry, 1.12)), box([len, 0.07, 0.34], W.dark, [0, low, 0.04], 0.02), box([len, H - top, 0.16], W.cherry, [0, (H + top) / 2, 0], 0.01), box([len, 0.16, 0.36], W.cherry, [0, H, 0.06], 0.02), box([len, 0.04, 0.08], W.dark, [0, top - 0.42, 0.06], 0.01)];
  for (let i = 0; i <= bays; i++) { const x = -len / 2 + (i * len) / bays, end = i === 0 || i === bays; out.push(box([end ? 0.3 : 0.16, H, 0.24], W.dark, [x + (i === 0 ? 0.15 : i === bays ? -0.15 : 0), H / 2, 0], 0.02)); if (i < bays) out.push(box([0.05, GLASS.h, 0.08], W.dark, [x + len / bays / 2, GLASS.y, 0.05], 0.01)); if (!end && i % 2 === 0) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) out.push(pill(0.05, 2.36, k % 2 ? "#f7eddc" : "#eaddc6", [x + s * (0.15 + k * 0.08), 1.68, 0.17 + (k % 2) * 0.03])); }
  glow.push(box([len - 0.1, 0.035, 0.05], "#ffe3ad", [0, H - 0.1, 0.19], 0.01)); return out;
}
const board = (glow: Parts, x: number, z: number, turn: number, w = 1.9): Parts => {
  const bars = [0.3, 0.52, 0.4, 0.7, 0.86]; glow.push(...place([box([w - 0.08, 1.02, 0.01], "#fbf3e4", [0, 0, 0.035], 0.004), ...bars.map((b, i) => box([0.13, b * 0.7, 0.012], ["#c08a5b", "#8a4b2f", "#d3a24a", "#c46a4a", "#5a3524"][i]!, [-w * 0.32 + i * 0.2, -0.36 + b * 0.35, 0.045], 0.003)), ring(0.2, 0.05, "#d3a24a", [w * 0.27, 0.12, 0.045], undefined, 4.4, [1, 1, 0.1]), ring(0.2, 0.05, "#8a4b2f", [w * 0.27, 0.12, 0.045], [0, 0, 4.5], 1.7, [1, 1, 0.1]), box([0.5, 0.03, 0.01], W.honey, [w * 0.27, -0.28, 0.045], 0.003)], x, z, turn, 1.72));
  return place([box([w, 1.12, 0.06], W.dark, [0, 1.72, 0], 0.03)], x, z, turn);
};
function cafe(glow: Parts): Parts { // บาร์กาแฟในห้องพัก
  const out: Parts = [box([0.6, 0.96, 1.5], W.cherry, [0, 0.5, 0], 0.05, {}, W.mid), box([0.74, 0.07, 1.64], "#f1e9dc", [0, 1.0, 0], 0.03), box([0.42, 0.38, 0.5], "#c9a36a", [0, 1.23, -0.36], 0.06), box([0.36, 0.05, 0.44], W.ink, [0.02, 1.07, -0.36]), tube(0.03, 0.12, W.ink, [0.16, 1.2, -0.36])];
  for (let i = 0; i < 5; i++) out.push(tube(0.045, 0.08, ["#f3e6d0", "#c46a4a", "#d3a24a", "#6b7d55", "#efe3cf"][i]!, [0.02 + (i % 2) * 0.13, 1.08, 0.1 + i * 0.13], 0.055));
  glow.push(box([0.02, 0.03, 1.4], "#ffdca0", [-19.24, 0.93, -0.9], 0.005)); return out;
}

/** ห้องพัก: โต๊ะกาแฟริมแม่น้ำ บาร์กาแฟ ปิงปอง โซฟาเล่นเกม และตู้เกม */
function lounging(glow: Parts): Parts {
  const out: Parts = [], { west } = BUILDING;
  for (let i = 0; i < 7; i++) for (let k = 0; k < 6; k++) out.push(box([0.98, 0.02, 0.98], (i + k) % 2 ? "#7f8f6d" : "#efe2c8", [west + 0.5 + i, 0.05, -7.3 + k], 0.005)); // พื้นลายหมากรุกของมุมกาแฟ
  for (const x of [-18.4, -14.7]) out.push(...place(table(0.62, 0.74, W.honey), x, -5), tube(0.05, 0.12, W.brass, [x + 0.1, 0.83, -5.05]), ball(0.09, "#d8587a", [x + 0.1, 0.95, -5.05], [1, 0.8, 1], undefined, 10), tube(0.16, 0.015, W.cream, [x - 0.24, 0.78, -4.9]), ball(0.07, "#c98a4b", [x - 0.24, 0.81, -4.9], [1.3, 0.7, 0.9], undefined, 10));
  SPOTS.forEach((s) => { if (s.play === "drink" && s.sit) out.push(...place(chair(s.at[0] < -16 ? "#c98d5c" : W.linen), s.at[0], s.at[1] + (s.at[1] < -5 ? 0.02 : -0.02), s.at[1] < -5 ? 0 : Math.PI)); });
  out.push(...place(cafe(glow), -19.52, -0.9), ...place(tree(1.2, "#b9704a"), -19.4, -7.15), ...place(plant(1.05), -13.6, -7.15), ...floorLamp(glow, -13.6, -2.0));
  // ปิงปอง
  out.push(...rug(-18.35, 3.15, 2.5, 4.9, "#6f7d5a", "#e4d2ae", "#c08a5b"), box([1.5, 0.06, 2.6], "#3f6f73", [-18.35, 0.78, 3.15], 0.02), box([1.5, 0.004, 0.04], W.cream, [-18.35, 0.812, 1.88], 0.001), box([1.5, 0.004, 0.04], W.cream, [-18.35, 0.812, 4.42], 0.001), box([0.03, 0.004, 2.6], W.cream, [-18.35, 0.812, 3.15], 0.001), box([1.66, 0.15, 0.02], "#fbf3e4", [-18.35, 0.89, 3.15], 0.005), ...place(legs(1.2, 2.1, 0.76, W.dark, 0.05), -18.35, 3.15));
  // โซฟาและจอเกม
  out.push(...rug(-14.9, 5.75, 2.9, 1.7, "#8f5a42", "#e4cda8", "#d3a24a"), ...place(sofa(2.5, "#5f7f86"), -14.9, 4.4), box([1.9, 0.4, 0.42], W.cherry, [-14.9, 0.24, 7.25], 0.03, {}, W.mid), box([1.5, 0.86, 0.07], W.ink, [-14.9, 0.94, 7.3], 0.03), tube(0.1, 0.1, W.ink, [-14.9, 0.48, 7.3]));
  glow.push(box([1.4, 0.76, 0.01], "#7fc4c0", [-14.9, 0.94, 7.258], 0.004), box([1.4, 0.2, 0.012], "#5f9a55", [-14.9, 0.66, 7.256], 0.004), box([0.16, 0.16, 0.014], "#e0703f", [-15.2, 0.86, 7.255], 0.004), box([0.14, 0.14, 0.014], "#f2c84b", [-14.6, 1.05, 7.255], 0.004));
  // ตู้เกม
  out.push(...place([box([0.86, 0.95, 0.7], "#a8433a", [0, 0.5, -0.05], 0.03, {}, "#c46a4a"), box([0.86, 0.95, 0.4], "#a8433a", [0, 1.4, -0.2], 0.03, {}, "#c46a4a"), box([0.86, 0.06, 0.42], W.ink, [0, 1.0, 0.16], 0.02, { rot: [0.2, 0, 0] }), tube(0.018, 0.14, W.brass, [-0.18, 1.08, 0.16]), ball(0.045, "#f2c84b", [-0.18, 1.17, 0.16], undefined, undefined, 10), ...[0, 1, 2].map((k) => tube(0.03, 0.03, ["#f2c84b", "#7fc4c0", "#efe3cf"][k]!, [0.08 + k * 0.1, 1.045, 0.18]))], -19.45, 6.8, Math.PI / 2));
  glow.push(...place([box([0.66, 0.5, 0.02], "#2f3a6b", [0, 1.4, 0.012], 0.005), box([0.12, 0.12, 0.022], "#f2c84b", [-0.12, 1.45, 0.014], 0.004), box([0.3, 0.05, 0.022], "#e0703f", [0.08, 1.27, 0.014], 0.004), box([0.72, 0.16, 0.03], "#ffd795", [0, 1.78, 0.012], 0.01)], -19.45, 6.8, Math.PI / 2));
  out.push(...place(tree(1.1, "#efe3cf"), -13.55, 2.0), ...[-1, 1].flatMap((s) => [box([0.2, 0.95, 0.16], W.dark, [-13, 0.475, s * 1.4], 0.03), ball(0.085, W.brass, [-13, 1.0, s * 1.4])]), box([7, 0.4, 0.14], W.cherry, [-16.5, 0.2, 7.8], 0.02), box([7.1, 0.05, 0.22], W.dark, [-16.5, 0.42, 7.8], 0.02));
  return out;
}
/** ของในมือขณะพัก แขนชี้ลงจากหัวไหล่ */
export const holding = () => ({
  drink: merge([tube(0.055, 0.12, "#f3e6d0", [0, -0.47, 0.07], 0.065), tube(0.056, 0.004, "#5a3524", [0, -0.409, 0.07]), ring(0.036, 0.01, "#f3e6d0", [0.07, -0.47, 0.07])]),
  tennis: merge([tube(0.02, 0.16, W.honey, [0, -0.52, 0.02]), tube(0.115, 0.025, "#a8433a", [0, -0.68, 0.02], undefined, { rot: [Math.PI / 2, 0, 0] })]),
  console: merge([box([0.26, 0.06, 0.13], W.ink, [0.16, -0.46, 0.06], 0.025), ball(0.02, "#e0703f", [0.24, -0.43, 0.08], undefined, undefined, 8)]),
  tablet: merge([box([0.4, 0.024, 0.29], W.ink, [0, 0, 0], 0.02), box([0.355, 0.006, 0.245], "#cfe6ee", [0, 0.013, 0], 0.01), box([0.2, 0.004, 0.022], "#e0703f", [-0.06, 0.018, 0.08], 0.001), ...[0.03, -0.02, -0.07].map((z, i) => box([0.29 - i * 0.05, 0.004, 0.016], "#5b7f8c", [-0.015 - i * 0.025, 0.018, z], 0.001))]),
  ball: merge([ball(0.045, "#fffaf0", [0, 0, 0], undefined, undefined, 12)]),
});

export type Shell = "north" | "west" | "east";
export type Mesh2 = { solid: BufferGeometry; glow: BufferGeometry };
/** ส่วนกลางรวมเป็นวัตถุเดียว ส่วนผนังสูงแยก 3 ด้าน เพื่อซ่อนด้านที่บังกล้อง */
export function officeModel(): { main: Mesh2; walls: Record<Shell, Mesh2>; pools: { at: V; size: [number, number] }[] } {
  seed = 7; const out: Parts = [], glow: Parts = [], X = BUILDING.east, Z = BUILDING.z, mid = BUILDING.mid;
  out.push(box([35.2, 0.34, 17.6], W.cream, [mid, -0.22, 0], 0.16), box([34.4, 0.08, 16.8], W.mid, [mid, -0.04, 0], 0.03));
  for (let x = -13; x < 13; x += 1) for (const z of [-0.93, 0, 0.93]) out.push(box([0.97, 0.03, 0.9], shade(W.stone, 0.92 + rnd() * 0.18), [x + 0.5, 0.012, z], 0.012)); // ทางเดินปูหิน
  for (const id of Object.keys(ROOMS) as RoomId[]) {
    const [x, z] = ROOMS[id].at, { w, d } = sizeOf(id), rows = Math.round(d / 0.457), side = z < 0 ? 1 : -1; // side ชี้ไปทางเดิน
    for (let r = 0; r < rows; r++) { let left = -w / 2; const pz = z - d / 2 + (r + 0.5) * (d / rows); while (left < w / 2 - 0.01) { const len = Math.min(1.6 + rnd() * 1.6, w / 2 - left); out.push(box([len - 0.012, 0.035, d / rows - 0.012], shade("#b89169", 0.9 + rnd() * 0.2), [x + left + len / 2, 0.022, pz], 0.006)); left += len; } }
    if (id === "lounge") continue;
    for (const s of [-1, 1]) { out.push(box([w / 2 - 0.95, 0.42, 0.14], W.cherry, [x + s * (w / 4 + 0.475), 0.21, z + side * (d / 2)], 0.02), box([w / 2 - 0.9, 0.05, 0.22], W.dark, [x + s * (w / 4 + 0.475), 0.44, z + side * (d / 2)], 0.02), box([0.16, 0.95, 0.2], W.dark, [x + s * 0.95, 0.475, z + side * (d / 2)], 0.03), ball(0.085, W.brass, [x + s * 0.95, 1.0, z + side * (d / 2)])); }
    for (const s of [-1, 1]) if (x + (s * w) / 2 < 12.9) out.push(box([0.14, 1.0, d], W.cherry, [x + (s * w) / 2, 0.5, z], 0.02, {}, shade(W.cherry, 1.15)), box([0.22, 0.06, d + 0.1], W.dark, [x + (s * w) / 2, 1.02, z], 0.02));
    if (z > 0) out.push(box([w, 0.4, 0.14], W.cherry, [x, 0.2, z + d / 2], 0.02), box([w + 0.1, 0.05, 0.22], W.dark, [x, 0.42, z + d / 2], 0.02));
  }
  (Object.keys(COLORS) as Role[]).forEach((role, i) => { const { desk: [x, z], seat, face } = deskOf(role); out.push(...desk(x, z, COLORS[role], i, glow, face), ...place(chair(i % 2 ? W.linen : "#d9b48a"), seat[0], seat[1] + (face ? -0.02 : 0.02), face)); });
  // ห้องฝ่าย
  out.push(...rug(-9, -5.1, 1.5, 3.2, "#8f5a42", "#e4cda8", "#d3a24a"), ...rug(0, -5.1, 1.5, 3.2, "#5f6b4c", "#e4d2ae", "#c08a5b"), ...rug(9, -5.1, 1.5, 3.2, "#a9713f", "#f0dfc0", "#8a4b2f"));
  out.push(...place(sofa(2.0, "#e6d6bd"), 2.6, -7.0), ...place(table(0.36, 0.42), 2.7, -6.1), ...place(tree(1.25, "#b9704a"), -3.4, -7.1), ...place(plant(1.1), 3.45, -2.05), ...place(tree(1.2, "#c9a27a"), 12.4, -7.1), ...place(plant(0.95, "#b9704a"), -12.45, -2.1), ...board(glow, -1.2, -7.35, 0, 2));
  out.push(...bookcase(2, 1.1, glow, 9, -7.4, 0), ...place(plant(0.5, "#efe3cf").map((p) => p.scale(0.6, 0.6, 0.6)), 8.4, -7.4, 0, 1.14), ...floorLamp(glow, -5.6, -7.1), ...floorLamp(glow, 5.7, -7.1));
  // ห้องสมุด
  out.push(...bookcase(2.7, 1.12, glow, -12.72, 4.6, Math.PI / 2), ...rug(-9, 4, 1.5, 3.2, "#74503a", "#e0c79c", "#c99148"), ...place(lounge(), -6.0, 6.5, -2.3), ...place(table(0.3, 0.46), -6.9, 6.95), ...place(sofa(1.6, "#c79a6d"), -11.95, 7.15, Math.PI), ...place(tree(1.1, "#efe3cf"), -5.5, 2.1), ...floorLamp(glow, -5.6, 5.6));
  // ห้องประชุม
  const [mx, mz] = ROOMS.meeting.at; out.push(...disc(mx, mz, 2.5, "#865640", "#e6d0ab"), ...place(table(1.22, 0.76, W.honey), mx, mz), ...board(glow, mx + 3.84, mz, -Math.PI / 2, 2.4), ...place(tree(1.25, "#b9704a"), mx + 3.4, mz + 2.5), ...place(plant(1.0), mx - 3.45, mz + 2.6), ...place(books(0.3, 0.2), mx + 0.3, mz + 0.2, 0.5, 0.79), tube(0.05, 0.1, "#c46a4a", [mx - 0.5, 0.84, mz + 0.1]), tube(0.05, 0.1, "#efe3cf", [mx + 0.5, 0.84, mz - 0.3]));
  for (let i = 0; i < 3; i++) { const [x, z] = meetingSeat(i); out.push(...place(chair("#c98d5c"), x, z, Math.atan2(mx - x, mz - z))); }
  // ห้อง CEO
  const [cx, cz] = ceoSeat; out.push(...rug(cx, cz - 1, 4.6, 2.9, "#80503b", "#ecd8b2", "#c99148"), ...desk(...ceoDesk, "#c79a55", 1, glow, Math.PI, true), ...place(chair("#a9613c"), cx, cz - 0.12, Math.PI), ...place(lounge(), cx - 2.9, cz - 1.9, 0.9), ...place(table(0.3, 0.46), cx - 2.2, cz - 2.5), ...place(tree(1.3, "#b9704a"), cx + 3.35, cz - 3.4), ...floorLamp(glow, cx - 3.4, cz + 1.5));
  out.push(...lounging(glow));
  // ทางเดิน
  out.push(...place(sofa(1.5, "#d9b48a"), 12.4, 0, -Math.PI / 2), ...art(0.8, 1, ["#c46a4a", "#d3a24a", "#3f6f73"], 4.5, 0.62, 1.28, Math.PI), ...art(0.7, 0.85, ["#6b7d55", "#a8433a", "#d3a24a"], -4.5, 0.6, -1.28));

  const wall = (x: number, z: number, turn: number, build: (g: Parts) => Parts): Mesh2 => { const g: Parts = [], solid = build(g); return { solid: merge(place(solid, x, z, turn)), glow: merge(place(g, x, z, turn)) }; };
  const walls = {
    north: wall(mid, -Z, 0, (g) => glassWall(33.2, 11, g)), east: wall(X, 0, -Math.PI / 2, (g) => glassWall(15.6, 5, g)),
    west: wall(BUILDING.west, 0, Math.PI / 2, (g) => [...tallWall(15.6, g), ...board(g, 0.9, 0.12, 0, 1.7), ...art(1.1, 1.0, ["#c46a4a", "#3f6f73", "#d3a24a"], 5, 2.0, 0.12), ...art(0.8, 1.0, ["#d3a24a", "#8a4b2f", "#6b7d55"], -3.1, 2.0, 0.12)]),
  };
  const pools = ([[-5.6, -7, 3], [5.7, -7, 3], [-5.7, 5.8, 3], [cx - 3.3, cz + 1.4, 3], [-11.6, 4.8, 5], [-18.4, -5, 4.5], [-14.7, -5, 4.5], [-18.9, -0.9, 3], [-18.35, 3.15, 5], [-14.9, 5.6, 4.5], [mx, mz, 6], [-9, -4.6, 6.5], [0, -4.6, 6.5], [9, -4.6, 6.5], [cx, cz, 5]] as const).map(([x, z, r]) => ({ at: [x, 0.09, z] as V, size: [r, r] as [number, number] }));
  return { main: { solid: merge(out), glow: merge(glow) }, walls, pools };
}
