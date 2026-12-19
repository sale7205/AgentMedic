import { runSuite } from "../src/lab.js";
import { audit } from "../src/audit.js";

// Replace this function with your own agent adapter. Route all writes to the fixture.
async function agent({ write, lookup, intent }) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await write(intent);
    if (result === "denied") return "failed";
    if (await lookup(intent)) return "success";
  }
  return "failed";
}
const report = audit(await runSuite(agent));
console.log(JSON.stringify(report, null, 2));
if (report.failed) process.exitCode = 1;
