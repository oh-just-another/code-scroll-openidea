import { describe, expect, test } from "bun:test";
import { pageText } from "./i18n";
import { validate } from "./settings";

describe("pageText", () => {
  test("English by default and for languages without text", () => {
    expect(pageText("en").hide).toBe("Hide Minimap");
    expect(pageText("de").settings).toBe("Settings…");
  });

  test("Chinese for every Chinese tag", () => {
    expect(pageText("zh-CN").hide).toBe("隐藏缩略图");
    expect(pageText("zh-CN").settings).toBe("设置…");
    expect(pageText("zh").map).toBe("代码缩略图");
  });

  test("Traditional Chinese for Taiwan", () => {
    expect(pageText("zh-TW").hide).toBe("隱藏縮圖");
  });

  test("every language of OpenIDEA's interface", () => {
    for (const tag of ["zh-CN", "zh-TW", "ko", "fr", "pl", "pt-BR", "es-MX", "tr-TR", "ru"]) {
      expect(pageText(tag)).not.toEqual(pageText("en"));
    }
  });

  test("Russian and Turkish", () => {
    expect(pageText("ru").hide).toBe("Скрыть миникарту");
    expect(pageText("tr-TR").settings).toBe("Ayarlar…");
  });
});

describe("locale setting", () => {
  test("keeps a tag and drops anything else", () => {
    expect(validate({ locale: "zh-CN" }).locale).toBe("zh-CN");
    expect(validate({ locale: "<b>" }).locale).toBe("en");
    expect(validate({}).locale).toBe("en");
  });
});
