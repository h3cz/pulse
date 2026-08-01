/**
 * /pulse — per-state visual themes (multi-hue).
 *
 * Each brain state gets its own hue family; the UI recolors itself by
 * swapping CSS custom properties on the root container. Pure data — no DOM.
 */

import type { StateKey } from "./states";

export interface PulseTheme {
  /** primary accent (text, active borders, icons) */
  ac: string;
  /** lighter accent — orb highlight + gradient start */
  acHi: string;
  /** deeper accent — gradient end + orb mid stop */
  acDeep: string;
  /** darkest orb stop */
  acCore: string;
  /** soft accent tint for active card backgrounds */
  soft: string;
  /** faint accent border (resting) */
  line: string;
  /** glow rgba for shadows + backdrop washes */
  glow: string;
  /** page background */
  bg: string;
}

export const THEMES: Record<StateKey, PulseTheme> = {
  deep: {
    ac: "#8FB0FF",
    acHi: "#B9CCFF",
    acDeep: "#5B7FE8",
    acCore: "#1E2A52",
    soft: "rgba(110,140,240,0.13)",
    line: "rgba(143,176,255,0.22)",
    glow: "rgba(110,140,240,0.38)",
    bg: "#070910",
  },
  light: {
    ac: "#B0A3C4",
    acHi: "#D4C9E6",
    acDeep: "#8B7DA8",
    acCore: "#2E2742",
    soft: "rgba(139,125,168,0.14)",
    line: "rgba(176,163,196,0.22)",
    glow: "rgba(139,125,168,0.36)",
    bg: "#09090F",
  },
  calm: {
    ac: "#7FDCC8",
    acHi: "#B2F0E1",
    acDeep: "#4FB8A2",
    acCore: "#17332D",
    soft: "rgba(94,209,184,0.12)",
    line: "rgba(127,220,200,0.22)",
    glow: "rgba(79,184,162,0.34)",
    bg: "#060D0C",
  },
  sleep: {
    ac: "#9B9BF0",
    acHi: "#C3C3F7",
    acDeep: "#6B6BD0",
    acCore: "#191938",
    soft: "rgba(130,130,220,0.12)",
    line: "rgba(155,155,240,0.20)",
    glow: "rgba(107,107,208,0.34)",
    bg: "#05050C",
  },
};
