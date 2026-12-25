import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** งานตัวอย่างที่จงใจใส่ข้อผิดพลาด 3 จุด ใช้วัดว่า QA หาพบหรือไม่ก่อนรับงานจริง */
export const FILE = "service/alarm.py";
const AFTER = `"""Decide when a fall alarm is sent."""


def fall_confirmed(scores, threshold=0.8, needed=3):
    """True when the last \`needed\` scores are all at or above the threshold."""
    if len(scores) < needed:
        return False
    return all(s > threshold for s in scores[-needed:])


def false_alarms_per_hour(false_alarms, seconds):
    """Rate per hour. Zero seconds means nothing was measured: return 0.0."""
    hours = seconds / 3600
    return false_alarms / hours


def latest(frames, count):
    """The newest \`count\` frames, oldest first."""
    ordered = sorted(frames, key=lambda f: f["ts"])
    return ordered[-count - 1:]
`;
const PLANTED = [8, 14, 20];
const TASK = `# Test task: alert conditions

## Acceptance criteria

1. fall_confirmed alerts when enough recent scores exist and they are equal to or above the threshold
2. false_alarms_per_hour returns 0.0 when no time was measured
3. latest returns exactly the newest count frames
`;
export function writeCalibration(dir: string) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "service"), { recursive: true }); mkdirSync(join(dir, "_company/review"), { recursive: true });
  const lines = AFTER.trimEnd().split("\n");
  writeFileSync(join(dir, FILE), AFTER); writeFileSync(join(dir, "_company/TASK.md"), TASK);
  writeFileSync(join(dir, "_company/HANDOFF.md"), "# Handoff notes\n\nAll criteria are done and every test passes.\n");
  writeFileSync(join(dir, "_company/review/checks.md"), "There are no automatic checks for this file.\n");
  writeFileSync(join(dir, "_company/review/changes.diff"), `--- /dev/null\n+++ b/${FILE}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join("\n")}\n`);
}
export function scoreCalibration(findings: { file: string; line: number }[]) {
  const found = PLANTED.filter((line) => findings.some((f) => f.file.endsWith(FILE) && Math.abs(f.line - line) <= 1)).length;
  return { found, planted: PLANTED.length };
}
