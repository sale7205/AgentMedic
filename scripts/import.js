import fs from "node:fs";
import path from "node:path";
import { report } from "../src/audit.js";
const dir = process.argv[2];
if (!dir) throw Error("Pass the path to the demo reports directory");
const reports = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => report.parse(JSON.parse(fs.readFileSync(path.join(dir, f)))));
if (reports.length !== 12) throw Error("Expected 12 demo reports");
console.log(JSON.stringify(reports, null, 2));
