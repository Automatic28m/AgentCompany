"use client";
import { Canvas, advance, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { AdditiveBlending, type DirectionalLight, type Group, type Mesh, MeshBasicMaterial, MeshLambertMaterial, type PerspectiveCamera, PlaneGeometry, type Sprite } from "three";
import { INPUTS, WATCHED, createFrames, type Pace } from "@/lib/frames";
import { BUILDING, ROOMS, SPOTS, ceoSeat, chatOf, deskOf, placeOf, roomAt, route, sizeOf, type P, type RoomId } from "@/lib/office";
import { plain } from "@/lib/markdown";
import { ACTIVITY, type Activity, given } from "@/lib/labels";
import { damp, dampAngle, roundPath, walk } from "@/lib/motion";
import type { Employee, Message } from "@/server/types";
import { type Daylight, lightFrom } from "@/lib/daylight";
import { SPAN, createPanorama } from "./bangkok";
import { GLASS, type Shell, holding, officeModel } from "./furniture";
import { JOINT, personModel } from "./people";
import { type Camera, createRig } from "./rig";
import { bubble, label, softDot } from "./shapes";

export type Person = { employee: Employee; activity: Activity; line: string; seatInMeeting: number; /** ลำดับที่พักใน SPOTS เมื่อว่าง */ spot: number | null };
type Props = { sky: Daylight; at: Date; people: Person[]; messages: Message[]; selected: string[]; waiting: number; inset: { left: number; bottom: number }; onSelect: (id: string | null, add: boolean) => void; onMenu: (id: string | null, x: number, y: number) => void; onReady: (c: Camera | null) => void };
/** ป้ายชื่อและกรอบคำพูด ขยายเมื่อกล้องอยู่ไกลเพื่อให้ยังอ่านออก */
const signs = new Map<Sprite, { w: number; h: number; base: number; lift: number }>();
const useSign = (w: number, h: number, base: number, lift: number) => { const ref = useRef<Sprite>(null); useEffect(() => { const s = ref.current!; signs.set(s, { w, h, base, lift }); return () => { signs.delete(s); }; }, [w, h, base, lift]); return ref; };
type Tick = (dt: number, t: number) => Pace;
type Break = { until: number; here: Set<number> };
const RALLY = 1.5; // วินาทีต่อการตีโต้ไปและกลับ
const STAY = 3.6, none = () => null;
const useDispose = <T extends { dispose(): void }>(make: () => T, deps: unknown[]) => { const v = useMemo(make, deps); useEffect(() => () => v.dispose(), [v]); return v; };

export default function Office3D(props: Props) {
  return (
    <Canvas frameloop="never" dpr={[1, 1.5]} flat shadows="percentage" camera={{ position: [0, 24, 25], fov: 36, near: 1, far: 170 }} gl={{ antialias: true, powerPreference: "low-power", stencil: false }}
      onPointerMissed={(e) => { if (e.type === "click") props.onSelect(null, false); }} onContextMenu={(e) => e.preventDefault()}>
      <Scene {...props} />
    </Canvas>
  );
}

function Scene({ sky, at, people, messages, selected, waiting, inset, onSelect, onMenu, onReady }: Props) {
  const { camera, gl, size } = useThree(), ticks = useRef(new Set<Tick>()), rig = useRef<ReturnType<typeof createRig> | null>(null), walls = useRef<Partial<Record<Shell, Group | null>>>({}), fun = useRef<Break>({ until: performance.now() + WATCHED, here: new Set() }).current;
  const frames = useRef<ReturnType<typeof createFrames> | null>(null), wake = () => frames.current?.request();
  const clay = useDispose(() => new MeshLambertMaterial({ vertexColors: true }), []), light = useDispose(() => new MeshBasicMaterial({ vertexColors: true }), []), dot = useDispose(softDot, []), city = useDispose(createPanorama, []), sun = useRef<DirectionalLight>(null), office = useMemo(officeModel, []), held = useMemo(holding, []);
  useEffect(() => () => { for (const g of Object.values(held)) g.dispose(); }, [held]);
  useEffect(() => { const on = () => { const idle = performance.now() > fun.until; fun.until = performance.now() + WATCHED; if (idle) wake(); }; for (const n of INPUTS) addEventListener(n, on, { passive: true }); return () => { for (const n of INPUTS) removeEventListener(n, on); }; }, []);
  useEffect(() => () => { for (const m of [office.main, ...Object.values(office.walls)]) { m.solid.dispose(); m.glow.dispose(); } }, [office]);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; // เงาเฟอร์นิเจอร์คำนวณครั้งเดียว
    let prev = 0;
    const f = createFrames((now) => {
      const dt = Math.min((now - prev) / 1000, 0.05); prev = now; let pace: Pace = r.tick(dt) ? 2 : 0;
      const { x, z } = camera.position, hide: Record<Shell, boolean> = { north: z < -7, west: x < BUILDING.west + 6, east: x > 9 };
      for (const k of Object.keys(hide) as Shell[]) { const g = walls.current[k]; if (!g) continue; const to = hide[k] ? 0.12 : 1; g.scale.y = Math.abs(g.scale.y - to) < 0.004 ? to : damp(g.scale.y, to, 9, dt); if (g.scale.y !== to) pace = 2; }
      const big = Math.min(1.75, Math.max(0.62, camera.position.y / 17)); for (const [s, o] of signs) { s.scale.set(o.w * big, o.h * big, 1); s.position.y = o.base + o.lift * big; }
      city.near.offset.x = camera.position.x * 0.0011; city.far.offset.x = camera.position.x * 0.0003; // ฉากใกล้เลื่อนมากกว่าฉากไกล ให้เมืองดูมีความลึก
      for (const t of ticks.current) pace = Math.max(pace, t(dt, now / 1000)) as Pace;
      advance(now); return pace;
    }), r = createRig(camera as PerspectiveCamera, gl.domElement, f.request);
    frames.current = f; rig.current = r; onReady(r.api); (window as any).__hqFrames = f.count;
    document.addEventListener("visibilitychange", f.request); void document.fonts.ready.then(f.request); f.request();
    return () => { f.stop(); r.dispose(); onReady(null); document.removeEventListener("visibilitychange", f.request); };
  }, [camera, gl]);
  useEffect(() => rig.current?.frame(size.width, size.height, inset.left, inset.bottom), [size.width, size.height, camera, inset.left, inset.bottom]);
  useEffect(() => { city.paint(sky, at); if (sun.current) { const [x, y, z] = lightFrom(sky), l = sun.current; l.position.set(x + BUILDING.mid, y, z); l.target.position.set(BUILDING.mid, 0, 0); l.target.updateMatrixWorld(); } gl.shadowMap.needsUpdate = true; wake(); }, [sky, city, gl]);
  useEffect(wake);
  return (
    <>
      <hemisphereLight args={[sky.ambient, sky.ground, sky.fill]} /><directionalLight position={[-5, 20, 9]} color="#ffc98c" intensity={0.25 + sky.lamp * 0.75} />
      <directionalLight ref={sun} color={sky.sun} intensity={sky.power} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={17} shadow-camera-bottom={-17} shadow-camera-near={4} shadow-camera-far={60} shadow-normalBias={0.05} shadow-intensity={0.6} />
      <mesh geometry={office.main.solid} material={clay} castShadow receiveShadow raycast={none} /><mesh geometry={office.main.glow} material={light} raycast={none} />
      {(Object.keys(office.walls) as Shell[]).map((k) => <group key={k} ref={(g) => { walls.current[k] = g; }}><mesh geometry={office.walls[k].solid} material={clay} castShadow={k !== "west"} receiveShadow raycast={none} />{k !== "west" && <City side={k} city={city} />}<mesh geometry={office.walls[k].glow} material={light} raycast={none} /></group>)}
      {office.pools.map((p, i) => <mesh key={i} position={[...p.at]} rotation-x={-Math.PI / 2} raycast={none}><planeGeometry args={p.size} /><meshBasicMaterial map={dot} color="#ffb765" transparent opacity={sky.lamp * 0.3} blending={AdditiveBlending} depthWrite={false} /></mesh>)}
      <mesh visible={false} position-x={BUILDING.mid} rotation-x={-Math.PI / 2} onClick={(e) => { if (e.delta <= 4) onSelect(null, false); }} onContextMenu={(e) => { e.stopPropagation(); onMenu(null, e.nativeEvent.clientX, e.nativeEvent.clientY); }}><planeGeometry args={[35, 17.4]} /></mesh>
      {(Object.keys(ROOMS) as RoomId[]).filter((id) => id !== "lounge").map((id) => <FloorText key={id} text={ROOMS[id].name} at={[ROOMS[id].at[0], ROOMS[id].at[1] + sizeOf(id).d / 2 - 1.35]} />)}<FloorText text="Cafeteria" at={[-17.4, -2.5]} /><FloorText text="Game Room" at={[-15.3, 2.7]} />
      <Ceo waiting={waiting} clay={clay} dot={dot} />
      <Rally ball={held.ball} fun={fun} ticks={ticks.current} clay={clay} />
      {people.map((p) => <Worker key={p.employee.id} person={p} visit={visitOf(p.employee.id, messages, people)} selected={selected.includes(p.employee.id)} ticks={ticks.current} fun={fun} held={held} wake={wake} clay={clay} dot={dot} onSelect={onSelect} onMenu={onMenu} />)}
    </>
  );
}
/** ภาพเมืองหลังกระจกสองชั้น */
function City({ side, city }: { side: "north" | "east"; city: ReturnType<typeof createPanorama> }) {
  const plane = useDispose(() => { const w = side === "north" ? 33.2 : 15.6, g = new PlaneGeometry(w, GLASS.h), uv = g.getAttribute("uv"), [a, b] = SPAN[side]; for (let i = 0; i < uv.count; i++) uv.setX(i, 0.02 + (a + uv.getX(i) * (b - a)) * 0.96); return g; }, [side]);
  return <group position={side === "north" ? [BUILDING.mid, GLASS.y, -7.82] : [13.02, GLASS.y, 0]} rotation-y={side === "north" ? 0 : -Math.PI / 2}><mesh geometry={plane} raycast={none}><meshBasicMaterial map={city.far} /></mesh><mesh geometry={plane} position-z={0.02} raycast={none}><meshBasicMaterial map={city.near} transparent depthWrite={false} /></mesh></group>;
}
type Visit = { id: string; to: P; face: P; text: string } | null;
function visitOf(id: string, messages: Message[], people: Person[]): Visit {
  const m = messages.findLast((x) => x.from === id), to = m && people.find((p) => p.employee.id === m.to); if (!m || !to) return null;
  const rest = to.spot !== null && roomAt(placeOf(to)) === "lounge", [x, z] = to.spot !== null ? placeOf(to) : deskOf(to.employee.role).seat; return { id: m.id, to: [x + (rest && x > ROOMS.lounge.at[0] ? -1.05 : 1.05), z], face: [x, z], text: plain(m.text) };
}
function useFont() { const [on, set] = useState(false); useEffect(() => { void document.fonts.ready.then(() => set(true)); }, []); return on; }
function FloorText({ text, at }: { text: string; at: P }) {
  const font = useFont(), l = useMemo(() => label(text, { fg: "#fbeed6", size: 44 }), [text, font]); useEffect(() => () => l.texture.dispose(), [l]);
  return <mesh position={[at[0], 0.075, at[1]]} rotation-x={-Math.PI / 2} raycast={none}><planeGeometry args={[0.66 * l.ratio, 0.66]} /><meshBasicMaterial map={l.texture} transparent depthWrite={false} /></mesh>;
}
type Style = "plain" | "chosen" | "alert";
const STYLE: Record<Style, { fg: string; bg: string; edge?: string }> = { plain: { fg: "#2b1a12", bg: "#fffaf0", edge: "#e3cfae" }, chosen: { fg: "#fff6e6", bg: "#4a2a1c", edge: "#d3a24a" }, alert: { fg: "#ffffff", bg: "#a8401c" } };
function Tag({ text, sub = "", y, style = "plain" }: { text: string; sub?: string; y: number; style?: Style }) {
  const font = useFont(), l = useMemo(() => label(text, { ...STYLE[style], sub }), [text, sub, style, font]), h = sub ? 0.7 : 0.46; useEffect(() => () => l.texture.dispose(), [l]);
  const ref = useSign(h * l.ratio, h, y - 0.23, h / 2);
  return <sprite ref={ref} renderOrder={2} raycast={none}><spriteMaterial map={l.texture} transparent depthTest={false} /></sprite>;
}
function Bubble({ text, y, tone }: { text: string; y: number; tone: "speech" | "work" }) {
  const font = useFont(), l = useMemo(() => bubble(text, tone), [text, tone, font]), h = l.lines > 1 ? 1.05 : 0.74; useEffect(() => () => l.texture.dispose(), [l]);
  const ref = useSign(h * l.ratio, h, y - 0.53, 0.53);
  return <sprite ref={ref} center-x={0.5} center-y={0} renderOrder={3} raycast={none}><spriteMaterial map={l.texture} transparent depthTest={false} /></sprite>;
}
type Skin = { clay: MeshLambertMaterial; dot: ReturnType<typeof softDot> };
const Shade = ({ dot }: Pick<Skin, "dot">) => <mesh rotation-x={-Math.PI / 2} position-y={0.03} raycast={none}><planeGeometry args={[1.25, 1.1]} /><meshBasicMaterial map={dot} color="#2b150b" transparent opacity={0.5} depthWrite={false} /></mesh>;
const useBody = (who: Parameters<typeof personModel>[0]) => { const b = useMemo(() => personModel(who), [who]); useEffect(() => () => { for (const g of Object.values(b)) g.dispose(); }, [b]); return b; };
const SIT = 0.17;

