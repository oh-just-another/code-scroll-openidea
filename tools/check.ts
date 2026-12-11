// Checks the built plugin as installing it would (`openidea-plugin check`): the manifest, every contribution, the
// settings schema, the icons, and that the component links against the IDE's plugin API.
// OPENIDEA_PLUGIN is the CLI; by default the one on PATH, else the one built in ../examples/openidea.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const built = join(root, "../examples/openidea/target/debug/openidea-plugin");
const cli = process.env.OPENIDEA_PLUGIN ?? (Bun.which("openidea-plugin") ?? (existsSync(built) ? built : null));
if (!cli) {
  console.error("openidea-plugin not found: set OPENIDEA_PLUGIN, or build it in an OpenIDEA checkout");
  process.exit(1);
}
for (const file of ["web/index.html", "web/preview.html", "dist/plugin.wasm"]) {
  if (!existsSync(join(root, file))) {
    console.error(`${file} is missing: run bun run build`);
    process.exit(1);
  }
}
const r = Bun.spawnSync([cli, "check", root], { stdio: ["inherit", "inherit", "inherit"] });
process.exit(r.exitCode ?? 1);
