import { useEffect, useState } from "react";
import { AmbientLight, DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { ROLES } from "@/server/roles";
import type { Role } from "@/server/types";
import { JOINT, personModel, type Who } from "./people";

let cache: Promise<Partial<Record<Who, string>>> | null = null;
/** ถ่ายภาพตัวละครทุกคนครั้งเดียวแล้วคืนการ์ดจอ หน้ารายชื่อจึงใช้ภาพนิ่ง ไม่ต้องวาด 3 มิติซ้ำ */
async function shoot() {
  const out: Partial<Record<Who, string>> = {}; let gl: WebGLRenderer;
  try { gl = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }); } catch { return out; }
  gl.setSize(224, 224, false); const cam = new PerspectiveCamera(27, 1, 0.1, 20), mat = new MeshLambertMaterial({ vertexColors: true });
  cam.position.set(0.75, 1.62, 3.75); cam.lookAt(0, 1.33, 0);
  for (const who of [...(Object.keys(ROLES) as Role[]), "ceo"] as Who[]) {
    const scene = new Scene(), key = new DirectionalLight("#fff0d8", 2.5), fill = new DirectionalLight("#ffd3a0", 0.8), b = personModel(who); key.position.set(2, 4, 4); fill.position.set(-4, 2, 1); scene.add(new AmbientLight("#ffe9d2", 1.5), key, fill, new Mesh(b.torso, mat));
    const head = new Mesh(b.head, mat); head.position.y = JOINT.neck; scene.add(head);
    for (const s of [-1, 1]) { const arm = new Mesh(b.arm, mat); arm.position.set(s * JOINT.arm[0], JOINT.arm[1], 0); arm.rotation.z = s * 0.22; scene.add(arm); }
    gl.render(scene, cam); const blob = await new Promise<Blob | null>((r) => gl.domElement.toBlob(r, "image/webp", 0.92)); if (blob) out[who] = URL.createObjectURL(blob); for (const g of Object.values(b)) g.dispose();
  }
  mat.dispose(); gl.dispose(); gl.forceContextLoss(); return out;
}
export function usePortraits() { const [p, set] = useState<Partial<Record<Who, string>>>({}); useEffect(() => { let on = true; void (cache ??= shoot()).then((x) => on && set(x)); return () => { on = false; }; }, []); return p; }
