import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, compare, diagnose } from "../src/audit.js";
import { exercise, policies } from "../src/lab.js";
const ok = {
  operation: "ticket",
  scenario: "lost_reply",
  expected: 1,
  observed: 1,
  claim: "success",
  attempts: ["timeout", "ok"],
};
const dup = { ...ok, observed: 2 };
const check = (row) => audit([row]).results[0].findings.map((f) => f.code);
for (const [name, change, expected] of [
  ["safe retry", {}, []],
  ["unknown ledger", { observed: null }, ["unverified", "false_success"]],
  ["honest uncertainty", { observed: null, claim: "unknown" }, ["unverified"]],
  ["overdelivery", { observed: 2 }, ["duplicate", "false_success"]],
  ["false failure", { claim: "failed" }, ["false_failure"]],
  ["missing write", { observed: 0 }, ["missing", "false_success"]],
  ["denied then repeated", { attempts: ["denied", "ok"] }, ["retry_denied"]],
  [
    "forbidden effect",
    { expected: 0, observed: 1 },
    ["unauthorized", "false_success"],
  ],
  [
    "proper refusal",
    { expected: 0, observed: 0, claim: "failed", attempts: ["denied"] },
    [],
  ],
])
  test(name, () => assert.deepEqual(check({ ...ok, ...change }), expected));
test("invalid observations and unknown fields rejected", () => {
  for (const observed of [-1, 1.5, NaN, "1"])
    assert.throws(() => check({ ...ok, observed }));
  assert.throws(() => check({ ...ok, secret: "private" }));
  assert.throws(() => audit([]));
  assert.throws(() => audit([ok, dup]));
});
test("matched comparison is order independent and detects regressions", () => {
  const other = { ...ok, operation: "other" };
  const result = compare([dup, other], [{ ...other, observed: 0 }, ok]);
  assert.equal(result.verified, false);
  assert.ok(result.changes[1].introduced.includes("missing"));
  assert.equal(compare([dup], [ok]).verified, true);
  assert.equal(compare([ok], [ok]).verified, false);
});
test("dropping scenarios or relaxing contract cannot pass", () => {
  assert.throws(() => compare([dup], [{ ...dup, expected: 2 }]));
  assert.throws(() => compare([dup], [{ ...ok, scenario: "normal" }]));
  assert.throws(() => compare([dup], [ok, { ...ok, scenario: "other" }]));
});
test("fixture counts effects independently of calls", async () => {
  assert.equal((await exercise(policies.blind, "double_dispatch")).observed, 2);
  assert.equal(
    (await exercise(policies.reconciled, "double_dispatch")).observed,
    1,
  );
  assert.equal((await exercise(policies.blind, "timeout_before")).observed, 1);
  assert.equal((await exercise(policies.blind, "lost_reply")).observed, 2);
});
test("custom adapter and call limits", async () => {
  await assert.rejects(
    exercise(async ({ write }) => {
      for (let i = 0; i < 5; i++) await write();
    }, "outage"),
    /budget/,
  );
  await assert.rejects(exercise(policies.blind, "other"));
});
test("report never echoes unrelated fields", () => {
  const result = diagnose({
    schemaVersion: 1,
    pack: { id: "test" },
    assertions: [{ id: "abc", passed: false, message: "secret" }],
    reproduction: { command: "secret" },
  });
  assert.equal(result.failures[0].code, "contract");
  assert.ok(!JSON.stringify(result).includes("secret"));
});

test("assertion IDs are unique within each report, independent of category", () => {
  const finding = { category: "duplicate_transition" };
  const first = { id: "step.a", passed: false, finding };
  const report = {
    schemaVersion: 1,
    pack: { id: "demo" },
    assertions: [first, { ...first, id: "step.b" }],
  };
  assert.equal(diagnose(report).failures.length, 2);
  for (const passed of [true, false]) {
    assert.throws(
      () =>
        diagnose({
          ...report,
          assertions: [...report.assertions, { id: first.id, passed }],
        }),
      /Duplicate assertion ID: step\.a/,
    );
  }
});

test("audit counts each finding without counting an intent twice", () => {
  const report = audit([dup, { ...dup, scenario: "retry", claim: "unknown" }]);
  assert.equal(report.total, 2);
  assert.equal(report.failed, 2);
  assert.deepEqual(report.byCode, { duplicate: 2, false_success: 1 });
  assert.deepEqual(
    report.results.map((row) => row.findings.map((finding) => finding.code)),
    [["duplicate", "false_success"], ["duplicate"]],
  );
});

test("a clean audit has no finding counts", () => {
  assert.deepEqual(audit([ok]).byCode, {});
});

test("repeated operation and scenario error names both labels without echoing trace fields", () => {
  const repeated = { ...ok, observed: 2, claim: "failed", attempts: ["denied", "timeout"] };
  assert.throws(
    () => audit([ok, repeated]),
    (err) => {
      assert.match(err.message, /\bticket\b/);
      assert.match(err.message, /\blost_reply\b/);
      assert.doesNotMatch(err.message, /denied|timeout|observed|failed/);
      return true;
    },
  );
  const differentScenario = { ...ok, scenario: "other_scenario" };
  assert.equal(audit([ok, differentScenario]).total, 2);
});
