import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The IDE finds a translation by the exact English text, so an edited string silently loses its translation.
const root = join(import.meta.dir, "..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

function settingsText(node: unknown, out: Set<string>): Set<string> {
  if (Array.isArray(node)) for (const item of node) settingsText(item, out);
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (["title", "description", "group", "label"].includes(key) && typeof value === "string" && !/^\d+$/.test(value)) out.add(value);
      settingsText(value, out);
    }
  }
  return out;
}

const manifest = Bun.TOML.parse(read("plugin.toml")) as {
  description: string;
  "change-notes": string;
  capabilities: { reasons: Record<string, string> };
  contributes: { commands: { title: string }[] };
};
const english = settingsText(JSON.parse(read("settings.schema.json")), new Set());
english.add(manifest.description);
english.add(manifest["change-notes"]);
for (const reason of Object.values(manifest.capabilities.reasons)) english.add(reason);
for (const command of manifest.contributes.commands) english.add(command.title);

const catalogs = readdirSync(join(root, "locales")).filter((file) => file.endsWith(".json"));

test("there are catalogs", () => {
  expect(catalogs.length).toBeGreaterThan(0);
});

for (const file of catalogs) {
  describe(`locales/${file}`, () => {
    const catalog = JSON.parse(read(`locales/${file}`)) as Record<string, string>;

    test("translates every text of the manifest and the settings page", () => {
      expect([...english].filter((text) => !catalog[text])).toEqual([]);
    });

    test("holds no text that is no longer used", () => {
      expect(Object.keys(catalog).filter((text) => !english.has(text))).toEqual([]);
    });
  });
}
