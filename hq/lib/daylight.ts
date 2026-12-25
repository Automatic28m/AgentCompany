/** ตำแหน่งดวงอาทิตย์จริงเหนือกรุงเทพฯ และสีของแสง ณ เวลานั้น */
const LAT = 13.7437, LNG = 100.4889, RAD = Math.PI / 180;
export function sunAt(d: Date): { elevation: number; azimuth: number } {
  const n = d.getTime() / 86_400_000 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * n) * RAD, q = 280.459 + 0.98564736 * n, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD, hour = ((280.46062 + 360.98564737 * n + LNG - ra) % 360) * RAD, lat = LAT * RAD;
  const elevation = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour)) / RAD, azimuth = (Math.atan2(-Math.sin(hour), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(hour)) / RAD + 360) % 360;
  return { elevation, azimuth };
}
export type Phase = "Night" | "Dawn" | "Morning" | "Noon" | "Afternoon" | "Evening" | "Dusk";
const phaseOf = (e: number, az: number): Phase => (e < -6 ? "Night" : az < 180 ? (e < 2 ? "Dawn" : e > 42 ? "Noon" : "Morning") : e < 0 ? "Dusk" : e < 14 ? "Evening" : e > 42 ? "Noon" : "Afternoon");

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i]! - v) * t)); };
export const lit = (c: string, light: string) => { const x = rgb(c), y = rgb(light); return hex(x.map((v, i) => (v * y[i]!) / 255)); };

type Key = { at: number; sky: [string, string, string]; sun: string; power: number; ambient: string; ground: string; fill: number; lamp: number; city: string; inner: string; outer: string };
// ค่าหลักตามความสูงของดวงอาทิตย์ ค่าระหว่างนั้นไล่เฉดต่อเนื่อง
const KEYS: Key[] = [
  { at: -14, sky: ["#070b1f", "#121c3d", "#2a2f55"], sun: "#93a9e6", power: 0.55, ambient: "#ffd7a6", ground: "#5b3826", fill: 1.0, lamp: 1, city: "#3b4672", inner: "#463a58", outer: "#15162b" },
  { at: -6, sky: ["#18224c", "#4a4279", "#a8607a"], sun: "#a99bd0", power: 0.5, ambient: "#ffd2a2", ground: "#68412d", fill: 1.05, lamp: 0.95, city: "#5d5788", inner: "#7b6183", outer: "#2c2747" },
  { at: 0, sky: ["#38508c", "#c47c8e", "#ffa463"], sun: "#ff9355", power: 1.0, ambient: "#ffd6ad", ground: "#875236", fill: 1.2, lamp: 0.7, city: "#c99088", inner: "#efb48c", outer: "#8a5a66" },
  { at: 7, sky: ["#5c8dcb", "#e9c4a4", "#ffd694"], sun: "#ffb469", power: 1.8, ambient: "#ffe6c6", ground: "#9c6844", fill: 1.45, lamp: 0.4, city: "#ffdcb4", inner: "#fbe0b8", outer: "#d09a6c" },
  { at: 20, sky: ["#4f9bdd", "#a5d3f0", "#f0ead9"], sun: "#ffe0ae", power: 2.1, ambient: "#fff1dc", ground: "#a9764f", fill: 1.65, lamp: 0.2, city: "#fff3e0", inner: "#f8ecd6", outer: "#d2b38c" },
  { at: 55, sky: ["#3b8bd6", "#86c3ee", "#d8edf9"], sun: "#fff6e4", power: 2.25, ambient: "#fff9ef", ground: "#b3835c", fill: 1.8, lamp: 0.1, city: "#ffffff", inner: "#fbf3e2", outer: "#d9c19c" },
];
export type Daylight = Omit<Key, "at"> & { elevation: number; azimuth: number; phase: Phase; night: number };
export function daylight(d: Date): Daylight {
  const { elevation, azimuth } = sunAt(d), e = Math.max(KEYS[0]!.at, Math.min(KEYS.at(-1)!.at, elevation)), i = Math.max(1, KEYS.findIndex((k) => k.at >= e)), a = KEYS[i - 1]!, b = KEYS[i]!, t = (e - a.at) / (b.at - a.at), c = (x: string, y: string) => mix(x, y, t), n = (x: number, y: number) => x + (y - x) * t;
  return { elevation, azimuth, phase: phaseOf(elevation, azimuth), night: Math.max(0, Math.min(1, (4 - elevation) / 9)), sky: [c(a.sky[0], b.sky[0]), c(a.sky[1], b.sky[1]), c(a.sky[2], b.sky[2])], sun: c(a.sun, b.sun), power: n(a.power, b.power), ambient: c(a.ambient, b.ambient), ground: c(a.ground, b.ground), fill: n(a.fill, b.fill), lamp: n(a.lamp, b.lamp), city: c(a.city, b.city), inner: c(a.inner, b.inner), outer: c(a.outer, b.outer) };
}
/** ทิศของแสงในฉาก: ทิศเหนือคือ -z ทิศตะวันออกคือ +x กลางคืนใช้แสงจันทร์จากทิศตะวันออกเฉียงเหนือ */
export function lightFrom({ elevation, azimuth }: { elevation: number; azimuth: number }): [number, number, number] {
  const day = elevation > -3, e = (day ? Math.max(13, elevation) : 48) * RAD, a = (day ? azimuth : 40) * RAD; return [Math.sin(a) * Math.cos(e) * 30, Math.sin(e) * 30, -Math.cos(a) * Math.cos(e) * 30];
}
