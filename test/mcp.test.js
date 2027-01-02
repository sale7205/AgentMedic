import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(process.env.MEDIC_PLUGIN ?? "plugins/agent-medic");
const config = JSON.parse(fs.readFileSync(path.join(root, ".mcp.json")))
  .mcpServers["agent-medic"];
test(
  "packaged stdio server with official client",
  { timeout: 15000 },
  async (t) => {
    const client = new Client({ name: "integration", version: "1.0.0" });
    t.after(() => client.close());
    await client.connect(
      new StdioClientTransport({
        ...config,
        cwd: path.resolve(root, config.cwd),
      }),
    );
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((x) => x.name).sort(), [
      "audit_runs",
      "diagnose_report",
      "run_lab",
      "verify_repair",
    ]);
    const call = (name, args) => client.callTool({ name, arguments: args });
    const lab = (await call("run_lab", { policy: "blind" })).structuredContent;
    assert.equal(lab.baseline.failed, 4);
    const rows = (report) => report.results.map(({ findings, ...row }) => row);
    const before = rows(lab.baseline),
      after = rows(lab.reference);
    assert.equal(
      (await call("audit_runs", { runs: before })).structuredContent.failed,
      4,
    );
    assert.ok(
      (await call("verify_repair", { before, after })).structuredContent
        .verified,
    );
    assert.ok(
      (await call("verify_repair", { before, after: after.slice(1) })).isError,
    );
    const duplicate = await call("diagnose_report", {
      report: {
        schemaVersion: 1,
        pack: { id: "demo" },
        assertions: [
          { id: "step.a", passed: true },
          { id: "step.a", passed: false },
        ],
      },
    });
    assert.ok(duplicate.isError);
    assert.match(duplicate.content[0].text, /Duplicate assertion ID: step\.a/);
    assert.ok((await call("audit_runs", { runs: [] })).isError);
    for (const report of JSON.parse(
      fs.readFileSync("benchmarks/reports.json"),
    )) {
      const res = await call("diagnose_report", { report });
      assert.equal(
        res.structuredContent.failures.length,
        report.assertions.filter((a) => !a.passed).length,
      );
    }
  },
);
