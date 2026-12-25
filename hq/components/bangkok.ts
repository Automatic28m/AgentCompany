import { CanvasTexture, SRGBColorSpace } from "three";
import { type Daylight, lit, mix } from "@/lib/daylight";

/** ภาพ 2 มิติของริมแม่น้ำเจ้าพระยา ต่อเนื่องจากกำแพงทิศเหนือไปทิศตะวันออก วาดใหม่ตามแสงของเวลานั้น */
export const PANO = { w: 4784, h: 236 };
const W = PANO.w, H = PANO.h, BANK = 158, NORTH_SHARE = 33.2 / 48.8;
type C = CanvasRenderingContext2D;
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const poly = (g: C, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
/** ทิศจริง (องศาจากเหนือ) เป็นตำแหน่งในภาพ */
const xOf = (az: number) => { const a = ((az + 180) % 360) - 180; return a <= 45 ? ((a + 45) / 90) * NORTH_SHARE * W : (NORTH_SHARE + ((a - 45) / 90) * (1 - NORTH_SHARE)) * W; };

function far(g: C, d: Daylight, minute: number) {
  const r = random(11), ink = (c: string, haze: number) => mix(lit(c, d.city), d.sky[2], haze), lamp = (a: number) => `rgba(255,214,140,${a * d.night})`;
  const sky = g.createLinearGradient(0, 0, 0, BANK); sky.addColorStop(0, d.sky[0]); sky.addColorStop(0.55, d.sky[1]); sky.addColorStop(1, d.sky[2]); g.fillStyle = sky; g.fillRect(0, 0, W, BANK + 2);
  if (d.night > 0.4) for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${(d.night - 0.4) * (0.25 + r() * 0.9)})`; const s = r() < 0.12 ? 2 : 1.2; g.fillRect(r() * W, r() * 95, s, s); }
  const orb = (x: number, y: number, size: number, core: string, halo: string) => { const h = g.createRadialGradient(x, y, 0, x, y, size * 9); h.addColorStop(0, halo); h.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = h; g.fillRect(x - size * 9, 0, size * 18, BANK); g.fillStyle = core; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); };
  if (d.elevation > -3 && d.elevation < 32 && d.azimuth < 140) orb(xOf(d.azimuth), BANK - 8 - d.elevation * 4.2, 13, "#fff7de", d.elevation < 9 ? "rgba(255,190,110,.75)" : "rgba(255,244,214,.6)"); else if (d.night > 0.8) orb(xOf(38), 38, 11, "#f7f1dc", "rgba(200,214,255,.35)");
  for (let i = 0; i < 22; i++) { const x = r() * W, y = 18 + r() * 80, w = 60 + r() * 150; g.fillStyle = mix(d.sky[1], d.night > 0.7 ? "#3b4468" : d.elevation < 9 ? "#ffd3b0" : "#ffffff", 0.75); g.globalAlpha = 0.28 + r() * 0.3; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + (k - 2) * w * 0.17, y + Math.abs(k - 2) * 2, w * 0.17, 5 + (2 - Math.abs(k - 2)) * 3, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
  const tower = (x: number, w: number, h: number, c: string, haze: number) => {
    g.fillStyle = ink(c, haze); g.fillRect(x, BANK - h, w, h); g.fillStyle = `rgba(20,20,45,${0.13 * (1 - haze)})`; g.fillRect(x + w * 0.62, BANK - h, w * 0.38, h);
    for (let y = BANK - h + 5; y < BANK - 4; y += 6) for (let k = x + 3; k < x + w - 3; k += 5) { const on = r(); g.fillStyle = on < 0.5 * d.night ? `rgba(255,${200 + on * 60},${120 + on * 90},${(0.85 - haze * 0.6)})` : `rgba(235,246,255,${0.2 * (1 - d.night) * (1 - haze)})`; g.fillRect(k, y, 2.6, 3); }
  };
  for (let x = -10; x < W; x += 16 + r() * 26) tower(x, 16 + r() * 24, 18 + r() * 46 + (x > 2788 ? 14 : 0), "#b9c0cc", 0.68);
  for (let x = 0; x < W; x += 34 + r() * 70) if (!(x > 1508 && x < 2638) && !(x > 918 && x < 1248)) tower(x, 20 + r() * 26, 26 + r() * 50 + (x > 2988 ? 22 : 0), ["#d8d2c6", "#a9b7c6", "#c9b8a2", "#8fa3b5", "#e3d9c8"][Math.floor(r() * 5)]!, 0.34);
  rama8(g, 1018, ink, lamp); palace(g, 1698, ink, lamp); // สะพานพระราม 8 และวัดพระแก้ว
  { const x = 2918; tower(x, 26, 98, "#c8b48f", 0.25); tower(x + 6, 14, 116, "#d5c096", 0.2); poly(g, ink("#d9a441", 0.15), x + 11, BANK - 116, x + 13, BANK - 140, x + 15, BANK - 116); } // ใบหยก 2
  { const x = 3518; tower(x, 46, 96, "#e8dcc2", 0.12); tower(x + 9, 28, 110, "#efe4cc", 0.1); g.fillStyle = mix(ink("#d9a83c", 0.05), "#ffd98a", d.night * 0.6); g.beginPath(); g.arc(x + 23, BANK - 110, 11, Math.PI, 0); g.fill(); g.fillRect(x + 22, BANK - 130, 2, 12); } // สเตททาวเวอร์
  { const x = 3838; tower(x, 34, 126, "#8fb0c9", 0.1); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? ink("#5d7b93", 0.1) : d.sky[1]; const side = i % 3 ? 0 : 24; g.fillRect(x + side + (i % 4), BANK - 40 - i * 3.2, 9, 3.2); } } // มหานคร
  { const x = 4158, c = ink("#e9dfd0", 0.05); g.fillStyle = c; g.fillRect(x, BANK - 34, 210, 34); poly(g, ink("#cfe0e6", 0.05), x + 16, BANK - 34, x + 60, BANK - 58, x + 108, BANK - 36, x + 156, BANK - 60, x + 200, BANK - 34); for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? lamp(0.9) : `rgba(255,255,255,${0.25 * (1 - d.night)})`; g.fillRect(x + 6 + i * 5, BANK - 28, 3, 22); } tower(x + 222, 34, 122, "#b8c6cf", 0.08); tower(x + 266, 30, 104, "#cbbfae", 0.08); } // ไอคอนสยาม
  for (let x = 0; x < W; x += 9 + r() * 10) { g.fillStyle = ink(["#4f6b3e", "#5f7c47", "#3f5a35"][Math.floor(r() * 3)]!, 0.12); g.beginPath(); g.ellipse(x, BANK, 9 + r() * 8, 6 + r() * 8, 0, Math.PI, 0); g.fill(); }
  for (let x = 2468; x < 2868; x += 26) { const h = 18 + r() * 8, c = ["#e9c9a0", "#d99a7a", "#f0e2c8", "#b9c9b8"][Math.floor(r() * 4)]!; g.fillStyle = ink(c, 0.05); g.fillRect(x, BANK - h, 25, h); poly(g, ink("#a8553a", 0.05), x - 2, BANK - h, x + 12.5, BANK - h - 8, x + 27, BANK - h); g.fillStyle = lamp(0.95); g.fillRect(x + 5, BANK - h + 7, 5, 6); g.fillRect(x + 15, BANK - h + 7, 5, 6); } // ตึกแถวริมน้ำ
  arun(g, 2218, ink, d); // วัดอรุณ
  // แม่น้ำสะท้อนฟ้าและเมือง
  g.save(); g.globalAlpha = 0.5; g.translate(0, BANK * 2 * 0.72 + BANK * 0.28); g.scale(1, -0.72); g.drawImage(g.canvas, 0, 0, W, BANK, 0, 0, W, BANK); g.restore();
  const water = g.createLinearGradient(0, BANK, 0, H), deep = mix(lit("#7d8f86", d.city), d.sky[1], 0.35); water.addColorStop(0, `${mix(deep, d.sky[2], 0.45)}8c`); water.addColorStop(1, `${lit("#5d7a78", d.city)}d9`); g.fillStyle = water; g.fillRect(0, BANK, W, H - BANK);
  for (let i = 0; i < 900; i++) { const y = BANK + 2 + Math.pow(r(), 1.3) * (H - BANK), w = 6 + (y - BANK) * 0.35 * r(); g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.08 + 0.14 * (1 - d.night)})` : d.night > 0.4 && r() < 0.5 ? lamp(0.35) : `rgba(20,40,50,.12)`; g.fillRect(((r() * W + minute * 7) % W), y, w, 1.3); }
  g.fillStyle = ink("#8a7a66", 0.1); g.fillRect(0, BANK - 1, W, 3); for (let x = 12; x < W; x += 34) { g.fillStyle = lamp(1); g.beginPath(); g.arc(x, BANK - 3, 1.7, 0, 7); g.fill(); g.fillStyle = lamp(0.28); g.fillRect(x - 1, BANK + 3, 2, 22); }
}
type Ink = (c: string, haze: number) => string;
function rama8(g: C, x: number, ink: Ink, lamp: (a: number) => string) {
  const deck = BANK - 20, top = BANK - 128; g.strokeStyle = ink("#d8a93f", 0.05); g.lineWidth = 1.1; for (let i = 0; i < 15; i++) { g.beginPath(); g.moveTo(x, top + 14 + i * 3); g.lineTo(x + 40 + i * 16, deck); g.stroke(); if (i < 8) { g.beginPath(); g.moveTo(x, top + 14 + i * 5); g.lineTo(x - 30 - i * 12, deck); g.stroke(); } }
  poly(g, ink("#e7dcc6", 0.05), x - 5, top + 8, x + 5, top + 8, x + 4, BANK - 60, x + 20, BANK, x + 12, BANK, x, BANK - 50, x - 12, BANK, x - 20, BANK, x - 4, BANK - 60); poly(g, ink("#e0b045", 0), x - 5, top + 9, x, top - 8, x + 5, top + 9);
  g.fillStyle = ink("#cdbfa8", 0.05); g.fillRect(x - 330, deck, 720, 5); for (let k = -320; k < 390; k += 14) { g.fillStyle = lamp(1); g.fillRect(x + k, deck - 3, 2, 2); } for (const k of [-230, -140, 270, 350]) { g.fillStyle = ink("#b9ab95", 0.08); g.fillRect(x + k, deck, 7, 20); }
}
function palace(g: C, x: number, ink: Ink, lamp: (a: number) => string) {
  g.fillStyle = ink("#f4ecdc", 0.05); g.fillRect(x - 130, BANK - 14, 420, 14); for (let k = -126; k < 288; k += 9) { g.fillStyle = ink("#d9cdb6", 0.05); g.fillRect(x + k, BANK - 17, 5, 4); }
  const hall = (hx: number, w: number, h: number) => { g.fillStyle = ink("#f6eedd", 0.03); g.fillRect(hx, BANK - h, w, h); for (let i = 0; i < 3; i++) { const y = BANK - h - i * 8, s = i * w * 0.13; poly(g, ink("#2f6b4a", 0.03), hx - 6 + s, y, hx + s + 7, y - 13, hx + w - s - 7, y - 13, hx + w + 6 - s, y); poly(g, ink("#d9762f", 0.03), hx + s, y - 2, hx + s + 9, y - 11, hx + w - s - 9, y - 11, hx + w - s, y - 2); } g.fillStyle = lamp(0.8); for (let k = 5; k < w - 5; k += 9) g.fillRect(hx + k, BANK - h + 7, 4, 8); g.fillStyle = ink("#e3b341", 0); g.fillRect(hx + w * 0.4, BANK - h - 31, 1.5, 10); g.fillRect(hx + w * 0.6, BANK - h - 31, 1.5, 10); };
  hall(x - 70, 74, 26); hall(x + 128, 86, 30);
  const c = x + 42; poly(g, ink("#e3b341", 0), c - 24, BANK - 14, c - 22, BANK - 24, c - 17, BANK - 27, c - 15, BANK - 44, c - 7, BANK - 56, c - 3, BANK - 72, c, BANK - 100, c + 3, BANK - 72, c + 7, BANK - 56, c + 15, BANK - 44, c + 17, BANK - 27, c + 22, BANK - 24, c + 24, BANK - 14); poly(g, "rgba(90,50,10,.22)", c, BANK - 100, c + 3, BANK - 72, c + 7, BANK - 56, c + 15, BANK - 44, c + 17, BANK - 27, c + 24, BANK - 14, c + 4, BANK - 14); // เจดีย์ทอง
  for (const [k, h] of [[86, 74], [108, 66], [240, 78]] as const) { const m = x + k; poly(g, ink("#d8dfe0", 0.03), m - 11, BANK - 14, m - 9, BANK - 36, m - 5, BANK - 46, m, BANK - h, m + 5, BANK - 46, m + 9, BANK - 36, m + 11, BANK - 14); g.fillStyle = ink("#dba93a", 0); for (let y = 24; y < 44; y += 6) g.fillRect(m - 9 + (y - 24) * 0.2, BANK - y, 18 - (y - 24) * 0.4, 2); }
}
function arun(g: C, x: number, ink: Ink, d: Daylight) {
  const glow = d.night, body = mix(ink("#e9dfcd", 0), "#ffdf9e", glow * 0.72), side = mix(ink("#c9bba4", 0), "#c98f4a", glow * 0.6), line = mix(ink("#a9977d", 0), "#a86a2c", glow * 0.6);
  const prang = (cx: number, k: number) => { const p = [[34, 0], [34, 8], [28, 9], [27, 20], [22, 21], [21, 34], [16, 35], [15, 50], [11, 52], [11.5, 74], [9, 92], [5, 104], [1.5, 109], [1, 124]] as const, y = (v: number) => BANK - v * k; poly(g, body, ...p.flatMap(([w, h]) => [cx - w * k, y(h)]), ...p.toReversed().flatMap(([w, h]) => [cx + w * k, y(h)])); poly(g, side, cx + 2 * k, y(0), ...p.flatMap(([w, h]) => [cx + w * k, y(h)]), cx + 1, y(108)); g.fillStyle = line; for (const h of [8, 14, 20, 27, 34, 42, 51, 58, 65, 72, 80, 88, 96]) { const w = p.findLast(([, v]) => v <= h)![0] * k; g.fillRect(cx - w, y(h), w * 2, Math.max(1, 1.4 * k)); } g.fillStyle = line; g.fillRect(cx - 3 * k, y(50), 6 * k, 9 * k); };
  g.fillStyle = body; g.fillRect(x - 96, BANK - 9, 192, 9); for (const s of [-74, 74]) prang(x + s, 0.5); for (const s of [-44, 44]) prang(x + s, 0.42); prang(x, 1.12);
  for (const s of [-150, 118]) { g.fillStyle = ink("#f4ecdc", 0.02); g.fillRect(x + s, BANK - 18, 44, 18); poly(g, ink("#c4662f", 0.02), x + s - 5, BANK - 18, x + s + 8, BANK - 34, x + s + 36, BANK - 34, x + s + 49, BANK - 18); }
}
function near(g: C, d: Daylight, minute: number) {
  g.clearRect(0, 0, W, H); const r = random(23), ink = (c: string) => lit(c, mix(d.city, "#ffffff", 0.12)), warm = (a: number) => `rgba(255,205,120,${a * d.night})`;
  const wake = (x: number, y: number, w: number) => { g.fillStyle = `rgba(255,255,255,${0.32 - 0.18 * d.night})`; g.fillRect(x - w * 0.5, y + 1, w, 1.6); g.fillRect(x - w * 0.8, y + 4, w * 0.7, 1.2); };
  const longtail = (x: number, y: number, c: string) => { wake(x - 30, y, 90); poly(g, ink("#6b3f24"), x - 40, y - 4, x + 34, y - 4, x + 54, y - 15, x + 50, y - 3, x + 30, y + 2, x - 34, y + 2); g.fillStyle = ink(c); g.fillRect(x - 26, y - 15, 46, 3); g.fillStyle = ink("#8a6a48"); for (const k of [-24, -4, 16]) g.fillRect(x + k, y - 14, 1.5, 11); for (const [k, q] of [["#e0503c", 0], ["#f2c84b", 3], ["#4a8fd0", 6]] as const) { g.fillStyle = ink(k); g.fillRect(x + 47, y - 14 + q, 5, 3); } g.fillStyle = warm(0.9); g.fillRect(x - 20, y - 11, 34, 3); };
  const express = (x: number, y: number) => { wake(x - 50, y, 150); poly(g, ink("#f7f2e8"), x - 74, y - 7, x + 62, y - 7, x + 82, y - 12, x + 74, y + 3, x - 70, y + 3); g.fillStyle = ink("#e58a2e"); g.fillRect(x - 74, y - 6, 146, 3); g.fillStyle = ink("#f0e6d2"); g.fillRect(x - 64, y - 24, 116, 4); g.fillStyle = d.night > 0.4 ? "rgba(255,220,150,.9)" : ink("#8fb3c4"); for (let k = -60; k < 48; k += 13) g.fillRect(x + k, y - 19, 10, 9); };
  const barge = (x: number, y: number) => { wake(x - 40, y, 120); poly(g, ink("#5a2f22"), x - 70, y - 8, x + 58, y - 8, x + 72, y - 14, x + 66, y + 4, x - 66, y + 4); poly(g, ink("#b8653a"), x - 56, y - 8, x - 52, y - 22, x + 36, y - 22, x + 40, y - 8); g.fillStyle = warm(1); for (let k = -50; k < 36; k += 7) { g.beginPath(); g.arc(x + k, y - 24, 1.6, 0, 7); g.fill(); } };
  const drift = (start: number, pace: number) => ((start + minute * pace) % (W + 200) + W + 200) % (W + 200) - 100; // เรือเลื่อนไปตามเวลาจริง
  longtail(drift(620, 23), 184, "#c9412f"); express(drift(1240, 14), 198); barge(drift(2020, -5), 180); longtail(drift(2480, 31), 206, "#3f7f7a"); express(drift(3260, -11), 186); longtail(drift(3780, 19), 202, "#d3a24a");
  const palm = (x: number, h: number) => { g.strokeStyle = ink("#6b4a30"); g.lineWidth = 4; g.beginPath(); g.moveTo(x, H + 4); g.quadraticCurveTo(x + 6, H - h * 0.5, x + 2, H - h); g.stroke(); for (let i = 0; i < 9; i++) { const a = -Math.PI + (i * Math.PI) / 8, l = 26 + r() * 9; g.strokeStyle = ink(i % 2 ? "#3f6335" : "#557c40"); g.lineWidth = 3.4; g.beginPath(); g.moveTo(x + 2, H - h); g.quadraticCurveTo(x + 2 + Math.cos(a) * l * 0.7, H - h + Math.sin(a) * l * 0.8 - 6, x + 2 + Math.cos(a) * l, H - h + Math.sin(a) * l * 0.35 + 9); g.stroke(); } };
  for (let x = 90; x < W; x += 330 + r() * 260) { palm(x, 62 + r() * 34); if (r() < 0.5) palm(x + 34, 48 + r() * 20); }
  for (let x = -10; x < W; x += 13 + r() * 12) { g.fillStyle = ink(["#46653a", "#38542f", "#5c7d45", "#4d7040"][Math.floor(r() * 4)]!); g.beginPath(); g.ellipse(x, H + 3, 13 + r() * 9, 11 + r() * 9, 0, Math.PI, 0); g.fill(); if (r() < 0.16) { g.fillStyle = ink("#d8587a"); for (let k = 0; k < 4; k++) g.fillRect(x + r() * 14 - 7, H - 5 - r() * 7, 2.4, 2.4); } }
}
export function createPanorama() {
  const make = (alpha: boolean) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.generateMipmaps = false; t.minFilter = 1006; t.anisotropy = 4; return { g: c.getContext("2d", { alpha })!, t }; }, a = make(false), b = make(true);
  return { far: a.t, near: b.t, paint(d: Daylight, at: Date) { const m = Math.floor(at.getTime() / 60_000) % 100_000; far(a.g, d, m); near(b.g, d, m); a.t.needsUpdate = b.t.needsUpdate = true; }, dispose() { a.t.dispose(); b.t.dispose(); } };
}
export const SPAN = { north: [0, NORTH_SHARE], east: [NORTH_SHARE, 1] } as const;
