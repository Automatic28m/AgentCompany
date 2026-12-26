import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

/** วิธีเขียนรายงานของ CEO อ่านใหม่ทุกครั้ง การแก้ไฟล์จึงมีผลกับรายงานถัดไปทันที
 * Agent เปิดโฟลเดอร์ส่วนตัวของ CEO ไม่ได้ ระบบจึงใส่เนื้อหาไว้ในคำสั่งแทน */
export type Guide = { name: string; text: string };
export function readGuide(file = process.env.HQ_REPORT_GUIDE || join(homedir(), ".claude/skills/clear-presentation/SKILL.md")): Guide | null {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, "utf8").replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
  return text ? { name: basename(file) === "SKILL.md" ? basename(dirname(file)) : basename(file), text } : null;
}
/** ข้อจำกัดของไฟล์รายงานมาก่อน เพราะ Agent ถามกลับและวาดกราฟไม่ได้ */
export const guideNote = (g: Guide) => `# The CEO's method for reports: ${g.name}

Follow this method for the whole report. Plan the audience, questions and messages first, then write. Before you answer, go through its final checks and fix what fails. Three limits apply here:
- The format, length and language in the assignment below take priority over the method.
- The report has text, lists, tables, and the bar and line charts described in the assignment. The system draws them and picks the colours. For any other visual, use a small table.
- You can't ask the CEO or open files the method refers to. State an open question or an unconfirmed cause as such.

<method>
${g.text}
</method>`;
