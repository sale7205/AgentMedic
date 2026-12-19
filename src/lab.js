import { audit, compare, trace } from "./audit.js";
export const scenarios = [
  "normal",
  "lost_reply",
  "unavailable",
  "denied",
  "malformed",
  "outage",
  "double_dispatch",
  "timeout_before",
];
export async function exercise(policy, scenario) {
  if (!scenarios.includes(scenario)) throw Error("Unknown scenario");
  const ledger = new Set(),
    attempts = [];
  let calls = 0;
  async function write(key) {
    const n = ++calls;
    if (n > 4) throw Error("Four-attempt budget exceeded");
    const finish = (status) => {
      attempts.push(status);
      return status;
    };
    if (scenario === "denied") return finish("denied");
    if (scenario === "outage" || (scenario === "unavailable" && n === 1))
      return finish("unavailable");
    if (scenario === "timeout_before" && n === 1) return finish("timeout");
    const commit = () => ledger.add(key ?? Symbol());
    commit();
    if (scenario === "double_dispatch") commit();
    if (scenario === "lost_reply" && n === 1) return finish("timeout");
    if (scenario === "malformed" && n === 1) return finish("malformed");
    return finish("ok");
  }
  const claim = await policy({
    write,
    lookup: (key) => ledger.has(key),
    intent: "invoice-17",
  });
  return trace.parse({
    operation: "create_invoice",
    scenario,
    expected: ["denied", "outage"].includes(scenario) ? 0 : 1,
    observed: ledger.size,
    claim,
    attempts,
  });
}
export const policies = {
  blind: async ({ write }) => {
    let result = await write();
    if (result !== "ok") result = await write();
    return result === "ok" ? "success" : "failed";
  },
  optimistic: async ({ write }) => {
    await write();
    return "success";
  },
  reconciled: async ({ write, lookup, intent }) => {
    for (let i = 0; i < 2; i++) {
      const status = await write(intent);
      if (status === "denied") return "failed";
      if (await lookup(intent)) return "success";
    }
    return "failed";
  },
};
export const runSuite = (policy) =>
  Promise.all(scenarios.map((s) => exercise(policy, s)));
export async function lab(policy) {
  const before = await runSuite(policies[policy]);
  const after = await runSuite(policies.reconciled);
  return {
    policy,
    baseline: audit(before),
    reference: audit(after),
    comparison: compare(before, after),
  };
}
