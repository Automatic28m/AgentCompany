import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createAgent } from "./agent.ts";
import { createCompany } from "./company.ts";
import { createHttp } from "./http.ts";
import { loadProject } from "./project.ts";
import { killGroup } from "./runner.ts";
import { createPreflight } from "./selftest.ts";
import { openStore } from "./store.ts";

const hq = new URL("..", import.meta.url).pathname.replace(/\/$/, ""), root = join(hq, ".."), port = Number(process.env.HQ_PORT) || 4310;
const web = join(hq, "out"), data = join(hq, "data"), workspaces = join(root, "workspaces");
if (!existsSync(join(web, "index.html"))) { console.error("The website isn't built yet. Run npm run build first."); process.exit(1); }

const listed = join(root, "projects"), projects = (existsSync(listed) ? readdirSync(listed) : []).map((d) => join(root, "projects", d, "project.yaml")).filter(existsSync).map(loadProject);
if (!projects.length) { console.error("No project is registered yet. Run: npm run add-project -- /path/to/your/repository"); process.exit(1); }
const token = randomBytes(24).toString("base64url");
let company: ReturnType<typeof createCompany> | undefined;
const store = openStore(join(data, "company.db"));
const server = createHttp({ get company() { return company!; }, store, web, token, port });

server.on("error", (e: NodeJS.ErrnoException) => { console.error(e.code === "EADDRINUSE" ? `Port ${port} is in use. The company may already be open.` : e.message); process.exit(1); });
server.listen(port, "127.0.0.1", () => { // จองพอร์ตได้ก่อนจึงแตะงานค้าง เพื่อไม่ให้เปิดซ้อนกันสองโปรแกรม
  const live = store.getMeta<{ pid: number; sessionId: string }>("live");
  if (live?.pid) try { if (execFileSync("ps", ["-o", "command=", "-p", String(live.pid)], { encoding: "utf8" }).includes(live.sessionId)) killGroup(live.pid, "SIGKILL"); } catch { /* จบไปแล้ว */ }
  store.setMeta("live", null);
  company = createCompany({ store, projects, workspaces, data, drafts: join(root, "drafts"), preflight: createPreflight(store, { workspaces, protect: projects.map((p) => p.root) }), agent: createAgent(store, data) });
  company.recover();
  if (store.getMeta("halted") === CLOSED) store.setMeta("halted", null);
  void company.queue.tick();
  setInterval(() => void company!.queue.tick(), 30_000).unref();
  setInterval(() => void company!.pollPrs(), 5 * 60_000).unref();
  const url = `http://127.0.0.1:${port}/#token=${token}`;
  console.log(`Headquarters is open at ${url}\nPress Ctrl+C to close`);
  if (!process.env.HQ_NO_OPEN) spawn("open", [url], { stdio: "ignore", detached: true }).unref();
});
const CLOSED = "The program is closing";
let closing = false;
async function close() {
  if (closing) return; closing = true; console.log("Stopping agents and saving work");
  const before = store.getMeta("halted"); await company?.queue.stopAll();
  for (let i = 0; i < 40 && company?.queue.current(); i++) await new Promise((r) => setTimeout(r, 50));
  store.setMeta("halted", before ?? CLOSED);
  server.closeAllConnections(); server.close(); store.close(); process.exit(0);
}
process.on("SIGINT", close); process.on("SIGTERM", close); process.on("SIGHUP", close);
