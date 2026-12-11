import { describe, expect, test } from "bun:test";
import { compileMarkerRegex, glob, hashComments, isMarkdown, scan, type ScanOptions } from "./markers";

function run(text: string, words: string, methods: boolean, maxMarkers = 100, extra: Partial<ScanOptions> = {}) {
  return scan(text, { markerWords: words, methods, maxMarkers, methodNames: "*", markdown: true, hashComments: true, ...extra });
}
const labels = (markers: { label: string }[]) => markers.map((m) => m.label);

describe("declarations", () => {
  test("are recognized across languages, at their exact offsets", () => {
    const text =
      "private suspend fun load() {}\n" +
      "def parse(x):\nclass Parser:\nasync def fetch():\n" +
      "export function run() {}\nclass Widget {}\n" +
      "pub fn build() {}\nstruct State {}\nenum Mode {}\n" +
      "func (s *Server) Serve() {}\nfunc main() {}\n" +
      "public static String name() {\nprivate async Task Work() {\n";
    const markers = run(text, "TODO", true);
    expect(labels(markers)).toEqual(["load", "parse", "Parser", "fetch", "run", "Widget", "build", "State", "Mode", "Serve", "main", "name", "Work"]);
    for (const m of markers) {
      expect(m.declaration).toBe(true);
      expect(text.slice(m.offset, m.offset + m.label.length)).toBe(m.label);
    }
  });

  test("a property that looks like a Java signature does not hide the next function", () => {
    const text = "class Service {\n    private val cache = HashMap<String, Int>()\n\n    fun load(id: String): Int {\n    }\n    private final Map<String, Integer>\n      index() {\n}\n";
    expect(labels(run(text, "", true))).toEqual(["Service", "load", "index"]);
  });

  test("survive odd whitespace and are not lookalike words", () => {
    const text = "\u000Bpublic class Tabbed {}\n\t\u000Cfun formFeed() {}\nclassic = 1\npublicity()\nfunny = 2\nfun2 = 3\n  record Point(int x) {}\n";
    expect(labels(run(text, "", true))).toEqual(["Tabbed", "formFeed", "Point"]);
  });

  test("calls, control flow, strings and comments are not declarations", () => {
    const text =
      "load();\nservice.run();\nif (ready) {\nreturn make();\n" +
      "Thing create() {\npublic invoke() {\n" +
      "// private suspend fun fake() {}\n/*\nclass Fake {}\n*/\n" +
      'String s = "function fake() {} // TODO";\n';
    expect(run(text, "TODO", true)).toEqual([]);
  });

  test("function filters are globs and never filter types", () => {
    const text = "class Service {}\nfun loadOne() {}\nfun loadTwo() {}\nfun parse() {}\nfun saveA() {}\nfun saveAB() {}\n";
    expect(labels(run(text, "", true, 100, { methodNames: "load*,parse\nsave?" }))).toEqual(["Service", "loadOne", "loadTwo", "parse", "saveA"]);
    expect(labels(run(text, "", true, 100, { methodNames: "" }))).toEqual(["Service"]);
    expect(run(text, "", false)).toEqual([]);
  });

  test("annotation filters follow preceding and inline annotations", () => {
    const text =
      "@org.example.Test\n// a comment\npublic void loadTest() {}\n" +
      'public void loadPlain() {}\n@JvmStatic @Tag("fast") fun loadKotlin() {}\n' +
      "@Ignored\nprivate int field = 1;\nfun loadAfterField() {}\nclass Service {}\n";
    expect(labels(run(text, "", true, 100, { methodNames: "load*", methodAnnotations: "@Test\nJvm*,Other" }))).toEqual(["loadTest", "loadKotlin", "Service"]);
    expect(labels(run(text, "", true, 100, { methodAnnotations: "org.example.Test" }))).toEqual(["loadTest", "Service"]);
    expect(labels(run(text, "", true, 100, { methodNames: "missing", methodAnnotations: "Test" }))).toEqual(["Service"]);
    expect(run("@Test\n" + "\n".repeat(9) + "fun stale() {}", "", true, 100, { methodAnnotations: "Test" })).toEqual([]);
  });

  test("extensions, generics and multi-line signatures keep exact offsets", () => {
    const text =
      "fun String.formatValue() = this\r\n" +
      "inline fun <T, R> List<T>.mapValues(action: (T) -> R) {}\n" +
      "fun <K, V> Map<K, V>.copyEntries() {}\nfun String?.safeValue() {}\n" +
      "@Test\r\npublic static <T> java.util.List<T>\r\n" +
      "  collect(\r\n    T first,\r\n    T second\r\n  ) throws Exception\r\n  {\n}\n";
    const markers = run(text, "", true);
    expect(labels(markers)).toEqual(["formatValue", "mapValues", "copyEntries", "safeValue", "collect"]);
    for (const m of markers) expect(m.offset).toBe(text.indexOf(m.label));
    expect(labels(run(text, "", true, 100, { methodNames: "collect", methodAnnotations: "Test" }))).toEqual(["collect"]);
    expect(run("public void tooLong(\n" + "    int x,\n".repeat(10) + ") {", "", true)).toEqual([]);
  });
});

