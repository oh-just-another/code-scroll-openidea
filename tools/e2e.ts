// Runs the end-to-end tests in OpenIDEA's workbench: `bun tools/e2e.ts [playwright args]`.
// OPENIDEA_DIR is an OpenIDEA checkout (default ../examples/openidea); OPENIDEA_REF clones that tag or branch there
// when it is missing. The checkout's frontend dependencies are installed when they are not.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const openidea = resolve(process.env.OPENIDEA_DIR ?? join(root, "../examples/openidea"));

function run(cmd: string[], cwd = root): void {
  const r = Bun.spawnSync(cmd, { cwd, stdio: ["inherit", "inherit", "inherit"], env: { ...process.env, OPENIDEA_DIR: openidea } });
  if (r.exitCode !== 0) process.exit(r.exitCode ?? 1);
}

if (!existsSync(join(openidea, "package.json"))) {
  const ref = process.env.OPENIDEA_REF ?? "main";
  console.log(`cloning OpenIDEA ${ref} into ${openidea}`);
  run(["git", "clone", "--depth", "1", "--branch", ref, "https://github.com/l0ng-ai/openidea.git", openidea]);
}
if (!existsSync(join(openidea, "node_modules"))) run(["pnpm", "install", "--frozen-lockfile"], openidea);
run(["bun", "tools/build-web.ts"]);
run(["npx", "playwright", "test", "--config", "e2e/playwright.config.ts", ...process.argv.slice(2)]);
