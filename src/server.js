import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { audit, batch, compare, report, diagnose } from "./audit.js";
import { lab } from "./lab.js";
const server = new McpServer({ name: "agent-medic", version: "0.1.0" });
function tool(name, description, inputSchema, fn) {
  server.registerTool(
    name,
    {
      description,
      inputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const result = await fn(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result,
      };
    },
  );
}
tool(
  "audit_runs",
  "Check per-intent observed writes, retry sequences and completion claims.",
  { runs: batch },
  ({ runs }) => audit(runs),
);
tool(
  "verify_repair",
  "Compare matched runs with unchanged expectations. Requires a failing baseline and clean retest.",
  { before: batch, after: batch },
  ({ before, after }) => compare(before, after),
);
tool(
  "diagnose_report",
  "Summarize failed assertions from an Agent Crash Test v1 report. Send only sanitized pack and assertion fields.",
  { report },
  (args) => diagnose(args.report),
);
tool(
  "run_lab",
  "Exercise a built-in policy on eight local synthetic faults and controls. Does not test your own agent.",
  { policy: z.enum(["blind", "optimistic", "reconciled"]) },
  (args) => lab(args.policy),
);
server.connect(new StdioServerTransport()).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