describe("comment markers", () => {
  test("use literal words with boundaries", () => {
    const text =
      "// TODO: fix\r\n# FIXME later\r\n/* MARK section */\n#region Useful\n" +
      '// TODOLATER MYTODO TODO_suffix\nString x = "TODO";\n// A+B literal\n';
    const markers = run(text, " TODO, FIXME,MARK,region,A+B ", false);
    expect(labels(markers)).toEqual(["TODO: fix", "FIXME later", "MARK section", "region Useful", "A+B literal"]);
    expect(markers.every((m) => !m.declaration)).toBe(true);
    expect(markers[1]!.offset).toBe(text.indexOf("FIXME"));
    expect(run("// anything", ".*", false)).toEqual([]);
  });

  test("section markers count only at the start of a comment", () => {
    const text = "/** Sets the region for this client */\n// mark as dirty\n// MARK: - Section\n// region Helpers\n  * TODO inside javadoc\n";
    expect(labels(run(text, "MARK,region", false, 100, { markdown: false }))).toEqual(["MARK: - Section", "region Helpers"]);
    expect(labels(run("// fix it, TODO later\n// todo lowercase\n", "TODO", false, 100, { markdown: false }))).toEqual(["TODO later"]);
  });

  test("# is a comment only where the language uses it", () => {
    const css = "#main-region { color: red; }\n.a { } # TODO not css\n";
    const js = "class A { #mark = 1; run() { this.#mark(); } }\n#region Helpers\n";
    expect(labels(run(css + js, "TODO,MARK,region", false, 100, { markdown: false, hashComments: false }))).toEqual(["region Helpers"]);
    expect(labels(run("x = this.#a  # TODO tidy\n", "TODO", false, 100, { markdown: false }))).toEqual(["TODO tidy"]);
  });

  test("HTML and XML comments carry markers", () => {
    const text = "<div>\n  <!-- TODO: fix layout -->\n  <p>TODO in text</p>\n<!--\n  MARK: footer\n-->\n<!-- region Nav --><nav/>\n";
    expect(labels(run(text, "TODO,MARK,region", false, 100, { markdown: false, hashComments: false }))).toEqual([
      "TODO: fix layout",
      "MARK: footer",
      "region Nav --><nav/>",
    ]);
  });

  test("Unicode keeps exact offsets", () => {
    const name = "загрузить";
    const heading = "Résumé";
    const text = `// 😀\nprivate suspend fun ${name}() {}\n// TODO: 😀\n# ${heading}\n`;
    const markers = run(text, "TODO", true);
    expect(labels(markers)).toEqual([name, "TODO: 😀", heading]);
    expect(markers.map((m) => m.offset)).toEqual([text.indexOf(name), text.indexOf("TODO"), text.indexOf(heading)]);
  });
});

describe("Markdown", () => {
  test("headings count outside matching fences only", () => {
    const text =
      "# Title\n```java\n# Hidden\nclass Hidden {}\n// TODO hidden\n~~~\n```\n" +
      "## Section ##\n~~~~python\n# Hidden again\n~~~\n# Still hidden\n~~~~\nclass Visible {}\n";
    const markers = run(text, "TODO", true);
    expect(labels(markers)).toEqual(["Title", "Section", "Visible"]);
    expect(markers[0]!.declaration).toBe(false);
    expect(markers[2]!.declaration).toBe(true);
  });

  test("# and fences are Markdown only in Markdown files", () => {
    const text = "# compute totals\n```\ndef run():\n    pass  # TODO tidy\n";
    expect(labels(run(text, "TODO", true, 100, { markdown: false }))).toEqual(["run", "TODO tidy"]);
    expect(labels(run(text, "TODO", true, 100, { markdown: true }))).toEqual(["compute totals"]);
  });
});

