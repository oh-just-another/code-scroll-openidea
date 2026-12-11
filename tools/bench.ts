// Times the minimap's work on generated code: `bun tools/bench.ts`. The numbers are for this machine's JavaScript
// engine; the IDE's WebKit is in the same range.
import { HighlightCache } from "../web-src/highlights";
import { LineIndex, lineEdit } from "../web-src/lines";
import { scan } from "../web-src/markers";
import { occurrenceLines } from "../web-src/occurrences";
import { MAX_RASTER_HEIGHT, rasterize, uniformGlyphs } from "../web-src/raster";
import { RowModel } from "../web-src/rows";

function source(lines: number): string {
  const out: string[] = [];
  for (let i = 0; out.length < lines; i++) {
    out.push(
      `// TODO: section ${i}`,
      `class Service${i} {`,
      `    private val cache${i} = HashMap<String, Int>()`,
      ``,
      `    fun load${i}(id: String): Int {`,
      `        val value = cache${i}[id] ?: compute(id, ${i})`,
      `        if (value > ${i % 97}) return value * 2 // fast path`,
      `\t\treturn value + "${"x".repeat(i % 40)}".length`,
      `    }`,
      `}`,
    );
  }
  return out.slice(0, lines).join("\n");
}

function colors(index: LineIndex): HighlightCache {
  const cache = new HighlightCache();
  cache.reset(index.count);
  const keyword = "rgb(207, 142, 109)";
  const string = "rgb(106, 171, 115)";
  const comment = "rgb(122, 126, 133)";
  for (let from = 0; from < index.count; from += 2000) {
    const block = [];
    for (let line = from; line < Math.min(index.count, from + 2000); line++) {
      const text = index.lineText(line);
      const spans = [];
      const c = text.indexOf("//");
      const q = text.indexOf('"');
      const k = text.search(/\b(class|fun|val|return|private|if)\b/);
      if (k >= 0) spans.push({ from: k, to: k + 3, color: keyword });
      if (q >= 0) spans.push({ from: q, to: text.lastIndexOf('"') + 1, color: string });
      if (c >= 0) spans.push({ from: c, to: text.length, color: comment });
      spans.sort((a, b) => a.from - b.from);
      block.push(spans);
    }
    cache.store(from, block, cache.ticket());
  }
  return cache;
}

function time(label: string, runs: number, body: () => void): void {
  body();
  const samples: number[] = [];
  for (let i = 0; i < runs; i++) {
    const started = performance.now();
    body();
    samples.push(performance.now() - started);
  }
  samples.sort((a, b) => a - b);
  const median = samples[samples.length >> 1]!;
  console.log(`${label.padEnd(46)} median ${median.toFixed(2).padStart(8)} ms   max ${samples[samples.length - 1]!.toFixed(2).padStart(8)} ms`);
}

for (const lines of [10_000, 200_000]) {
  const text = source(lines);
  console.log(`\n${lines.toLocaleString("en")} lines, ${(text.length / 1e6).toFixed(1)} MB`);
  let index = new LineIndex(text);
  time("line index", 20, () => void (index = new LineIndex(text)));
  const edited = new LineIndex(text.slice(0, text.length >> 1) + "x" + text.slice(text.length >> 1));
  time("edit detection (one character)", 20, () => void lineEdit(index, edited));
  const cache = colors(index);
  const rows = RowModel.uniform(index.count);
  const dpr = 2;
  const width = 110 * dpr;
  const job = (scale: number, height: number, origin: number, accurate: boolean) => ({
    index,
    rows,
    colors: (line: number) => cache.get(line),
    width,
    height,
    scale,
    origin,
    charWidth: dpr,
    indent: 4 * dpr,
    margin: 4 * dpr,
    tabSize: 4,
    foreground: 0xbcbec4,
    background: 0x1e1f22,
    accurate,
    intensity: 70,
    glyphs: uniformGlyphs(),
  });
  const out = new Uint32Array(width * MAX_RASTER_HEIGHT);
  // A 4096-row window at 3 px a line, from the middle of the file.
  const middle = (index.count >> 1) * 3 * dpr;
  time("raster window, 3 px/line, clean", 20, () => void rasterize(job(3 * dpr, MAX_RASTER_HEIGHT, middle, false), out));
  time("raster window, 3 px/line, accurate", 20, () => void rasterize(job(3 * dpr, MAX_RASTER_HEIGHT, middle, true), out));
  // The whole file compressed into a 900 px panel (fit), and the whole-file overview.
  time("fit: whole file into 900 px", 10, () => void rasterize(job((900 * dpr) / index.count, 900 * dpr, 0, false), out));
  time("overview: whole file into 4096 rows", 10, () => void rasterize(job(MAX_RASTER_HEIGHT / index.count, MAX_RASTER_HEIGHT, 0, false), out));
  time("labels (TODO, declarations)", 10, () =>
    void scan(text, { markerWords: "TODO,FIXME,MARK,region", methods: true, methodNames: "", markdown: false, hashComments: false }),
  );
  time("occurrences of a selection", 20, () => void occurrenceLines(index, "compute(id"));
}
