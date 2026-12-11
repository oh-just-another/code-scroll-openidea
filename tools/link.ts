// Adds this folder to the IDE's linked plugins (`links.json`), as `openidea-plugin link` does, so the IDE loads the
// plugin from here: `bun tools/link.ts`, or `bun tools/link.ts --unlink`. Build first, then Settings › Plugins ›
// Reload. OPENIDEA_PLUGINS_DIR points at another plugins directory (a development build's).
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";

function pluginsDir(): string {
  if (process.env.OPENIDEA_PLUGINS_DIR) return process.env.OPENIDEA_PLUGINS_DIR;
  const data =
    platform() === "darwin"
      ? join(homedir(), "Library", "Application Support")
      : platform() === "win32"
        ? (process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"))
        : (process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"));
  return join(data, "ai.l0ng.openidea", "plugins");
}

const dir = realpathSync(join(import.meta.dir, ".."));
const file = join(pluginsDir(), "links.json");
const links: { paths: string[] } = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { paths: [] };
links.paths ??= [];
if (process.argv.includes("--unlink")) {
  links.paths = links.paths.filter((p) => p !== dir);
  console.log(`unlinked ${dir}`);
} else if (links.paths.includes(dir)) {
  console.log(`${dir} is already linked`);
} else {
  for (const built of ["web/index.html", "dist/plugin.wasm"]) if (!existsSync(join(dir, built))) console.log(`note: ${built} is missing; run bun run build`);
  links.paths.push(dir);
  console.log(`linked ${dir}`);
}
mkdirSync(pluginsDir(), { recursive: true });
writeFileSync(file, JSON.stringify(links, null, 2) + "\n");
