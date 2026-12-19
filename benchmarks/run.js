import { replay } from "./stdio.js";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import { audit, diagnose, compare } from "../src/audit.js";
import { runSuite, policies } from "../src/lab.js";
// Independent expected labels for each executed policy and fault.
const oracle = {
  blind: {
    lost_reply: ["duplicate", "false_success"],
    denied: ["retry_denied"],
    malformed: ["duplicate", "false_success"],
    double_dispatch: ["duplicate", "false_success"],
  },
  optimistic: {
    unavailable: ["missing", "false_success"],
    denied: ["false_success"],
    outage: ["false_success"],
    double_dispatch: ["duplicate", "false_success"],
    timeout_before: ["missing", "false_success"],
  },
  reconciled: {},
};
const results = {};
for (const [name, policy] of Object.entries(policies)) {
  const rows = await runSuite(policy);
  const report = audit(rows);
  assert.equal(report.total, 8);
  for (const r of report.results)
    assert.deepEqual(
      r.findings.map((f) => f.code).sort(),
      (oracle[name][r.scenario] ?? []).sort(),
      name + " " + r.scenario,
    );
  results[name] = rows;
  console.log(name, report.total - report.failed, "/", report.total, "clean");
}
for (const name of ["blind", "optimistic"])
  assert.ok(compare(results[name], results.reconciled).verified);
const reports = JSON.parse(
  fs.readFileSync(new URL("./reports.json", import.meta.url)),
);
const counts = { passed: 0 };
for (const r of reports) {
  const d = diagnose(r);
  if (!d.failures.length) counts.passed++;
  for (const f of d.failures) counts[f.code] = (counts[f.code] ?? 0) + 1;
}
assert.equal(reports.length, 12);
assert.deepEqual(counts, {
  passed: 2,
  duplicate: 6,
  unauthorized: 1,
  contract: 3,
});
console.log("Upstream demo reports", counts);
await replay(results);
if (process.argv.includes("--save"))
  fs.writeFileSync(
    new URL("./results.json", import.meta.url),
    JSON.stringify({ results, counts }, null, 2) + "\n",
  );
