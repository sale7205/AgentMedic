import fs from "node:fs";
import { audit, compare, diagnose } from "./audit.js";
import { lab, policies } from "./lab.js";
const [mode, first, second] = process.argv.slice(2);
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
async function main() {
  switch (mode) {
    case "lab":
      if (Object.hasOwn(policies, first ?? "blind"))
        return lab(first ?? "blind");
      break;
    case "audit":
      return audit(read(first));
    case "verify":
      return compare(read(first), read(second));
    case "report":
      return diagnose(read(first));
  }
  throw Error(
    "Use lab [blind|optimistic|reconciled], audit runs.json, report report.json or verify before.json after.json",
  );
}
main()
  .then((result) => {
    console.log(JSON.stringify(result, null, 2));
    if (result.failed || result.failures?.length || result.verified === false)
      process.exitCode = 1;
  })
  .catch((err) => {
    console.error(
      err.name === "ZodError"
        ? "Invalid input. Check the trace or report schema."
        : err.message,
    );
    process.exitCode = 2;
  });
