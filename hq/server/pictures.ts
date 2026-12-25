import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const MAX_PICTURES = 5, MAX_PICTURE_BYTES = 5 * 1024 * 1024;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg)$/;
/** ดูชนิดจากเนื้อไฟล์ ไม่เชื่อชื่อหรือชนิดที่ส่งมา */
const kindOf = (b: Buffer) => (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "png" : b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "jpg" : null);
export function createPictures(data: string) {
  const dir = join(data, "pictures"), path = (id: string) => { const f = join(dir, id); if (!ID.test(id) || !existsSync(f)) throw new Error("Picture not found"); return f; };
  return {
    path,
    save(b: Buffer): string {
      const kind = kindOf(b); if (!kind) throw new Error("Only PNG and JPEG pictures are supported"); if (b.length > MAX_PICTURE_BYTES) throw new Error("The picture is larger than 5 MB");
      mkdirSync(dir, { recursive: true }); const id = `${randomUUID()}.${kind}`; writeFileSync(join(dir, id), b, { flag: "wx", mode: 0o600 }); return id;
    },
    /** ตรวจรายการที่แนบมากับคำสั่ง */
    check(ids: unknown): string[] { if (ids === undefined) return []; if (!Array.isArray(ids) || ids.length > MAX_PICTURES) throw new Error(`Attach at most ${MAX_PICTURES} pictures`); return ids.map((id) => { path(String(id)); return String(id); }); },
    /** ไฟล์ที่จะวางใน _company/pictures ให้พนักงานเปิดดู */
    files: (ids: string[]): Record<string, Buffer> => Object.fromEntries(ids.map((id, i) => [`pictures/${i + 1}.${id.split(".")[1]}`, readFileSync(path(id))])),
  };
}
