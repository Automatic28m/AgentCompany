import { COLORS } from "@/lib/office";
import type { Role } from "@/server/types";
import { usePortraits } from "./portraits";
/** ภาพครึ่งตัวของพนักงานบนพื้นสีประจำตำแหน่ง */
export function Avatar({ role, className = "size-10 rounded-full" }: { role: Role; className?: string }) {
  const src = usePortraits()[role], c = COLORS[role];
  return <span aria-hidden className={`block shrink-0 overflow-hidden ${className}`} style={{ background: `radial-gradient(circle at 50% 35%, color-mix(in srgb, ${c} 26%, #fff6e4), color-mix(in srgb, ${c} 58%, #ecd8b6))` }}>{src && <img src={src} alt="" className="size-full object-cover" />}</span>;
}
