import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { CompanyEvent, Employee, Hire, Improvement, Job, Lesson, Meeting, Message, Note, Proposal, Question, Report, Task } from "./types.ts";

export type Tables = {
  employees: Employee; tasks: Task; jobs: Job; messages: Message; hires: Hire; proposals: Proposal; meetings: Meeting;
  questions: Question; reports: Report; lessons: Lesson; improvements: Improvement; notes: Note;
};
export type NewEvent = Omit<CompanyEvent, "id" | "at">;
export type Store = ReturnType<typeof openStore>;

export function openStore(file: string) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA cache_size=-4000;
    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, project_id TEXT, task_id TEXT, employee_id TEXT, kind TEXT NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS events_task ON events(task_id, id);
    CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
    CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
    CREATE TABLE IF NOT EXISTS records(seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, UNIQUE(kind, id));
    CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, json TEXT NOT NULL);`);
  const q = {
    add: raw.prepare("INSERT INTO events(at,project_id,task_id,employee_id,kind,text,data) VALUES(?,?,?,?,?,?,?)"),
    after: raw.prepare("SELECT * FROM events WHERE id>? ORDER BY id LIMIT ?"),
    forTask: raw.prepare("SELECT * FROM (SELECT * FROM events WHERE task_id=? ORDER BY id DESC LIMIT ?) ORDER BY id"),
    last: raw.prepare("SELECT max(id) AS id FROM events"),
    put: raw.prepare("INSERT INTO records(kind,id,json) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET json=excluded.json"),
    get: raw.prepare("SELECT json FROM records WHERE kind=? AND id=?"),
    list: raw.prepare("SELECT json FROM records WHERE kind=? ORDER BY seq"),
    setMeta: raw.prepare("INSERT INTO meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET json=excluded.json"),
    getMeta: raw.prepare("SELECT json FROM meta WHERE key=?"),
  };
  const row = (r: any): CompanyEvent => ({ id: r.id, at: r.at, projectId: r.project_id, taskId: r.task_id, employeeId: r.employee_id, kind: r.kind, text: r.text, data: JSON.parse(r.data) });
  const eventListeners = new Set<(e: CompanyEvent) => void>(), changeListeners = new Set<() => void>();
  const changed = () => changeListeners.forEach((f) => f());
  return {
    raw,
    append(e: NewEvent): CompanyEvent {
      const at = new Date().toISOString(), text = e.text.slice(0, 4000);
      const { lastInsertRowid } = q.add.run(at, e.projectId, e.taskId, e.employeeId, e.kind, text, JSON.stringify(e.data ?? null));
      const event = { ...e, text, id: Number(lastInsertRowid), at };
      eventListeners.forEach((f) => f(event));
      return event;
    },
    eventsAfter: (id: number, limit = 500) => q.after.all(id, limit).map(row),
    eventsForTask: (taskId: string, limit = 300) => q.forTask.all(taskId, limit).map(row),
    lastEventId: () => Number((q.last.get() as any).id ?? 0),
    put<K extends keyof Tables>(kind: K, value: Tables[K]): Tables[K] { q.put.run(kind, value.id, JSON.stringify(value)); changed(); return value; },
    get<K extends keyof Tables>(kind: K, id: string): Tables[K] | null { const r = q.get.get(kind, id) as any; return r ? JSON.parse(r.json) : null; },
    list<K extends keyof Tables>(kind: K): Tables[K][] { return q.list.all(kind).map((r: any) => JSON.parse(r.json)); },
    setMeta(key: string, value: unknown) { const json = JSON.stringify(value ?? null); if ((q.getMeta.get(key) as any)?.json === json) return; q.setMeta.run(key, json); changed(); },
    getMeta<T>(key: string): T | null { const r = q.getMeta.get(key) as any; return r ? JSON.parse(r.json) : null; },
    tx<T>(fn: () => T): T { raw.exec("BEGIN IMMEDIATE"); try { const r = fn(); raw.exec("COMMIT"); return r; } catch (e) { raw.exec("ROLLBACK"); throw e; } },
    onEvent(f: (e: CompanyEvent) => void) { eventListeners.add(f); return () => { eventListeners.delete(f); }; },
    onChange(f: () => void) { changeListeners.add(f); return () => { changeListeners.delete(f); }; },
    close: () => raw.close(),
  };
}