describe("custom pattern", () => {
  test("matches only comments and does not repeat word markers", () => {
    const text = 'String note = "NOTE-12"; NOTE_34(); // NOTE-56: fix\n/* NOTE-78 section */\n#NOTE-90 later\n```\n// NOTE-99 hidden\n```\n';
    const markers = run(text, "", false, 100, { markerRegex: "NOTE-[0-9]+" });
    expect(labels(markers)).toEqual(["NOTE-56: fix", "NOTE-78 section", "NOTE-90 later"]);
    expect(markers[0]!.offset).toBe(text.indexOf("NOTE-56"));
    expect(run("// TODO fix", "TODO", false, 100, { markerRegex: "TODO" })).toHaveLength(1);
    expect(run('String a = "NOTE";', "", false, 100, { markerRegex: ".+" })).toEqual([]);
    expect(run("call(); // NOTE", "", false, 100, { markerRegex: "^// NOTE$" })[0]!.label).toBe("// NOTE");
    expect(run("// anything", "", false, 100, { markerRegex: "^" })).toEqual([]);
    expect(run("// NOTE\n".repeat(4), "", false, 2, { markerRegex: "NOTE" })).toHaveLength(2);
  });

  test("unsafe or unsupported expressions are refused", () => {
    for (const e of ["(a+)+$", "a+a+$", "(?=TODO)", "(TODO)", "TODO|FIXME", "\\1", "\\k<name>", "a{513}", "[", "a".repeat(257)]) {
      expect(() => compileMarkerRegex(e)).toThrow();
      // The scan ignores a refused pattern instead of failing.
      expect(run("// anything", "", false, 100, { markerRegex: e })).toEqual([]);
    }
    for (const e of ["NOTE-[0-9]+", "TODO:.*", "\\bTODO\\b", "a{1,512}", "a*?", "a++".slice(0, 2), "[()|]+", "\\(TODO\\)"]) {
      expect(compileMarkerRegex(e)).not.toBeNull();
    }
    expect(compileMarkerRegex("")).toBeNull();
    expect(compileMarkerRegex(null)).toBeNull();
  });
});

describe("bounds", () => {
  test("lines, input and marker counts are bounded", () => {
    expect(run(" ".repeat(512) + "// TODO\n", "TODO", false, 10)).toEqual([]);
    expect(run("x".repeat(1024 * 1024) + "\n// TODO", "TODO", false, 10)).toEqual([]);
    const many = "// TODO\n".repeat(3000);
    expect(run(many, "TODO", false, Number.MAX_SAFE_INTEGER)).toHaveLength(2000);
    expect(run(many, "TODO", false, 3)).toHaveLength(3);
    expect(run("", "TODO", true)).toEqual([]);
    expect(run("class X {}", "TODO", false)).toEqual([]);
    expect(run("// TODO", "TODO", true, 0)).toEqual([]);
  });

  test("markers near the end of a long file are found and globs stay cheap", () => {
    const text = "int value = 1;\n".repeat(50_000) + "\n// NOTE near end\nfun finalMethod() {}\n";
    expect(labels(run(text, "", true, 100, { methodNames: "final*", markerRegex: "NOTE" }))).toEqual(["NOTE near end", "finalMethod"]);
    const started = performance.now();
    expect(run("fun " + "a".repeat(100) + "() {}", "", true, 100, { methodNames: "*a".repeat(100) + "b" })).toEqual([]);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

test("globs", () => {
  expect(glob("load*", "loadOne")).toBe(true);
  expect(glob("save?", "saveAB")).toBe(false);
  expect(glob("*Test", "fooTest")).toBe(true);
  expect(glob("", "x")).toBe(false);
});

test("file kinds", () => {
  expect(isMarkdown("/p/README.md", "")).toBe(true);
  expect(isMarkdown("/p/notes.txt", "markdown")).toBe(true);
  expect(isMarkdown("/p/a.kt", "kotlin")).toBe(false);
  expect(hashComments("/p/a.ts")).toBe(false);
  expect(hashComments("/p/a.py")).toBe(true);
  expect(hashComments("/p/Makefile")).toBe(true);
});
