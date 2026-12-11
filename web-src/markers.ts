/**
 * Finds the labels drawn over the map: comment markers (TODO, region...), declarations and Markdown headings.
 * Conservative text heuristics, not a parser: declarations in unusual syntax may be missed. Every loop is linear in
 * the line, and no expression can backtrack badly on long or odd lines.
 */

export interface Marker {
  /** Offset in the text. */
  offset: number;
  label: string;
  declaration: boolean;
}

export interface ScanOptions {
  /** Comma-separated words; one written in capitals matches only in capitals. Empty: no comment markers. */
  markerWords: string;
  markerRegex?: string;
  methods: boolean;
  /** Globs selecting function labels; types are always labelled. Empty: no functions. */
  methodNames?: string;
  /** Globs; when set, only functions with a matching annotation are labelled. */
  methodAnnotations?: string;
  /** Whether headings and fenced blocks are Markdown syntax. */
  markdown: boolean;
  /** Whether `#` starts a comment (Python, shell, YAML...). Otherwise only `#region`-style directives count. */
  hashComments: boolean;
  maxMarkers?: number;
}

const MAX_INPUT = 1024 * 1024;
const MAX_LINE = 512;
const MAX_MARKERS = 2000;
const NAME = String.raw`[\p{L}_$][\p{L}\p{N}_$]*`;
const MODIFIER_WORDS = new Set([
  "public", "protected", "private", "internal", "static", "final", "abstract", "override", "open", "suspend",
  "inline", "tailrec", "operator", "infix", "external", "async", "export", "default", "pub", "unsafe", "const",
  "virtual", "sealed", "partial", "new", "extern", "synchronized", "native", "strictfp",
]);
const DECLARATION_STARTS = new Set([...MODIFIER_WORDS, "fun", "def", "function", "fn", "func", "class", "struct", "enum", "interface", "record"]);
const MODIFIER =
  "(?:public|protected|private|internal|static|final|abstract|override|open|suspend|inline|tailrec|operator|infix|" +
  String.raw`external|async|export|default|pub(?:\([^)]*\))?|unsafe|const|virtual|sealed|partial|new|extern|synchronized|native|strictfp)`;
const JAVA_TYPE = String.raw`(?:<[^;{}()]*>\s*)?` + NAME + String.raw`(?:\.` + NAME + String.raw`)*(?:\s*<[^;{}()]*>)?(?:\[\])*`;
const DECLARATION = new RegExp(
  String.raw`^\s*(?:` + MODIFIER + String.raw`\s+)*(?:` +
    String.raw`(?:fun|def|function|fn)\s+(?:<[^>]*>\s*)?` +
    String.raw`(?:[\p{L}\p{N}_$.]+(?:<[^(){};]*>)?\??\.)?(` + NAME + String.raw`)\s*(?:<[^>]*>\s*)?\(` +
    String.raw`|func\s+(?:\([^)]*\)\s*)?(` + NAME + String.raw`)\s*\(` +
    String.raw`|(?:class|struct|enum|interface|record)\s+(` + NAME + String.raw`)(?![\p{L}\p{N}_$]))` +
    String.raw`|^\s*(?:` + MODIFIER + String.raw`\s+)+` + JAVA_TYPE + String.raw`\s+(` + NAME + ")" +
    String.raw`\s*\([^;{}]*\)\s*(?:throws\s+[\w.,\s]+)?\s*\{`,
  "u",
);
const HEADING = /^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/u;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/u;
const ANNOTATION = new RegExp(String.raw`^\s*@(` + NAME + String.raw`(?:\.` + NAME + String.raw`)*)(?:\s*\([^)]*\))?\s*`, "u");
const JAVA_START = new RegExp(String.raw`^\s*(?:` + MODIFIER + String.raw`\s+)+` + JAVA_TYPE + String.raw`(?:\s+.*)?$`, "u");
const HASH_DIRECTIVE = /^\s*#(?:region|endregion|pragma)\b/;
/** Section markers that only count at the start of a comment, never inside prose or doc comments. */
const STRUCTURAL = new Set(["region", "endregion", "mark"]);
const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** Literals, classes, anchors and ordinary escapes; at most one quantifier, no groups or alternation. */
export function compileMarkerRegex(expression: string | null | undefined): RegExp | null {
  if (!expression) return null;
  if (expression.length > 256) throw new Error("Marker pattern is limited to 256 characters.");
  let inClass = false;
  let quantifiers = 0;
  for (let i = 0; i < expression.length; i++) {
    const c = expression[i]!;
    if (c === "\\") {
      if (++i >= expression.length) throw new Error("Incomplete escape.");
      const e = expression[i]!;
      if (/[A-Za-z0-9]/.test(e) && !"dDsSwWbBnrtf".includes(e)) throw new Error("Unsupported escape; backreferences are not allowed.");
    } else if (inClass) {
      if (c === "[") throw new Error("Nested character classes are not supported.");
      if (c === "]") inClass = false;
    } else if (c === "[") {
      inClass = true;
    } else if (c === "(" || c === ")" || c === "|") {
      throw new Error("Groups, lookaround and alternation are not supported.");
    } else if (c === "*" || c === "+" || c === "?" || c === "{") {
      if (++quantifiers > 1) throw new Error("Only one quantifier is supported.");
      if (c === "{") {
        const close = expression.indexOf("}", i + 1);
        const bounds = close >= 0 ? expression.slice(i + 1, close) : "";
        if (!/^[0-9]{1,3}(,[0-9]{0,3})?$/.test(bounds)) throw new Error("Use a simple numeric repetition bound.");
        if (bounds.split(",").some((b) => b !== "" && Number(b) > MAX_LINE)) throw new Error("Repetition bounds must not exceed 512.");
        i = close;
      }
      if (i + 1 < expression.length && (expression[i + 1] === "?" || expression[i + 1] === "+")) i++;
    }
  }
  if (inClass) throw new Error("Unclosed character class.");
  return new RegExp(expression, "g");
}

