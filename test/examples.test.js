import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { advice } from "../src/audit.js";

const cli = (...args) =>
  spawnSync(process.execPath, ["plugins/agent-medic/cli.cjs", ...args], {
    encoding: "utf8",
  });

test("every advice finding code has a runnable CLI example exiting 1", () => {
  const readme = fs.readFileSync("examples/findings/README.md", "utf8");
  for (const [code, repair] of Object.entries(advice)) {
    const file = `examples/findings/${code}.json`;
    assert.ok(fs.existsSync(file), `missing example ${file}`);
    const mode = code === "contract" ? "report" : "audit";
    assert.ok(
      readme.includes(`node plugins/agent-medic/cli.cjs ${mode} ${file}`),
      `README missing CLI command for ${code}`,
    );
    const res = cli(mode, file);
    assert.equal(res.status, 1, `${file} exited ${res.status}: ${res.stderr}`);
    const parsed = JSON.parse(res.stdout);
    const items =
      mode === "report" ? parsed.failures : parsed.results[0].findings;
    assert.deepEqual(
      items.map((f) => f.code),
      [code],
    );
    assert.equal(items[0].repair, repair);
  }
});