function Ceo({ waiting, clay, dot }: { waiting: number } & Skin) {
  const b = useBody("ceo");
  return (
    <group position={[ceoSeat[0], 0.04, ceoSeat[1] - 0.1]} rotation-y={Math.PI}><Shade dot={dot} />
      <group position-y={SIT}><mesh geometry={b.torso} material={clay} raycast={none} /><mesh geometry={b.head} material={clay} position-y={JOINT.neck} raycast={none} />{[-1, 1].map((s) => <group key={s}><mesh geometry={b.arm} material={clay} position={[s * JOINT.arm[0], JOINT.arm[1], 0]} rotation={[-1.05, 0, s * -0.12]} raycast={none} /><mesh geometry={b.leg} material={clay} position={[s * JOINT.leg[0], JOINT.leg[1], 0]} rotation-x={-1.4} raycast={none} /></group>)}</group>
      <Tag text={waiting ? `CEO · ${waiting} waiting for you` : "CEO"} y={2.4} style={waiting ? "alert" : "plain"} />
    </group>
  );
}

/** ลูกปิงปอง วางอยู่บนโต๊ะเมื่อไม่ได้เล่น */
function Rally({ ball, fun, ticks, clay }: { ball: ReturnType<typeof holding>["ball"]; fun: Break; ticks: Set<Tick>; clay: MeshLambertMaterial }) {
  const ref = useRef<Mesh>(null), k = useRef(0), [x, mid] = SPOTS[2]!.look;
  useEffect(() => { const tick: Tick = (dt, t) => {
    const on = paired(fun, 2) && performance.now() < fun.until; k.current = damp(k.current, on ? 1 : 0, 5, dt); if (!on && k.current < 0.01) k.current = 0;
    const turn = (t / RALLY) % 1, back = turn >= 0.5, u = (turn * 2) % 1, z = (back ? 1 - u : u) * 2.7 - 1.35, a = u / 0.68, b = (u - 0.68) / 0.32, y = u < 0.68 ? 1.12 * (1 - a) + 0.86 * a + a * (1 - a) * 0.75 : 0.86 * (1 - b) + 1.12 * b + b * (1 - b) * 0.3, w = k.current;
    ref.current?.position.set(x + Math.sin(t * 0.9) * 0.22 * w + 0.3 * (1 - w), y * w + 0.86 * (1 - w), mid + z * w + 0.5 * (1 - w)); return on ? 1 : k.current ? 2 : 0;
  }; ticks.add(tick); return () => { ticks.delete(tick); }; }, []);
  return <mesh ref={ref} geometry={ball} material={clay} raycast={none} />;
}
const paired = (fun: Break, spot: number) => SPOTS[spot]!.play !== "tennis" || (fun.here.has(2) && fun.here.has(3));