interface Word {
  text: string;
  /** Matched exactly; otherwise against the lower-cased comment. */
  exact: boolean;
  structural: boolean;
}

function words(value: string): Word[] {
  const out: Word[] = [];
  for (const raw of value.slice(0, 4096).split(",")) {
    const word = raw.trim();
    if (!word || out.length >= 128) continue;
    // A word configured in capitals (TODO, MARK) matches case-sensitively: "mark as dirty" is prose.
    const exact = word === word.toUpperCase() && /\p{L}/u.test(word);
    const lower = word.toLowerCase();
    out.push({ text: exact ? word : lower, exact, structural: STRUCTURAL.has(lower) });
  }
  return out;
}

function filters(value: string | undefined): string[] {
  if (!value || !value.trim()) return [];
  return value
    .slice(0, 4096)
    .split(/[,\r\n]/)
    .map((f) => f.trim().replace(/^@/, ""))
    .filter((f) => f.length > 0)
    .slice(0, 128);
}

/** Greedy glob matching: no regular expression, so no backtracking on user filters. */
export function glob(filter: string, value: string): boolean {
  let pattern = 0;
  let cursor = 0;
  let star = -1;
  let retry = 0;
  while (cursor < value.length) {
    if (pattern < filter.length && filter[pattern] === "*") {
      star = pattern++;
      retry = cursor;
    } else if (pattern < filter.length && (filter[pattern] === "?" || filter[pattern] === value[cursor])) {
      pattern++;
      cursor++;
    } else if (star >= 0) {
      pattern = star + 1;
      cursor = ++retry;
    } else {
      return false;
    }
  }
  while (pattern < filter.length && filter[pattern] === "*") pattern++;
  return pattern === filter.length;
}

const anyGlob = (list: string[], value: string) => list.some((f) => glob(f, value));

/** The run of ASCII letters after leading whitespace. */
function firstWord(source: string): string {
  let start = 0;
  while (start < source.length && " \t\n\v\f\r".includes(source[start]!)) start++;
  let end = start;
  while (end < source.length && /[A-Za-z]/.test(source[end]!)) end++;
  return source.slice(start, end);
}

/** Label text: the rest of the line, without a trailing block-comment closer. */
function label(text: string): string {
  let t = text.trimEnd();
  if (t.endsWith("*/")) t = t.slice(0, -2);
  else if (t.endsWith("-->")) t = t.slice(0, -3);
  return t.trimEnd();
}

/** Whether only comment-opener characters and spaces precede `index` in the comment. */
function atCommentStart(comments: string, isComment: Uint8Array, index: number): boolean {
  for (let i = index - 1; i >= 0 && isComment[i]; i--) {
    const c = comments[i]!;
    if (!/\s/.test(c) && !"/*#!-<".includes(c)) return false;
  }
  return true;
}

const isBlank = (s: string) => s.trim().length === 0;

