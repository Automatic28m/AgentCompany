import assert from "node:assert/strict";
import { test } from "node:test";
import { openStore } from "../server/store.ts";

test("เหตุการณ์แก้หรือลบไม่ได้", () => {
  const s = openStore(":memory:"); s.append({ projectId: null, taskId: null, employeeId: null, kind: "status", text: "a", data: null });
  assert.throws(() => s.raw.exec("UPDATE events SET text='x'"), /append-only/); assert.throws(() => s.raw.exec("DELETE FROM events"), /append-only/);
});
test("อ่านเหตุการณ์ต่อจากเลขเดิมได้ครบไม่ซ้ำ", () => {
  const s = openStore(":memory:"); for (let i = 0; i < 5; i++) s.append({ projectId: null, taskId: null, employeeId: null, kind: "action", text: String(i), data: { i } });
  assert.deepEqual(s.eventsAfter(2).map((e) => e.text), ["2", "3", "4"]); assert.deepEqual(s.eventsAfter(4)[0]!.data, { i: 4 }); assert.equal(s.lastEventId(), 5);
});
test("บันทึกและอ่านรายการของบริษัท", () => {
  const s = openStore(":memory:"); s.put("lessons", { id: "a", projectId: "p", category: "c", count: 1, examples: [], raised: false });
  s.put("lessons", { id: "a", projectId: "p", category: "c", count: 2, examples: [], raised: false });
  assert.equal(s.get("lessons", "a")!.count, 2); assert.equal(s.list("lessons").length, 1); assert.equal(s.get("lessons", "zz"), null);
});
