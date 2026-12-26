/** วาดภาพเฉพาะเมื่อมีการเปลี่ยนแปลง: เดินหรือหมุนกล้อง 60 ภาพต่อวินาที นั่งทำงาน 30 ภาพต่อวินาที และไม่วาดเมื่อว่างหรือซ่อนแท็บ */
export type Pace = 0 | 1 | 2; // 0 หยุด, 1 เคลื่อนไหวเบา, 2 เคลื่อนที่
/** พนักงานขยับเล่นเฉพาะช่วงที่มีคนใช้หน้าเว็บอยู่ หลังจากนั้นหยุดนิ่งเพื่อไม่ใช้ GPU */
export const WATCHED = 5 * 60_000, INPUTS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
const GAP = { 1: 1000 / 30, 2: 1000 / 60 };
export function createFrames(draw: (nowMs: number) => Pace, clock = { now: () => performance.now(), raf: (f: () => void) => requestAnimationFrame(f), cancel: (id: number) => cancelAnimationFrame(id), hidden: () => document.hidden }) {
  let pending = 0, last = -Infinity, dead = false, count = 0, pace: Pace = 2;
  const queue = () => { if (!pending && !dead) pending = clock.raf(step) || 1; };
  const step = () => {
    pending = 0; if (dead || clock.hidden()) return;
    const t = clock.now();
    if (t - last < GAP[pace === 1 ? 1 : 2] - 2) return queue();
    last = t; count++; pace = draw(t); if (pace) queue();
  };
  return { request() { pace = 2; queue(); }, count: () => count, stop() { dead = true; if (pending) clock.cancel(pending); } };
}
