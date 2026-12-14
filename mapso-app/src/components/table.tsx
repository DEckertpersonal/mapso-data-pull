// Shared rules for every table-like layout in the app (Standings, Season stats, Map-SO list).
// See "Layout standards" in AGENTS.md before adding a new table.

import { useWindowDimensions } from 'react-native';

/** Text in tables grows with the phone's text size, up to this much, so rows never wrap. */
export const MAX_TEXT_SCALE = 1.3;

/** Space between the text of two neighboring columns. Every table uses the same gap. */
export const COLUMN_GAP = 20;

/** Inset of a table's first and last column from the card edge. */
export const TABLE_INSET = 16;

/** Base row height at default text size; grows with text size (see useTableMetrics). */
const ROW_H = 40;

/** The phone's text scale as tables use it (capped at MAX_TEXT_SCALE). */
export function useTextScale() {
  const { fontScale } = useWindowDimensions();
  return Math.min(Math.max(fontScale, 1), MAX_TEXT_SCALE);
}

/**
 * Sizes that follow the text scale: row height, and a helper that scales a width
 * reserved for text (use it for any fixed text column, never a raw number).
 */
export function useTableMetrics() {
  const scale = useTextScale();
  return {
    scale,
    rowHeight: Math.round(ROW_H * Math.max(1, scale * 0.9 + 0.1)),
    /** A width that holds text drawn at the base size `w`. */
    w: (base: number) => Math.ceil(base * scale),
  };
}

/** Props every table cell's text gets: one line, capped growth. */
export const CELL_TEXT = { numberOfLines: 1, maxFontSizeMultiplier: MAX_TEXT_SCALE } as const;
