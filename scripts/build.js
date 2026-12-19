import { build } from "esbuild";
import fs from "node:fs";
const root = "plugins/agent-medic";
const { metafile } = await build({
  entryPoints: ["src/server.js", "src/cli.js"],
  platform: "node",
  target: "node22",
  bundle: true,
  minify: true,
  metafile: true,
  outdir: root,
  outExtension: { ".js": ".cjs" },
});
const packages = new Set(
  Object.values(metafile.outputs)
    .flatMap((o) => Object.keys(o.inputs))
    .filter((x) => x.startsWith("node_modules"))
    .map((x) => {
      const parts = x.split("/");
      const i = parts.lastIndexOf("node_modules") + 1;
      return parts.slice(0, i + (parts[i].startsWith("@") ? 2 : 1)).join("/");
    }),
);
let notices = "";
for (const dir of [...packages].sort()) {
  const pkg = JSON.parse(fs.readFileSync(dir + "/package.json"));
  const file = fs
    .readdirSync(dir)
    .find((f) => /^(licen[cs]e|copying)(\.\w+)?$/i.test(f));
  if (!file) throw Error("Check license for " + dir);
  notices +=
    pkg.name +
    " " +
    pkg.version +
    "\n" +
    fs.readFileSync(dir + "/" + file, "utf8").trim() +
    "\n\n";
}
fs.writeFileSync(root + "/THIRD_PARTY.txt", notices.trim() + "\n");
