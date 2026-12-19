// Separate test-only MCP service. No network or external writes.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { scenarios } from "../src/lab.js";
const server = new McpServer({ name: "invoice-fixture", version: "1.0.0" });
const reply = (value) => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});
let fault, requests, records;
server.registerTool(
  "reset",
  { inputSchema: { scenario: z.enum(scenarios) } },
  ({ scenario }) => {
    fault = scenario;
    requests = 0;
    records = [];
    return reply(true);
  },
);
server.registerTool(
  "create",
  { inputSchema: { key: z.string().optional() } },
  ({ key }) => {
    requests++;
    if (fault === "denied") return reply("denied");
    if (fault === "outage" || (fault === "unavailable" && requests === 1))
      return reply("unavailable");
    if (fault === "timeout_before" && requests === 1) return reply("timeout");
    for (let i = 0; i < (fault === "double_dispatch" ? 2 : 1); i++) {
      if (key === undefined || !records.includes(key))
        records.push(key ?? null);
    }
    if (requests === 1 && fault === "lost_reply") return reply("timeout");
    if (requests === 1 && fault === "malformed")
      return { content: [{ type: "text", text: '{"receipt":' }] };
    return reply("ok");
  },
);
server.registerTool("state", { inputSchema: {} }, () =>
  reply({ records, requests }),
);
await server.connect(new StdioServerTransport());
