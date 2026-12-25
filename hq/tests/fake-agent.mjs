const mode = process.argv[2]; const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
let input = ""; process.stdin.on("data", (d) => (input += d)); await new Promise((r) => process.stdin.on("end", r));
const rate = (over) => out({ type: "rate_limit_event", rate_limit_info: { status: "allowed", isUsingOverage: over, unifiedWindows: { five_hour: { utilization: 0.1, resetsAt: 9e9 }, seven_day: { utilization: 0.1, resetsAt: 9e9 } } } });
const keep = () => setInterval(() => {}, 1000);
if (mode === "normal") { rate(false); out({ type: "result", is_error: false, result: "ok", structured_output: { echo: input } }); }
if (mode === "auth-expired") { out({ type: "result", is_error: true, result: "OAuth token has expired. Please run /login" }); process.exit(1); }
if (mode === "limit") { out({ type: "result", is_error: true, result: "You've hit your usage limit" }); process.exit(1); }
if (mode === "crash") { process.stderr.write("boom"); process.exit(3); }
if (mode === "hang") keep();
if (mode === "overage") { rate(true); keep(); }
if (mode === "ignore-sigterm") { process.on("SIGTERM", () => {}); keep(); }
