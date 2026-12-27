import type { Change } from "../server/types.ts";

export type Ordered = Change & { kindOf: "code" | "tests" | "other" };
const ORDER: Ordered["kindOf"][] = ["code", "tests", "other"];
const kindOf = (path: string): Ordered["kindOf"] => {
  if (/(^|\/)(tests?|__tests__)\/|(^|\/)test_[^/]*$|[._]test\.\w+$|\.spec\.\w+$/i.test(path)) return "tests";
  return /\.(md|txt|json|ya?ml|toml|lock|cfg|ini|csv|png|jpe?g|svg|pdf)$/i.test(path) || !/\.\w+$/.test(path) ? "other" : "code";
};
/** ลำดับการอ่านที่ระบบจัดเอง: โค้ด ชุดทดสอบ แล้วไฟล์อื่น ในกลุ่มเดียวกันไฟล์ที่แก้มากอยู่ก่อน แสดงครบทุกไฟล์เสมอ */
export const readingOrder = (changes: Change[]): Ordered[] => changes.map((c) => ({ ...c, kindOf: kindOf(c.path) }))
  .sort((a, b) => ORDER.indexOf(a.kindOf) - ORDER.indexOf(b.kindOf) || b.added + b.removed - a.added - a.removed);
