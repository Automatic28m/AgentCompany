import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parse } from "yaml";
import type { GoogleSheet, Project, SharedFolder } from "./types.ts";

function sharedOf(list: any, file: string): SharedFolder[] {
  return (list ?? []).map((x: any) => {
    const path = String(x?.path ?? "").replace(/\/+$/, "");
    if (!path || path.startsWith("/") || path.split("/").some((s) => ["", ".", ".."].includes(s)) || !["documents", "dataset"].includes(x.kind)) throw new Error(`Invalid shared folder: ${JSON.stringify(x)} (${file})`);
    return { path, kind: x.kind, ...(x.summarise ? { summarise: x.summarise.map(String) } : {}) };
  });
}
const SAFE = /^[\p{L}\p{M}\p{N}_-][\p{L}\p{M}\p{N}_ .-]{0,59}$/u; // ชื่อนี้กลายเป็นชื่อไฟล์
function sheetsOf(list: any, file: string): GoogleSheet[] {
  return (list ?? []).map((x: any) => {
    const tabs = Object.entries(x?.tabs ?? {}).map(([name, gid]) => ({ name, gid: String(gid) }));
    if (!SAFE.test(x?.name ?? "") || !/^[\w-]{20,}$/.test(x.id ?? "") || !tabs.length || tabs.some((t) => !SAFE.test(t.name) || !/^\d+$/.test(t.gid))) throw new Error(`Invalid Google Sheet: ${JSON.stringify(x)} (${file})`);
    return { name: x.name, id: x.id, tabs };
  });
}
export function loadProject(file: string): Project {
  const y = parse(readFileSync(file, "utf8")) ?? {};
  const need = (path: string): any => {
    const v = path.split(".").reduce((o: any, k) => o?.[k], y);
    if (v === undefined || v === null || v === "") throw new Error(`The project file is incomplete. Missing field: ${path} (${file})`);
    return v;
  };
  return {
    id: String(need("id")), name: String(need("name")), root: need("location.root"), repo: need("location.repo"), baseBranch: need("location.base_branch"),
    areas: { ownedByCeo: need("areas.owned_by_ceo"), ownedByTeammates: need("areas.owned_by_teammates"), shared: need("areas.shared") },
    deniedPaths: need("permissions.denied_paths"), deniedExcept: y.permissions.denied_paths_except ?? [],
    client: String(y.client ?? ""), readFirst: y.read_first ?? [], readFirstOutsideRepo: y.read_first_outside_repo ?? [],
    checks: y.checks ?? [], targets: y.quality_targets ?? {}, teamGuard: y.team_pr_guard !== false, sharedFolders: sharedOf(y.shared_folders, file), googleSheets: sheetsOf(y.google_sheets, file),
  };
}

const fold = (s: string) => s.normalize("NFC").toLowerCase();
function globToRegExp(glob: string): RegExp {
  const body = fold(glob).replace(/\*\*\/|\*\*|\*|[.+?^${}()|[\]\\]/g, (m) => m === "**/" ? "(?:.*/)?" : m === "**" ? ".*" : m === "*" ? "[^/]*" : `\\${m}`);
  return new RegExp(`^${body}$`, "s");
}

type Rules = Pick<Project, "deniedPaths" | "deniedExcept"> & { repo?: string };
/** relPath นับจาก repo หรือจาก root ของโปรเจกต์ก็ได้ ตรวจโฟลเดอร์แม่ทุกชั้นด้วย */
export function isDenied(p: Rules, relPath: string): boolean {
  const deny = p.deniedPaths.map(globToRegExp), except = p.deniedExcept.map(globToRegExp);
  const hit = (path: string) => {
    const parts = fold(path).split("/");
    return parts.some((_, i) => { const x = parts.slice(0, i + 1).join("/"); return deny.some((r) => r.test(x)) && !except.some((r) => r.test(x)); });
  };
  return hit(relPath) || (p.repo ? hit(`${basename(p.repo)}/${relPath}`) : false);
}
