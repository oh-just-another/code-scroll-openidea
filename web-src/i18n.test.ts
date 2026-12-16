import { describe, expect, test } from "bun:test";
import { pageText } from "./i18n";
import { validate } from "./settings";

describe("pageText", () => {
  test("English by default and for languages without text", () => {
    expect(pageText("en").hide).toBe("Hide Minimap");
    expect(pageText("fr").settings).toBe("Settings…");
  });

  test("Chinese for every Chinese tag", () => {
    expect(pageText("zh-CN").hide).toBe("隐藏缩略图");
    expect(pageText("zh-TW").settings).toBe("设置…");
    expect(pageText("zh").map).toBe("代码缩略图");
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
