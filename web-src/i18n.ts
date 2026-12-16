/**
 * Text the page builds itself, in the IDE's language. The IDE translates the manifest and the settings page from
 * `locales/<tag>.json`; it doesn't reach into a panel's page, so the page carries its few strings here. A language
 * without an entry gets English.
 */

export interface PageText {
  map: string;
  hide: string;
  settings: string;
}

const ENGLISH: PageText = { map: "Code minimap", hide: "Hide Minimap", settings: "Settings…" };

const TEXT: Record<string, PageText> = {
  ru: { map: "Миникарта кода", hide: "Скрыть миникарту", settings: "Настройки…" },
  tr: { map: "Kod mini haritası", hide: "Mini Haritayı Gizle", settings: "Ayarlar…" },
  zh: { map: "代码缩略图", hide: "隐藏缩略图", settings: "设置…" },
};

/** The text for a BCP 47 tag: the exact tag first, then its language. */
export function pageText(locale: string): PageText {
  const tag = locale.toLowerCase();
  return TEXT[tag] ?? TEXT[tag.split("-")[0]!] ?? ENGLISH;
}
