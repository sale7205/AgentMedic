import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
const cli = (...args) =>
  spawnSync(process.execPath, ["plugins/agent-medic/cli.cjs", ...args], {
    encoding: "utf8",
  });
test("offline CLI gates on findings and validates input", () => {
  assert.equal(cli("audit", "examples/before.json").status, 1);
  assert.equal(cli("audit", "examples/after.json").status, 0);
  assert.equal(cli("audit", "package.json").status, 2);
  assert.equal(cli("lab", "bad").status, 2);
  const fixed = cli("verify", "examples/before.json", "examples/after.json");
  assert.equal(fixed.status, 0);
  assert.ok(JSON.parse(fixed.stdout).verified);
});
