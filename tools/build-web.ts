// Builds the minimap page into web/: one unminified ES module (the registry asks for readable code built from this
// source), the page and its style sheet.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const out = join(root, "web");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// The minimap panel and the preview overlay: two pages, each one module.
const pages = [
  ["main.ts", "code-scroll.js"],
  ["preview.ts", "preview.js"],
];
const built: string[] = [];
for (const [entry, name] of pages) {
  const result = await Bun.build({
    entrypoints: [join(root, "web-src", entry!)],
    outdir: out,
    naming: name!,
    target: "browser",
    format: "esm",
    minify: false,
    sourcemap: "none",
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
  built.push(...result.outputs.map((o) => o.path.slice(root.length + 1)));
}
for (const file of ["code-scroll.css", "preview.css"]) cpSync(join(root, "web-src", file), join(out, file));
// The pages name their scripts and style sheets with a hash of their content: the IDE's web view keeps files of a
// plugin's pages cached by URL, and an updated plugin must not run with last version's script.
const hash = (file: string) => new Bun.CryptoHasher("sha256").update(readFileSync(join(out, file))).digest("hex").slice(0, 12);
for (const page of ["index.html", "preview.html"]) {
  const html = readFileSync(join(root, "web-src", page), "utf8").replace(/(href|src)="\.\/([\w.-]+\.(?:js|css))"/g, (_, attr, file) => `${attr}="./${file}?v=${hash(file)}"`);
  writeFileSync(join(out, page), html);
}
console.log(`web/ built: ${built.join(", ")}`);
