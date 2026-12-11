/**
 * The preview overlay's page. It sees nothing of the IDE but the theme: the lines, their colours and where the card
 * goes all come from the panel, through the plugin's code. The frame lets every click through; only the card is
 * drawn, the rest stays transparent.
 */
import { host } from "./bridge";
import { commonIndent, placeCard, placeCardByLayout, type PreviewMessage } from "./preview-protocol";

const api = host();
const card = document.getElementById("card") as HTMLDivElement;
const body = document.getElementById("lines") as HTMLDivElement;
const ROW = 17;
let anchored = "middle-right";
/** Where the card went, for the desktop tests' probe. */
let lastPlace: Record<string, unknown> | null = null;

window.addEventListener("message", (e) => {
  const probe = (e.data as { codeScrollProbe?: unknown } | null)?.codeScrollProbe;
  if (e.source !== window.parent || typeof probe !== "string") return;
  window.parent.postMessage({ codeScrollProbe: probe, state: { shown: !card.hidden, place: lastPlace, anchored } }, "*");
});

function show(m: PreviewMessage): void {
  const lines = m.lines ?? [];
  const layout = m.mode === "layout";
  if (!m.show || !lines.length || (layout ? m.panelWidth == null || m.panelY == null : m.windowWidth == null || m.windowHeight == null || m.panelLeft == null || m.pointerY == null)) {
    card.hidden = true;
    return;
  }
  // The layout placement counts from the window's top right; the exact one from the declared right middle.
  const anchor = layout ? "top-right" : "middle-right";
  if (anchor !== anchored) {
    anchored = anchor;
    void api?.overlay?.place({ anchor }).catch(() => undefined);
  }
  const trim = commonIndent(lines);
  const width = m.width ?? 520;
  card.style.width = `${width}px`;
  card.style.setProperty("--tab-size", String(m.tabSize ?? 4));
  const digits = String(lines[lines.length - 1]!.line + 1).length;
  body.replaceChildren(
    ...lines.map((l, i) => {
      const row = document.createElement("div");
      row.className = i === m.focus ? "row focus" : "row";
      const number = document.createElement("span");
      number.className = "number";
      number.style.width = `${digits}ch`;
      number.textContent = String(l.line + 1);
      const code = document.createElement("span");
      code.className = "code";
      const text = l.text.slice(trim);
      let at = 0;
      for (let k = 0; k + 2 < l.spans.length; k += 3) {
        const from = Math.max(0, l.spans[k]! - trim);
        const to = Math.min(text.length, l.spans[k + 1]! - trim);
        if (to <= from || from < at) continue;
        if (from > at) code.append(text.slice(at, from));
        const span = document.createElement("span");
        const rgb = l.spans[k + 2]!;
        span.style.color = `rgb(${(rgb >> 16) & 255},${(rgb >> 8) & 255},${rgb & 255})`;
        span.textContent = text.slice(from, to);
        code.append(span);
        at = to;
      }
      if (at < text.length) code.append(text.slice(at));
      if (!text) code.textContent = " ";
      row.append(number, code);
      return row;
    }),
  );
  card.hidden = false;
  const focus = Math.min(lines.length - 1, Math.max(0, m.focus ?? 0));
  const header = body.offsetTop;
  const focusCenter = header + focus * ROW + ROW / 2;
  const place = layout
    ? placeCardByLayout({ panelWidth: m.panelWidth!, panelY: m.panelY! }, window.innerWidth, window.innerHeight, card.offsetWidth, card.offsetHeight, focusCenter)
    : placeCard(
        { windowWidth: m.windowWidth!, windowHeight: m.windowHeight!, panelLeft: m.panelLeft!, pointerY: m.pointerY! },
        window.innerWidth,
        window.innerHeight,
        card.offsetWidth,
        card.offsetHeight,
        focusCenter,
      );
  lastPlace = { ...place, width: card.offsetWidth, height: card.offsetHeight, mode: m.mode ?? "exact", frame: { width: window.innerWidth, height: window.innerHeight } };
  card.style.transform = `translate(${place.left}px, ${place.top}px)`;
}

api?.onMessage((text) => {
  try {
    const m = JSON.parse(text) as PreviewMessage;
    if (m.type === "preview") show(m);
  } catch {
    // Not for this page.
  }
});