export function scan(text: string, o: ScanOptions): Marker[] {
  const cap = Math.min(MAX_MARKERS, Math.max(0, o.maxMarkers ?? MAX_MARKERS));
  if (cap === 0) return [];
  const markerWords = words(o.markerWords);
  let custom: RegExp | null = null;
  try {
    custom = compileMarkerRegex(o.markerRegex);
  } catch {
    custom = null;
  }
  const names = filters(o.methodNames);
  const annotationFilters = filters(o.methodAnnotations);
  const annotations = new Set<string>();
  let annotationLines = 0;
  let signature = "";
  let signatureOffsets: number[] = [];
  let signatureLines = 0;
  const result: Marker[] = [];
  const limit = Math.min(text.length, MAX_INPUT);
  let offset = 0;
  let blockComment = false;
  let blockEnd = "*/";
  let fence = "";
  let fenceLength = 0;

  while (offset < limit && result.length < cap) {
    let end = text.indexOf("\n", offset);
    if (end < 0 || end > limit) end = limit;
    let lineEnd = end;
    if (lineEnd > offset && text.charCodeAt(lineEnd - 1) === 13) lineEnd--;
    let bounded = offset + Math.min(MAX_LINE, lineEnd - offset);
    // Do not split a surrogate pair at the inspection bound.
    const before = text.charCodeAt(bounded - 1);
    if (bounded > offset && bounded < lineEnd && before >= 0xd800 && before <= 0xdbff) bounded--;
    const line = text.slice(offset, bounded);
    const fenceMatch = o.markdown && !blockComment ? FENCE.exec(line) : null;
    if (fenceMatch) {
      annotations.clear();
      signature = "";
      const run = fenceMatch[1]!;
      if (!fence) {
        fence = run[0]!;
        fenceLength = run.length;
      } else if (run[0] === fence && run.length >= fenceLength && isBlank(fenceMatch[2]!)) {
        fence = "";
      }
    } else if (!fence) {
      const heading = o.markdown && !blockComment ? HEADING.exec(line) : null;
      if (heading) {
        annotations.clear();
        signature = "";
        result.push({ offset: offset + line.indexOf(heading[1]!, heading[0].indexOf("#")), label: heading[1]!, declaration: false });
      } else {
        // Split the line into code (comments and strings blanked) and comments (code blanked).
        const code = line.split("");
        const comments = new Array<string>(line.length).fill(" ");
        const isComment = new Uint8Array(line.length);
        let quote = "";
        for (let i = 0; i < line.length; i++) {
          const c = line[i]!;
          const next = line[i + 1] ?? "";
          if (blockComment) {
            code[i] = " ";
            comments[i] = c;
            isComment[i] = 1;
            if (line.startsWith(blockEnd, i)) {
              for (let k = 1; k < blockEnd.length; k++) {
                code[++i] = " ";
                comments[i] = line[i]!;
                isComment[i] = 1;
              }
              blockComment = false;
            }
          } else if (quote) {
            code[i] = " ";
            if (c === "\\" && i + 1 < line.length) code[++i] = " ";
            else if (c === quote) quote = "";
          } else if (c === "'" || c === '"' || c === "`") {
            quote = c;
            code[i] = " ";
          } else if ((c === "/" && next === "*") || line.startsWith("<!--", i)) {
            blockComment = true;
            const opener = c === "<" ? "<!--" : "/*";
            blockEnd = c === "<" ? "-->" : "*/";
            for (let k = 0; k < opener.length; k++) {
              code[i + k] = " ";
              comments[i + k] = line[i + k]!;
              isComment[i + k] = 1;
            }
            i += opener.length - 1;
          } else if (
            (c === "/" && next === "/") ||
            (c === "#" && (o.hashComments ? i === 0 || /\s/.test(line[i - 1]!) : isBlank(line.slice(0, i)) && HASH_DIRECTIVE.test(line)))
          ) {
            for (let j = i; j < line.length; j++) {
              code[j] = " ";
              comments[j] = line[j]!;
              isComment[j] = 1;
            }
            break;
          }
        }
        const hasComment = isComment.includes(1);
        let source = code.join("");
        let codeStart = 0;
        if (annotations.size === 0) annotationLines = 0;
        for (;;) {
          const a = ANNOTATION.exec(source.slice(codeStart));
          if (!a || a[0].length === 0) break;
          const name = a[1]!;
          annotations.add(name);
          annotations.add(name.slice(name.lastIndexOf(".") + 1));
          codeStart += a[0].length;
        }
        if (++annotationLines > 8) annotations.clear();
        source = source.slice(codeStart);
        let continuing = signature.length > 0;
        // A line that is a declaration on its own starts afresh: what was collected was not a signature after all
        // (a Kotlin property such as `private val cache = HashMap<A, B>()` looks like the start of one).
        if (continuing && o.methods && DECLARATION_STARTS.has(firstWord(source)) && DECLARATION.test(source)) {
          signature = "";
          continuing = false;
        }
        if (continuing && (signature.length + source.length + 1 > 2048 || ++signatureLines > 8)) {
          signature = "";
          annotations.clear();
          continuing = false;
        }
        if (continuing) {
          signatureOffsets.push(offset + codeStart);
          signature += "\n";
          for (let k = 0; k < source.length; k++) signatureOffsets.push(offset + codeStart + k);
          signature += source;
        }
        const first = firstWord(source);
        const declaration = o.methods && (continuing || DECLARATION_STARTS.has(first)) ? DECLARATION.exec(continuing ? signature : source) : null;
        const closes = /[;{}]/.test(source);
        if (declaration) {
          for (let group = 1; group <= 4; group++) {
            const name = declaration[group];
            if (name === undefined) continue;
            const isType = group === 3;
            if (isType || (anyGlob(names, name) && (annotationFilters.length === 0 || [...annotations].some((a) => anyGlob(annotationFilters, a))))) {
              const haystack = continuing ? signature : source;
              // The name's offset: its last occurrence before the opening parenthesis or the end of the match.
              const at = haystack.lastIndexOf(name, declaration.index + declaration[0].length);
              result.push({ offset: continuing ? (signatureOffsets[at] ?? offset) : offset + codeStart + Math.max(0, at), label: name, declaration: true });
            }
            break;
          }
          signature = "";
          annotations.clear();
        } else if (o.methods && !continuing && !closes && !source.includes("=") && MODIFIER_WORDS.has(first) && JAVA_START.test(source)) {
          signature = source;
          signatureOffsets = Array.from({ length: source.length }, (_, k) => offset + codeStart + k);
          signatureLines = 1;
        } else if (closes) {
          signature = "";
          annotations.clear();
        } else if (!continuing && !isBlank(source)) {
          annotations.clear();
        }
        if (hasComment && result.length < cap && markerWords.length) {
          const commentText = comments.join("");
          const lower = commentText.toLowerCase();
          const found: { at: number; structural: boolean }[] = [];
          for (const w of markerWords) {
            const hay = w.exact ? commentText : lower;
            for (let at = hay.indexOf(w.text); at >= 0; at = hay.indexOf(w.text, at + 1)) {
              const prev = at > 0 ? commentText[at - 1]! : "";
              const after = commentText[at + w.text.length] ?? "";
              if ((prev && WORD_CHAR.test(prev)) || (after && WORD_CHAR.test(after))) continue;
              found.push({ at, structural: w.structural });
            }
          }
          found.sort((a, b) => a.at - b.at);
          let lastAt = -1;
          for (const f of found) {
            if (result.length >= cap) break;
            if (f.at === lastAt) continue;
            if (f.structural && !atCommentStart(commentText, isComment, f.at)) continue;
            lastAt = f.at;
            result.push({ offset: offset + f.at, label: label(line.slice(f.at)), declaration: false });
          }
        }
        if (custom && hasComment && result.length < cap) {
          const commentText = comments.join("");
          for (let k = 0; k < line.length && result.length < cap; ) {
            if (!isComment[k]) {
              k++;
              continue;
            }
            const start = k;
            while (k < line.length && isComment[k]) k++;
            const part = commentText.slice(start, k);
            custom.lastIndex = 0;
            for (let m = custom.exec(part); m && result.length < cap; m = custom.exec(part)) {
              if (m[0].length === 0) {
                custom.lastIndex++;
                continue;
              }
              if (isBlank(m[0])) continue;
              const at = offset + start + m.index;
              if (!result.some((r) => r.offset === at && !r.declaration)) result.push({ offset: at, label: label(line.slice(start + m.index)), declaration: false });
            }
          }
        }
      }
    }
    offset = end + 1;
  }
  result.sort((a, b) => a.offset - b.offset);
  return result;
}

/** Languages where `#` never starts a comment; elsewhere (Python, shell, YAML, unknown) it may. */
const NO_HASH_COMMENTS = new Set([
  "java", "kt", "kts", "scala", "groovy", "c", "h", "cc", "cpp", "hpp", "cs", "m", "mm", "swift", "go", "rs", "dart",
  "js", "jsx", "mjs", "cjs", "ts", "tsx", "vue", "svelte", "css", "scss", "sass", "less", "json", "jsonc", "html",
  "htm", "xml", "sql", "proto", "php",
]);
const MARKDOWN_EXTENSIONS = new Set(["md", "markdown", "mdx", "mkd"]);

export function extensionOf(path: string): string {
  const name = path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function isMarkdown(path: string, language: string): boolean {
  return language.toLowerCase() === "markdown" || MARKDOWN_EXTENSIONS.has(extensionOf(path));
}

export function hashComments(path: string): boolean {
  return !NO_HASH_COMMENTS.has(extensionOf(path));
}
