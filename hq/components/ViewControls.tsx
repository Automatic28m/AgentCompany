"use client";
import { Home, LayoutGrid, Minus, Orbit, Plus } from "lucide-react";
import { useRef, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import { type Camera, TILT } from "./rig";

const NORTH = 7, wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180, snap = (d: number) => (Math.abs(wrap(d)) < NORTH ? 0 : wrap(d));
const POINTS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"], facing = (b: number) => POINTS[Math.round((wrap(b) + 360) / 45) % 8]!;
const Icon = ({ name, onClick, children }: { name: string; onClick: () => void; children: ReactNode }) => <button type="button" aria-label={name} data-tip={name} onClick={onClick} className="btn-icon">{children}</button>;

/** ตัวควบคุมมุมมองแบบแผนที่: กลับมุมเริ่มต้น ซูม เอียง และเข็มทิศที่ลากหมุนได้ */
export function ViewControls({ camera, flat, setFlat, compact }: { compact: boolean; camera: Camera | null; flat: boolean; setFlat: (v: boolean) => void }) {
  if (flat) return <div className="panel !rounded-full"><button type="button" className="btn-icon w-auto px-4 text-sm font-medium" onClick={() => setFlat(false)}>3D view</button></div>;
  return (
    <>
      <div className="panel flex flex-col !rounded-full"><Icon name="Reset view" onClick={() => camera?.reset()}><Home size={18} aria-hidden /></Icon><Icon name="2D view" onClick={() => setFlat(true)}><LayoutGrid size={18} aria-hidden /></Icon></div>
      <div className="panel flex flex-col !rounded-full"><Icon name="Zoom in" onClick={() => camera?.zoom(0.72)}><Plus size={18} aria-hidden /></Icon><Icon name="Zoom out" onClick={() => camera?.zoom(1.38)}><Minus size={18} aria-hidden /></Icon></div>
      {camera && !compact && <Heading camera={camera} />}
    </>
  );
}
function Heading({ camera }: { camera: Camera }) {
  const { bearing, tilt } = useSyncExternalStore(camera.subscribe, camera.read), top = tilt < TILT.min + 4, drag = useRef<{ angle: number; from: number; moved: boolean } | null>(null), pointing = useRef(false);
  const angle = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI; };
  return (
    <>
      <div className="panel hidden flex-col !rounded-full sm:flex">
        <Icon name={top ? "Angled view" : "View from above"} onClick={() => camera.tilt(top ? TILT.home : TILT.min)}><Orbit size={18} aria-hidden /></Icon>
        <input type="range" className="slider slider-tilt" min={TILT.min} max={TILT.max} step={1} value={Math.round(tilt)} aria-label="Camera tilt" aria-valuetext={`${Math.round(tilt)} degrees`} onChange={(e) => camera.tilt(+e.target.value, true)} />
      </div>
      <div className="panel flex items-center !rounded-full">
        <input type="range" className="slider slider-turn ml-4 hidden w-24 lg:block" min={-180} max={180} step={1} value={Math.round(bearing)} aria-label="Turn the office" aria-valuetext={`Facing ${facing(bearing)}`} onPointerDown={() => { pointing.current = true; }} onPointerUp={() => { pointing.current = false; }} onChange={(e) => camera.turn(pointing.current ? snap(+e.target.value) : +e.target.value, true)} />
        <button type="button" aria-label={`Face north. Now facing ${facing(bearing)}`} data-tip="Drag to turn, click to face north" className="btn-icon touch-none"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { angle: angle(e), from: bearing, moved: false }; }} onPointerMove={(e) => { const d = drag.current; if (!d) return; const turn = wrap(angle(e) - d.angle); if (!d.moved && Math.abs(turn) < 5) return; d.moved = true; camera.turn(snap(d.from - turn), true); }}
          onPointerUp={() => { const moved = drag.current?.moved; drag.current = null; if (!moved) camera.turn(0); }} onPointerCancel={() => { drag.current = null; }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); camera.turn(0); } }}>
          <svg viewBox="0 0 44 44" className="col-start-1 row-start-1 size-11" style={{ transform: `rotate(${-bearing}deg)` }} aria-hidden>{Array.from({ length: 23 }, (_, i) => (i + 1) * 15).map((a) => <line key={a} x1="22" x2="22" y1="5" y2={a % 90 ? 8 : 10} transform={`rotate(${a} 22 22)`} stroke="currentColor" strokeWidth={a % 90 ? 1 : 1.75} strokeLinecap="round" opacity={a % 90 ? 0.45 : 0.9} />)}<path d="M22 3.5 25.2 10.5H18.8Z" fill="var(--warn)" /></svg>
          <span aria-hidden className="col-start-1 row-start-1 text-sm font-semibold">N</span>
        </button>
      </div>
    </>
  );
}
