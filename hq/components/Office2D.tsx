import { ROOMS, chatOf, deskOf, placeOf, roomAt, SPOTS, type RoomId } from "@/lib/office";
import { ACTIVITY, given } from "@/lib/labels";
import { Avatar } from "./Avatar";
import type { Person } from "./Office3D";

/** ห้องที่อยู่ขณะนี้ ผู้ที่อยู่ในทางเดินแสดงในห้องของฝ่ายตนเอง */
const roomOf = (p: Person) => (p.activity === "meeting" ? "meeting" : p.spot === null ? null : roomAt(placeOf(p))) ?? deskOf(p.employee.role).room;
function doingOf(p: Person, people: Person[]): string {
  if (p.spot === null) return ""; const area = chatOf(p.spot), mates = area ? people.filter((x) => x !== p && x.spot !== null && area.includes(x.spot)).map((x) => given(x.employee)) : [];
  return `: ${SPOTS[p.spot]!.doing.toLowerCase()}${mates.length ? ` with ${mates.join(" and ")}` : ""}`;
}
export function Office2D({ people, selected, onSelect, onMenu, left }: { left: number; people: Person[]; selected: string[]; onSelect: (id: string | null, add: boolean) => void; onMenu: (id: string | null, x: number, y: number) => void }) {
  return (
    <div className="scroll grid h-full auto-rows-max grid-cols-1 content-start gap-3 p-4 pt-36 pb-64 sm:grid-cols-2 lg:pr-24 lg:pb-56 xl:grid-cols-3" style={left ? { paddingLeft: left + 16 } : undefined}>
      {(Object.keys(ROOMS) as RoomId[]).filter((r) => r !== "ceo").map((r) => {
        const here = people.filter((p) => roomOf(p) === r), staff = people.some((p) => ROOMS[r].roles.includes(p.employee.role));
        return (
          <section key={r} className="min-h-32 rounded-2xl p-3" style={{ background: ROOMS[r].color }}>
            <h2 className="h mb-2">{ROOMS[r].name}</h2>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {here.map((p) => { const { employee: e, activity, line } = p; return (
                <button key={e.id} type="button" aria-pressed={selected.includes(e.id)} onClick={(ev) => onSelect(e.id, ev.shiftKey)} onContextMenu={(ev) => { ev.preventDefault(); onMenu(e.id, ev.clientX, ev.clientY); }}
                  className={`flex w-full min-w-0 items-center gap-2 rounded-xl border-2 bg-surface/80 p-2 text-left ${selected.includes(e.id) ? "border-brand" : "border-transparent"}`}>
                  <Avatar role={e.role} />
                  <span className="min-w-0"><span className="block text-sm font-medium">{given(e)} · {e.title}</span><span className="sub block truncate">{ACTIVITY[activity]}{line && activity !== "idle" && line !== ACTIVITY[activity] ? `: ${line}` : ""}{doingOf(p, people)}</span></span>
                </button>
              ); })}
              {!here.length && <p className="sub">{r === "meeting" ? "No meeting in progress" : r === "lounge" ? "Nobody is on a break" : staff ? "On a break or in a meeting" : "No employees yet"}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
