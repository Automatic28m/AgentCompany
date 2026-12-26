import type { Role } from "@/server/types";
export type P = readonly [x: number, z: number];
export type RoomId = "admin" | "engineering" | "quality" | "knowledge" | "meeting" | "ceo" | "lounge";
export const ROOM = { w: 8, d: 6.4 };
/** ห้องพักอยู่ปีกตะวันตก กว้างตลอดแนวอาคาร และเข้าทางปลายทางเดิน */
export const sizeOf = (r: RoomId) => (r === "lounge" ? { w: 7, d: 15.6 } : ROOM);
export const BUILDING = { west: -20, east: 13, mid: -3.5, w: 33, z: 7.8 };
export const ROOMS: Record<RoomId, { name: string; at: P; color: string; roles: Role[] }> = {
  admin: { name: "Management", at: [-9, -4.6], color: "#e9d9c3", roles: ["hr", "secretary", "pm", "cto"] },
  engineering: { name: "Engineering", at: [0, -4.6], color: "#e4d3bb", roles: ["ai_engineer", "software_engineer"] },
  quality: { name: "Quality & Delivery", at: [9, -4.6], color: "#ead8c0", roles: ["qa", "release"] },
  knowledge: { name: "Research & Docs", at: [-9, 4.6], color: "#dfc9ab", roles: ["research", "writer"] },
  meeting: { name: "Meeting Room", at: [0, 4.6], color: "#e6d5be", roles: [] },
  ceo: { name: "CEO Office", at: [9, 4.6], color: "#ecd9b8", roles: [] },
  lounge: { name: "Cafeteria & Game Room", at: [-16.5, 0], color: "#e3d3b4", roles: [] },
};
export const COLORS: Record<Role, string> = { hr: "#c46a4a", secretary: "#d3a03f", pm: "#5d6b4b", cto: "#3d3a45", ai_engineer: "#3f7f7a", software_engineer: "#d47a34", qa: "#a8433a", release: "#6fa3a8", research: "#efe7da", writer: "#8b5a7a" };
/** ทิศไปทางเดิน: ห้องด้านเหนือคือ 1 ห้องด้านใต้คือ -1 */
export const hallway = (r: RoomId) => (ROOMS[r].at[1] < 0 ? 1 : -1);
/** โต๊ะทุกตัวหันหน้าเข้าหาทางเดิน ที่นั่งอยู่ด้านหลังโต๊ะ face คือมุมที่หันไป */
export function deskOf(role: Role): { room: RoomId; desk: P; seat: P; face: number } {
  const room = (Object.keys(ROOMS) as RoomId[]).find((r) => ROOMS[r].roles.includes(role))!, { at, roles } = ROOMS[room], i = roles.indexOf(role), four = roles.length > 2;
  const x = at[0] + (i % 2 ? 2 : -2), z = at[1] + (four ? (i < 2 ? -1.4 : 1.3) : 0);
  const side = hallway(room); return { room, desk: [x, z], seat: [x, z - 0.85 * side], face: side > 0 ? 0 : Math.PI };
}
export const meetingSeat = (i: number): P => { const [x, z] = ROOMS.meeting.at; return ([[x - 1.9, z], [x, z - 1.5], [x + 1.9, z]] as P[])[i % 3]!; };
export const ceoSeat: P = [ROOMS.ceo.at[0], ROOMS.ceo.at[1] + 1];
export const ceoDesk: P = [ceoSeat[0], ceoSeat[1] - 1];
export const roomAt = ([x, z]: P): RoomId | null => (Object.keys(ROOMS) as RoomId[]).find((r) => Math.abs(x - ROOMS[r].at[0]) <= sizeOf(r).w / 2 && Math.abs(z - ROOMS[r].at[1]) <= sizeOf(r).d / 2) ?? null;
export type Play = "drink" | "tennis" | "console" | "arcade" | "look" | "talk" | "relax";
export type Spot = { at: P; look: P; sit: boolean; play: Play; doing: string; step?: P };
/** ที่พักผ่อนในโรงอาหารและห้องเกม สองที่ของปิงปองคือลำดับ 2 และ 3 */
const FUN: Spot[] = [
  { at: [-18.4, -6.15], look: [-18.4, -5], sit: true, play: "drink", doing: "Having coffee" },
  { at: [-18.4, -3.85], look: [-18.4, -5], sit: true, play: "drink", doing: "Having coffee" },
  { at: [-18.35, 1.35], look: [-18.35, 3.15], sit: false, play: "tennis", doing: "Playing table tennis" },
  { at: [-18.35, 4.95], look: [-18.35, 3.15], sit: false, play: "tennis", doing: "Playing table tennis" },
  { at: [-15.55, 4.5], look: [-15.1, 7.2], sit: true, play: "console", doing: "Playing a video game", step: [-15.55, 5.7] },
  { at: [-14.25, 4.5], look: [-14.7, 7.2], sit: true, play: "console", doing: "Playing a video game", step: [-14.25, 5.7] },
  { at: [-14.7, -6.15], look: [-14.7, -5], sit: true, play: "drink", doing: "Having tea" },
  { at: [-14.7, -3.85], look: [-14.7, -5], sit: true, play: "drink", doing: "Having tea" },
  { at: [-18.2, 6.8], look: [-19.4, 6.8], sit: false, play: "arcade", doing: "Playing an arcade game" },
  { at: [-18.5, -0.9], look: [-19.5, -0.9], sit: false, play: "drink", doing: "Making coffee" },
];
/** จุดแวะระหว่างเดินเล่น: หน้าต่าง กระดาน ชั้นหนังสือ และภาพบนผนัง */
const WALKS: Spot[] = ([[[-9, -7], [-9, -9]], [[-1.2, -6.6], [-1.2, -8]], [[9, -6.7], [9, -8]], [[-11.9, 3.4], [-13, 3.7]], [[4.5, 0.3], [4.5, 1.3]], [[-4.5, -0.3], [-4.5, -1.3]], [[-16.5, -6.9], [-16.5, -9]]] as [P, P][]).map(([at, look]) => ({ at, look, sit: false, play: "look", doing: "Taking a walk" }));
/** จุดยืนคุย จุดละไม่เกิน 3 คน หันหน้าเข้าหากัน */
const CIRCLES: P[] = [[0.9, -6.35], [9, -5], [10.9, 0], [-15.2, -1.9], [-15.4, 2.1], [-9, 6.6]];
const TALKS: Spot[] = CIRCLES.flatMap(([x, z]) => [0, 1, 2].map((k): Spot => { const a = 0.35 + (k * Math.PI * 2) / 3; return { at: [x + Math.sin(a) * 0.68, z + Math.cos(a) * 0.68], look: [x, z], sit: false, play: "talk", doing: "Chatting" }; }));
const DESKS: Spot[] = (Object.keys(COLORS) as Role[]).map((r) => { const { seat, desk } = deskOf(r); return { at: seat, look: desk, sit: true, play: "relax", doing: "Relaxing at the desk" }; });
export const SPOTS: Spot[] = [...FUN, ...WALKS, ...TALKS, ...DESKS];
export const VIEWS = WALKS.map((_, i) => FUN.length + i);
export const CHATS = CIRCLES.map((_, i) => [0, 1, 2].map((k) => FUN.length + WALKS.length + i * 3 + k));
export const deskSpot = (r: Role) => FUN.length + WALKS.length + TALKS.length + Object.keys(COLORS).indexOf(r);
export const chatOf = (spot: number) => CHATS.find((c) => c.includes(spot)) ?? null;
/** ตำแหน่งประจำขณะนี้: ที่พัก ห้องประชุม หรือโต๊ะทำงาน */
export const placeOf = (p: { spot: number | null; activity: string; seatInMeeting: number; employee: { role: Role } }): P => (p.spot !== null ? SPOTS[p.spot]!.at : p.activity === "meeting" ? meetingSeat(p.seatInMeeting) : deskOf(p.employee.role).seat);
const lane = (r: RoomId): P => (r === "lounge" ? [-12.4, 0] : [ROOMS[r].at[0], ROOMS[r].at[1] < 0 ? -0.6 : 0.6]);
const aisle = (r: RoomId, z: number): P => [ROOMS[r].at[0], z];
const door = (r: RoomId): P[] => (r === "lounge" ? [aisle(r, 0), lane(r)] : [lane(r)]);
const stepOf = (p: P): P => SPOTS.find((s) => s.at[0] === p[0] && s.at[1] === p[1])?.step ?? p;
/** เดินผ่านทางเดินกลางห้องและประตู ไม่ทะลุผนังหรือโต๊ะ */
export function route(from: P, to: P): P[] {
  const a = roomAt(from), b = roomAt(to), f = stepOf(from), g = stepOf(to), out: P[] = f === from ? [] : [f];
  if (a && a === b) out.push(aisle(a, f[1]), aisle(a, g[1]));
  else out.push(...(a ? [aisle(a, f[1]), ...door(a)] : []), ...(b ? [...door(b).reverse(), aisle(b, g[1])] : []));
  return g === to ? [...out, to] : [...out, g, to];
}
