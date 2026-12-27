import type { Change, Reading } from "../server/types.ts";

export type Ordered = Change & { level: Reading["level"] | "unrated"; why: string };
const ORDER: Ordered["level"][] = ["unrated", "core", "feature", "isolated"];
/** จัดลำดับการอ่านตามความเห็นของ QA โดยแสดงครบทุกไฟล์เสมอ ไฟล์ที่ QA ไม่ได้จัดอยู่ก่อนเพื่อไม่ให้ถูกมองข้าม */
export function readingOrder(changes: Change[], review: Reading[] | undefined): Ordered[] {
  return changes.map((c): Ordered => { const r = review?.find((x) => x.file === c.path); return { ...c, level: r?.level ?? "unrated", why: r?.why ?? "" }; })
    .sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));
}
