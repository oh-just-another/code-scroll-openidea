import { expect, test } from "bun:test";
import { CARD_GAP, OVERLAY_INSET, commonIndent, placeCard } from "./preview-protocol";

test("the card sits left of the panel with its focus line at the pointer", () => {
  // A 1600 × 1000 window; the 800 × 800 overlay is anchored right-middle, so its origin is (784, 100).
  const at = placeCard({ windowWidth: 1600, windowHeight: 1000, panelLeft: 1400, pointerY: 500 }, 800, 800, 520, 260, 130);
  expect(at.left).toBe(1400 - CARD_GAP - 520 - (1600 - OVERLAY_INSET - 800));
  expect(at.top).toBe(500 - 130 - 100);
});

test("the card stays inside the overlay", () => {
  const top = placeCard({ windowWidth: 1600, windowHeight: 1000, panelLeft: 1400, pointerY: 20 }, 800, 800, 520, 260, 130);
  expect(top.top).toBe(0);
  const bottom = placeCard({ windowWidth: 1600, windowHeight: 1000, panelLeft: 1400, pointerY: 990 }, 800, 800, 520, 260, 130);
  expect(bottom.top).toBe(800 - 260);
  // A panel far left of the overlay (the left side of a split): the card stops at the overlay's edge.
  expect(placeCard({ windowWidth: 1600, windowHeight: 1000, panelLeft: 300, pointerY: 500 }, 800, 800, 520, 260, 130).left).toBe(0);
});

test("the shared indent is trimmed", () => {
  const line = (text: string) => ({ line: 0, text, spans: [] });
  expect(commonIndent([line("    a"), line(""), line("  b"), line("      c")])).toBe(2);
  expect(commonIndent([line(""), line("   ")])).toBe(0);
});
