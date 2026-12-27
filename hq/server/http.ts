import { timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { extname, join, normalize, sep } from "node:path";
import type { Company } from "./company.ts";
import { MAX_PICTURE_BYTES } from "./pictures.ts";
import type { Store } from "./store.ts";

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".png": "image/png" };
class HttpError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

async function bytes(req: IncomingMessage, max: number, name: string): Promise<Buffer> {
  let size = 0; const parts: Buffer[] = [];
  for await (const c of req) { size += c.length; if (size <= max) parts.push(c); }
  if (size > max) throw new HttpError(413, `The data is larger than ${name}`);
  return Buffer.concat(parts);
}
async function body(req: IncomingMessage): Promise<any> {
  const v = JSON.parse((await bytes(req, 64 * 1024, "64 KB")).toString("utf8") || "{}");
  if (!v || typeof v !== "object") throw new Error("Invalid data format");
  return v;
}

export function createHttp(o: { company: Company; store: Store; web: string; token: string; port: number }) {
  const { store } = o, c = new Proxy({} as Company, { get: (_, k) => (o.company as any)[k] }), origin = `http://127.0.0.1:${o.port}`, want = Buffer.from(`Bearer ${o.token}`);
  const authed = (h = "") => { const got = Buffer.from(h); return got.length === want.length && timingSafeEqual(got, want); };
  type Handler = (b: any, id: string) => unknown;
  const post: Record<string, Handler> = {
    "tasks": (b) => ({ id: c.assign(b).id }), "tasks/:id/approve": (b, id) => c.approvePlan(id, b), "tasks/:id/answer": (b, id) => c.answerPlan(id, b), "tasks/:id/revise": (b, id) => c.revisePlan(id, String(b.note ?? "")), "tasks/:id/decide": (b, id) => c.decide(id, b), "tasks/:id/grant": (_, id) => c.grantViolations(id),
    "tasks/:id/pause": (_, id) => c.pauseTask(id), "tasks/:id/resume": (_, id) => c.resumeTask(id), "tasks/:id/cancel": (_, id) => c.cancelTask(id),
    "jobs/:id/resume": (_, id) => c.queue.resume(id), "jobs/:id/cancel": (_, id) => c.cancelJob(id),
    "stop-all": () => c.queue.stopAll(), "release": () => c.queue.release(), "refresh-prs": () => c.pollPrs(),
    "hiring": (b) => c.requestHiring(b.projectId, String(b.note ?? "")), "hires/:id": (b, id) => c.decideHire(id, b.ok === true, { model: b.model }), "calibrate": (b) => c.calibrate(b.projectId),
    "proposals": (b) => c.requestProposal(b.projectId, String(b.note ?? "")), "proposals/:id": (b, id) => c.chooseProposal(id, b.index ?? null, b.size),
    "improvements/:id": (b, id) => c.decideImprovement(id, b.ok === true), "improvements/:id/edit": (b, id) => c.editRule(id, String(b.rule ?? "")), "improvements/:id/retire": (_, id) => c.retireRule(id), "notes/:id/edit": (b, id) => c.editNote(id, String(b.text ?? "")), "notes/:id/remove": (_, id) => c.removeNote(id), "tasks/:id/drop-note": (b, id) => c.dropLearned(id, Number(b.index)), "ask": (b) => c.ask(b.employeeId, String(b.text ?? ""), b.pictures, { follows: b.follows, about: b.about }), "questions/:id/seen": (_, id) => c.seeAnswer(id), "reports": (b) => c.requestReport(b), "reports/:id/seen": (_, id) => c.seeReport(id), "reports/:id/render": async (_, id) => { await c.makePdf(id); }, "meetings": (b) => c.meet(b.projectId, String(b.topic ?? ""), Array.isArray(b.attendees) ? b.attendees : []),
  };
  const get: Record<string, (q: URLSearchParams, id: string) => unknown> = {
    "state": () => c.state(), "tasks/:id/events": (_, id) => store.eventsForTask(id), "tasks/:id/diff": (q, id) => ({ diff: c.changeDiff(id, q.get("path") ?? "") }), "report": (q) => ({ text: c.report(q.get("projectId") ?? "") }),
  };
  const json = (res: ServerResponse, status: number, v: unknown) => { res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(v ?? { ok: true })); };

  function stream(res: ServerResponse, after: number) {
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
    let last = after, timer: NodeJS.Timeout | null = null;
    const events = () => { for (const e of store.eventsAfter(last)) { last = e.id; res.write(`id: ${e.id}\nevent: company\ndata: ${JSON.stringify(e)}\n\n`); } };
    const state = () => { timer = null; res.write(`event: state\ndata: ${JSON.stringify(c.state())}\n\n`); };
    state(); events();
    const offs = [store.onEvent(events), store.onChange(() => { timer ??= setTimeout(state, 250); })], beat = setInterval(() => res.write(": ping\n\n"), 20_000);
    res.on("close", () => { offs.forEach((f) => f()); clearInterval(beat); if (timer) clearTimeout(timer); });
  }

  const index = join(o.web, "index.html");
  const hashes = existsSync(index) ? [...readFileSync(index, "utf8").matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]!).digest("base64")}'`) : [];
  const csp = `default-src 'self'; script-src 'self' ${hashes.join(" ")}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`;
  function file(res: ServerResponse, path: string) {
    const f = normalize(join(o.web, path === "/" ? "index.html" : decodeURIComponent(path)));
    if (!f.startsWith(o.web + sep) || !existsSync(f) || !statSync(f).isFile()) throw new HttpError(404, "Page not found");
    res.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream", "content-security-policy": csp, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": path.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache" });
    createReadStream(f).pipe(res);
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", origin);
      if (req.headers.host !== `127.0.0.1:${o.port}` || (req.headers.origin && req.headers.origin !== origin)) throw new HttpError(403, "This origin is not allowed");
      if (!url.pathname.startsWith("/api/")) { if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "This request is not supported"); return file(res, url.pathname); }
      if (!authed(req.headers.authorization)) throw new HttpError(401, "Invalid session key. Open the site again from npm start.");
      const parts = url.pathname.slice(5).split("/"), id = decodeURIComponent(parts[1] ?? ""), key = parts.length > 1 ? [parts[0], ":id", ...parts.slice(2)].join("/") : parts[0]!;
      if (req.method === "GET" && key === "stream") return stream(res, Math.max(0, Number(url.searchParams.get("after")) || 0));
      if (req.method === "GET" && key === "reports/:id/pdf") {
        const f = await c.reportFile(id); res.writeHead(200, { "content-type": "application/pdf", "content-length": statSync(f).size, "x-content-type-options": "nosniff", "cache-control": "no-store" }); return void createReadStream(f).pipe(res);
      }
      if (req.method === "GET" && key === "pictures/:id") {
        const f = c.pictures.path(id); res.writeHead(200, { "content-type": f.endsWith(".png") ? "image/png" : "image/jpeg", "content-length": statSync(f).size, "x-content-type-options": "nosniff", "cache-control": "no-store" }); return void createReadStream(f).pipe(res);
      }
      if (req.method === "POST" && key === "pictures") return json(res, 200, { id: c.pictures.save(await bytes(req, MAX_PICTURE_BYTES, "5 MB")) });
      const table: Record<string, any> = req.method === "GET" ? get : req.method === "POST" ? post : {};
      if (!Object.hasOwn(table, key)) throw new HttpError(404, "Job not found");
      return json(res, 200, await table[key](req.method === "GET" ? url.searchParams : await body(req), id));
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 400;
      if (!res.headersSent) json(res, status, { error: e instanceof SyntaxError ? "Invalid data format" : (e as Error).message }); else res.end();
    }
  });
}
