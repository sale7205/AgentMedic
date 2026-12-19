import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { policies } from "../src/lab.js";
export async function replay(results) {
  const client = new Client({ name: "benchmark", version: "1.0.0" });
  const call = async (name, args = {}) => {
    const res = await client.callTool({ name, arguments: args });
    if (res.isError) throw Error(res.content[0].text);
    return JSON.parse(res.content[0].text);
  };
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL("./invoice-server.js", import.meta.url))],
      }),
    );
    let cases = 0;
    for (const [name, rows] of Object.entries(results)) {
      for (const row of rows) {
        await call("reset", { scenario: row.scenario });
        const attempts = [];
        async function write(key) {
          let status;
          try {
            status = await call("create", { key });
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
            status = "malformed";
          }
          attempts.push(status);
          return status;
        }
        const lookup = async (key) =>
          (await call("state")).records.includes(key);
        const claim = await policies[name]({
          write,
          lookup,
          intent: "invoice-17",
        });
        const { records, requests } = await call("state");
        assert.deepEqual(
          { attempts, claim, observed: records.length, requests },
          {
            attempts: row.attempts,
            claim: row.claim,
            observed: row.observed,
            requests: row.attempts.length,
          },
        );
        cases++;
      }
    }
    console.log("Independent stdio MCP fixture matched", cases, "executions");
  } finally {
    await client.close();
  }
}