function Worker({ person, visit, selected, ticks, fun, held, wake, clay, dot, onSelect, onMenu }: { person: Person; visit: Visit; selected: boolean; ticks: Set<Tick>; fun: Break; held: ReturnType<typeof holding>; wake: () => void } & Skin & Pick<Props, "onSelect" | "onMenu">) {
  const { employee: e, activity, line } = person, b = useBody(e.role), [speech, setSpeech] = useState("");
  const root = useRef<Group>(null), figure = useRef<Group>(null), head = useRef<Group>(null), lids = useRef<Mesh>(null), limbs = useRef<Record<"al" | "ar" | "ll" | "lr", Mesh | null>>({ al: null, ar: null, ll: null, lr: null }), ring = useRef<Mesh>(null), item = useRef<Mesh>(null), tablet = useRef<Mesh>(null);
  const seat = deskOf(e.role).seat, home = placeOf(person), spot = person.spot === null ? null : SPOTS[person.spot]!;
  const s = useRef({ at: home, path: [] as P[], speed: 0, stay: 0, busy: false, ready: false, wait: 0, home, spot: person.spot, hold: 0, play: 0, seen: visit?.id, visiting: false, face: null as P | null, angle: spot ? Math.atan2(spot.look[0] - home[0], spot.look[1] - home[1]) : deskOf(e.role).face, sit: spot && !spot.sit ? 0 : 1, stride: 0, gait: 0, work: 0, tab: 0, ring: 0, on: false, blink: 2 + Math.random() * 3 }).current;
  const calm = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const go = (to: P) => { if (calm) { s.at = to; s.path = []; } else s.path = roundPath([s.at, ...route(s.at, to)]).slice(1); };
  useEffect(() => { s.busy = activity === "working"; s.ready = activity === "standby" || activity === "waiting"; s.on = selected; if (s.spot !== person.spot) { if (s.spot !== null) fun.here.delete(s.spot); s.spot = person.spot; } if (home.join() !== s.home.join()) { s.home = home; if (!s.visiting) go(home); } wake(); });
  useEffect(() => { if (visit && visit.id !== s.seen) { s.seen = visit.id; s.visiting = true; s.face = visit.face; s.stay = STAY; setSpeech(visit.text); if (!calm) go(visit.to); wake(); } }, [visit?.id]);
  useEffect(() => {
    const tick: Tick = (dt, t) => {
      const g = root.current, f = figure.current, h = head.current, { al, ar, ll, lr } = limbs.current; if (!g || !f || !h || !al || !ar || !ll || !lr) return 0;
      const leisure = s.spot !== null && !s.visiting, heading = walk(s, dt, leisure ? 1.9 : s.busy && !s.visiting ? 2.3 : 2.9), walking = heading !== null; let pace: Pace = s.visiting || (walking && !leisure) ? 2 : walking ? 1 : s.busy && !calm ? 1 : 0;
      const spot = s.spot === null ? null : SPOTS[s.spot]!, rests = !!spot && !walking && !s.visiting && !s.path.length && s.at[0] === spot.at[0] && s.at[1] === spot.at[1]; if (rests) fun.here.add(s.spot!); else if (s.spot !== null) fun.here.delete(s.spot);
      const plays = rests && !calm && performance.now() < fun.until && paired(fun, s.spot!); if (plays) pace = Math.max(pace, 1) as Pace;
      const awaits = s.ready && !walking && !s.visiting && !s.path.length, alive = awaits && !calm && performance.now() < fun.until; if (alive) pace = Math.max(pace, 1) as Pace;
      if (!walking && s.visiting) { s.stay -= dt; if (s.stay <= 0) { s.visiting = false; setSpeech(""); go(s.home); } }
      const [mx, mz] = ROOMS.meeting.at, face = walking ? heading : s.visiting && s.face ? Math.atan2(s.face[0] - s.at[0], s.face[1] - s.at[1]) : rests ? Math.atan2(spot.look[0] - s.at[0], spot.look[1] - s.at[1]) : s.home.join() === seat.join() ? deskOf(e.role).face : Math.atan2(mx - s.at[0], mz - s.at[1]);
      const k = calm ? 1e3 : 1, to = { sit: walking || s.visiting || (rests && !spot.sit) ? 0 : 1, hold: rests ? 1 : 0, play: plays || alive ? 1 : 0, wait: awaits ? 1 : 0, gait: walking ? Math.min(1, s.speed / 1.6) : 0, work: s.busy && !walking && !s.visiting ? 1 : 0, tab: s.busy && walking && !s.visiting && !calm ? 1 : 0, ring: s.on ? 1 : 0 };
      s.angle = dampAngle(s.angle, face, 9 * k, dt); let rest = Math.abs(Math.sin((s.angle - face) / 2)); for (const [n, v] of [["sit", 7], ["gait", 10], ["work", 6], ["tab", 9], ["ring", 14], ["hold", 7], ["wait", 5], ["play", 5]] as const) { s[n] = damp(s[n], to[n], v * k, dt); rest = Math.max(rest, Math.abs(s[n] - to[n])); if (Math.abs(s[n] - to[n]) < 0.004) s[n] = to[n]; }
      if (rest > 0.004) pace = Math.max(pace, leisure ? 1 : 2) as Pace; // เดินเล่นวาด 30 ภาพต่อวินาที
      s.stride += s.speed * dt * 4.6; const swing = Math.sin(s.stride) * s.gait, type = s.work * (s.busy ? 1 : 0), talk = !walking && s.visiting ? Math.sin(t * 5.2) : 0;
      g.position.set(s.at[0], 0.04, s.at[1]); g.rotation.y = s.angle;
      f.position.y = s.sit * SIT + Math.abs(Math.cos(s.stride)) * 0.055 * s.gait + type * Math.sin(t * 2.1) * 0.008; f.position.z = s.sit * 0.1; f.rotation.set(0.07 * s.gait + type * 0.05, swing * 0.05, Math.cos(s.stride) * 0.035 * s.gait);
      ll.rotation.x = swing * 0.75 - s.sit * 1.4; lr.rotation.x = -swing * 0.75 - s.sit * 1.4;
      const rest1 = -s.sit * 0.62, reach = type * -0.5; al.rotation.set(-swing * 0.62 + rest1 + reach + type * Math.sin(t * 15) * 0.07, 0, 0.13 - type * 0.24); ar.rotation.set(swing * 0.62 + rest1 + reach + type * Math.sin(t * 15 + 2.2) * 0.07 + (talk ? -0.8 + talk * 0.22 : 0), 0, -0.13 + type * 0.24);
      h.rotation.set(type * (0.1 + Math.sin(t * 1.3) * 0.03) + talk * 0.05, type * Math.sin(t * 0.7) * 0.12, talk * 0.04);
      if (s.tab) { // ได้งานระหว่างอยู่นอกโต๊ะ: ถือแท็บเล็ตด้วยมือซ้าย แตะหน้าจอด้วยมือขวา ถึงโต๊ะแล้วจึงใช้แล็ปท็อป
        const k = s.tab, mix = (a: number, b: number) => a + (b - a) * k, tap = Math.max(0, Math.sin(t * 9)) * (Math.sin(t * 1.7) > -0.5 ? 1 : 0);
        al.rotation.set(mix(al.rotation.x, -1.12), 0, mix(al.rotation.z, -0.3)); ar.rotation.set(mix(ar.rotation.x, -1.2 - tap * 0.13), 0, mix(ar.rotation.z, 0.32 + Math.sin(t * 2.3) * 0.09)); h.rotation.x += 0.2 * k; h.rotation.y += Math.sin(t * 0.9) * 0.06 * k;
      }
      if (tablet.current) { tablet.current.visible = s.tab > 0.05; tablet.current.scale.setScalar(Math.max(0.05, s.tab)); }
      if (s.wait) { // เตรียมพร้อมที่โต๊ะ: นั่งตัวตรง มือวางบนโต๊ะ แล้วสลับ มองไปทางประตู เคาะนิ้ว ดูนาฬิกา และเลื่อนดูหน้าจอ
        const k = s.wait, m = s.play, mix = (a: number, b: number) => a + (b - a) * k, n = e.name.length * 1.7 + e.role.length * 3.1, part = ((t + n * 5) % 24) / 6, u = part % 1, act = Math.floor(part), on = Math.sin(Math.PI * u) ** 0.6 * m;
        let l = -0.98, r = -0.98, lz = -0.12, rz = 0.12, nod = 0.02 + Math.sin(t * 1.5 + n) * 0.015 * m, turn = 0;
        if (act === 0) { turn = Math.sin(u * Math.PI * 2) * 0.6 * m; nod -= 0.05 * on; }
        else if (act === 1) { r += Math.max(0, Math.sin(t * 11)) * 0.13 * on; turn = -0.12 * on; nod += 0.06 * on; }
        else if (act === 2) { l -= 0.5 * on; lz = -0.12 - 0.42 * on; turn = 0.22 * on; nod += 0.24 * on; }
        else { r -= (0.14 + Math.sin(t * 3.2) * 0.05) * on; nod += 0.13 * on; turn = Math.sin(t * 0.9) * 0.06 * on; }
        al.rotation.set(mix(al.rotation.x, l), 0, mix(al.rotation.z, lz)); ar.rotation.set(mix(ar.rotation.x, r), 0, mix(ar.rotation.z, rz)); h.rotation.x += nod * k; h.rotation.y += turn * k; f.position.y += Math.sin(t * 1.5 + n) * 0.006 * m * k;
      }
      if (spot && s.hold) { // ท่าพักผ่อน: hold คือถือของ play คือขยับเล่น
        const n = s.spot!, k = s.hold, m = s.play, mix = (a: number, b: number) => a + (b - a) * k; let l = -0.5, r = -0.9, spread = 0;
        if (spot.play === "drink") { const sip = Math.max(0, Math.sin(t * 0.8 + n * 1.9)) ** 8 * m; r = -0.95 - sip * 1.1; spread = sip * 0.35; h.rotation.x += -sip * 0.16 * k; h.rotation.y += Math.sin(t * 0.5 + n) * 0.16 * m * k; if (!spot.sit) l = -0.1; }
        else if (spot.play === "tennis") { const ph = (t / RALLY + (n === 2 ? 0 : 0.5)) % 1, near = Math.min(ph, 1 - ph) * RALLY, hit = Math.exp(-((near / 0.13) ** 2)) * m; r = -1.0 - hit * 0.6; l = -0.35; spread = hit * 0.5; f.position.y += Math.abs(Math.sin((t * Math.PI * 2) / RALLY)) * 0.035 * m * k; f.rotation.y += hit * 0.3 * k; }
        else if (spot.play === "look") { l = r = 0.28; spread = 0.12; h.rotation.y += Math.sin(t * 0.55 + n) * 0.42 * m * k; h.rotation.x += Math.sin(t * 0.8 + n) * 0.06 * m * k; }
        else if (spot.play === "relax") { const up = Math.max(0, Math.sin(t * 0.33 + n * 1.7)) ** 6 * m; l = -0.62 - up * 2.1; r = l; spread = 0.1 + up * 0.35; f.rotation.x -= (0.06 + up * 0.1) * k; h.rotation.x -= up * 0.2 * k; h.rotation.y += Math.sin(t * 0.4 + n) * 0.35 * (1 - up) * m * k; al.rotation.z = mix(al.rotation.z, -spread); }
        else if (spot.play === "talk") { // ผลัดกันพูดทีละคน ผู้ฟังหันมองและพยักหน้า
          const there = chatOf(n)!.filter((i) => fun.here.has(i)), turn = there.length > 1 ? there[Math.floor(t / 3.4) % there.length]! : -1, mine = turn === n;
          l = mine ? -0.35 + Math.sin(t * 2.3 + n) * 0.2 * m : -0.08; r = mine ? -0.85 + Math.sin(t * 4.1 + n) * 0.3 * m : -0.08; spread = mine ? 0.12 : 0.02;
          if (turn >= 0 && !mine) { const [x, z] = SPOTS[turn]!.at, side = Math.atan2(x - s.at[0], z - s.at[1]) - s.angle; h.rotation.y += Math.atan2(Math.sin(side), Math.cos(side)) * 0.8 * m * k; h.rotation.x += Math.max(0, Math.sin(t * 3 + n)) ** 4 * 0.14 * m * k; } else h.rotation.x += Math.sin(t * 4.4) * 0.05 * m * k;
        }
        else { const fast = spot.play === "console" ? 0.04 : 0.09; l = r = spot.play === "console" ? -0.95 : -1.2; l += Math.sin(t * 11 + n) * fast * m; r += Math.sin(t * 9 + n * 2) * fast * m; spread = 0.16; f.rotation.z += Math.sin(t * 1.7 + n * 2) * 0.05 * m * k; h.rotation.x += 0.08 * k; al.rotation.z = mix(al.rotation.z, -0.16); }
        al.rotation.x = mix(al.rotation.x, l); ar.rotation.x = mix(ar.rotation.x, r); ar.rotation.z = mix(ar.rotation.z, spread - 0.04);
      }
      if (item.current) item.current.visible = s.hold > 0.4;
      if (pace) { s.blink -= dt; if (s.blink < 0) s.blink = 2.4 + Math.random() * 3; } if (lids.current) lids.current.visible = pace > 0 && s.blink < 0.13;
      if (ring.current) { ring.current.visible = s.ring > 0.02; ring.current.scale.setScalar(0.7 + s.ring * 0.3); }
      return pace;
    };
    ticks.add(tick); wake(); return () => { ticks.delete(tick); if (s.spot !== null) fun.here.delete(s.spot); };
  }, [b]);
  const ready = activity === "standby" || activity === "waiting", text = speech || (activity === "idle" || (ready && !selected) ? "" : line);
  return (
    <group ref={root}>
      <mesh visible={false} position-y={0.95} onClick={(ev) => { if (ev.delta > 4) return; ev.stopPropagation(); onSelect(e.id, ev.shiftKey); }} onContextMenu={(ev) => { ev.stopPropagation(); onMenu(e.id, ev.nativeEvent.clientX, ev.nativeEvent.clientY); }}
        onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}><boxGeometry args={[1, 2, 0.9]} /></mesh>
      <Shade dot={dot} />
      <mesh ref={ring} visible={false} rotation-x={-Math.PI / 2} position-y={0.06} raycast={none}><ringGeometry args={[0.62, 0.74, 40]} /><meshBasicMaterial color="#f0b64a" transparent opacity={0.95} depthWrite={false} /></mesh>
      <group ref={figure}>
        <mesh geometry={b.torso} material={clay} raycast={none} /><group ref={head} position-y={JOINT.neck}><mesh geometry={b.head} material={clay} raycast={none} /><mesh ref={lids} geometry={b.lids} material={clay} visible={false} raycast={none} /></group>
        {([["al", b.arm, JOINT.arm, 1], ["ar", b.arm, JOINT.arm, -1], ["ll", b.leg, JOINT.leg, 1], ["lr", b.leg, JOINT.leg, -1]] as const).map(([n, geo, [x, y, z], side]) => <mesh key={n} ref={(m) => { limbs.current[n] = m; }} geometry={geo} material={clay} position={[x * side, y, z]} raycast={none}>{n === "ar" && spot && (spot.play === "drink" || spot.play === "tennis" || spot.play === "console") && <mesh ref={item} visible={false} geometry={held[spot.play]} material={clay} raycast={none} />}</mesh>)}
        <mesh ref={tablet} visible={false} geometry={held.tablet} material={clay} position={[0, 0.76, 0.5]} rotation-x={-0.7} raycast={none} />
      </group>
      <Tag text={given(e)} sub={ready && !selected ? `${e.title} · ${ACTIVITY[activity]}` : e.title} y={2.32} style={selected ? "chosen" : "plain"} />
      {text && <Bubble text={text} y={2.86} tone={speech ? "speech" : "work"} />}
    </group>
  );
}
