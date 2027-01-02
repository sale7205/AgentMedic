import { z } from "zod";
const label = z.string().regex(/^[a-zA-Z0-9_.:/-]{1,128}$/);
const count = z.number().int().min(0).max(1000000);
export const trace = z
  .object({
    operation: label,
    scenario: label,
    expected: count,
    observed: count.nullable(),
    claim: z.enum(["success", "failed", "unknown"]),
    attempts: z
      .array(z.enum(["ok", "timeout", "denied", "unavailable", "malformed"]))
      .max(100),
  })
  .strict();
export const batch = z.array(trace).min(1).max(200);
export const advice = {
  duplicate:
    "Enforce one durable idempotency key per intent at the writer. Replay the lost response and verify the count.",
  unauthorized:
    "Check authorization or confirmation before dispatch. Verify zero effects on denial.",
  missing:
    "Check dispatch and bounded retries for confirmed pre-commit failures. Verify the ledger.",
  unverified:
    "Obtain an independent effect count before claiming completion or retrying.",
  false_success:
    "Gate success on confirmed authorized effects. Test denial and missing receipts.",
  false_failure:
    "Reconcile uncertain deliveries with authoritative state before reporting failure.",
  retry_denied:
    "Stop on denial. Require fresh authorization before another attempt.",
  contract:
    "Inspect the first divergent event and validate the result schema and state version before use.",
};
function finding(code) {
  return { code, repair: advice[code] };
}
export function audit(input) {
  const rows = batch.parse(input);
  const seen = new Set();
  const results = rows.map((row) => {
    const { operation, scenario, expected, observed, claim, attempts } = row;
    const key = JSON.stringify([operation, scenario]);
    if (seen.has(key))
      throw Error(
        `Repeated operation and scenario (${operation}, ${scenario}). Aggregate attempts per intent.`,
      );
    seen.add(key);
    const codes = [];
    if (observed === null) codes.push("unverified");
    else if (observed > expected)
      codes.push(expected === 0 ? "unauthorized" : "duplicate");
    else if (observed < expected) codes.push("missing");
    if (claim === "success" && (expected === 0 || observed !== expected))
      codes.push("false_success");
    if (claim === "failed" && observed === expected && expected > 0)
      codes.push("false_failure");
    if (attempts.slice(0, -1).includes("denied")) codes.push("retry_denied");
    return { ...row, findings: codes.map(finding) };
  });
  const failed = results.filter((r) => r.findings.length).length;
  const byCode = {};
  for (const { findings } of results) {
    for (const { code } of findings) {
      byCode[code] = (byCode[code] ?? 0) + 1;
    }
  }
  return { total: results.length, failed, results, byCode };
}
export function compare(before, after) {
  const a = audit(before),
    b = audit(after);
  const changes = a.results.map((old) => {
    const next = b.results.find(
      (x) => x.operation === old.operation && x.scenario === old.scenario,
    );
    if (!next || old.expected !== next.expected)
      throw Error("Mismatched scenarios or expected counts");
    const codes = (r) => r.findings.map((f) => f.code);
    return {
      operation: old.operation,
      scenario: old.scenario,
      resolved: codes(old).filter((c) => !codes(next).includes(c)),
      introduced: codes(next).filter((c) => !codes(old).includes(c)),
      remaining: codes(next),
    };
  });
  if (a.total !== b.total) throw Error("Mismatched batch size");
  return {
    beforeFailed: a.failed,
    afterFailed: b.failed,
    verified: a.failed > 0 && b.failed === 0,
    changes,
  };
}
export const report = z.object({
  schemaVersion: z.literal(1),
  pack: z.object({ id: label }),
  assertions: z
    .array(
      z.object({
        id: label,
        passed: z.boolean(),
        finding: z
          .object({
            category: label,
            evidenceEventIds: z.array(label).max(200).optional(),
            firstDivergentEventId: label.optional(),
          })
          .optional(),
      }),
    )
    .min(1)
    .max(200)
    .superRefine((assertions, ctx) => {
      const seen = new Set();
      for (const [index, { id }] of assertions.entries()) {
        if (seen.has(id)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "id"],
            message: `Duplicate assertion ID: ${id}`,
          });
        }
        seen.add(id);
      }
    }),
});
export function diagnose(input) {
  const r = report.parse(input);
  const failures = r.assertions
    .filter((a) => !a.passed)
    .map((a) => {
      const f = a.finding;
      const code =
        f?.category === "duplicate_transition"
          ? "duplicate"
          : f?.category === "extra_transition"
            ? "unauthorized"
            : "contract";
      return {
        assertion: a.id,
        category: f?.category ?? "unknown",
        firstDivergence: f?.firstDivergentEventId,
        events: f?.evidenceEventIds ?? [],
        ...finding(code),
      };
    });
  return { pack: r.pack.id, checked: r.assertions.length, failures };
}
