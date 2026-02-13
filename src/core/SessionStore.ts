/**
 * SafePrompt — Session Store (Zustand)
 *
 * Strictly in-memory. No localStorage, no chrome.storage.
 * When the tab closes, everything is gone.
 *
 * Maintains a bidirectional map:  placeholder ↔ real value
 * Plus per-type counters and aggregate stats for the UI.
 */

import { create } from "zustand";
import type { PIIType } from "./PIIDetector";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PIIStats {
  EMAIL: number;
  PHONE: number;
  CREDIT_CARD: number;
  API_KEY: number;
  IP_ADDRESS: number;
  SSN: number;
  ADDRESS: number;
}

export interface SessionState {
  /** Master toggle — is masking active? */
  enabled: boolean;

  /** placeholder → real value */
  placeholderToReal: Map<string, string>;

  /** real value → placeholder (for dedup / reverse lookup) */
  realToPlaceholder: Map<string, string>;

  /** Running counters so placeholder IDs are globally unique: EMAIL_1, EMAIL_2… */
  counters: Map<PIIType, number>;

  /** Aggregated stats shown in the floating widget */
  stats: PIIStats;

  // ── Actions ──────────────────────────────────────────────────────────────

  /** Toggle masking on/off */
  setEnabled: (enabled: boolean) => void;

  /**
   * Register new placeholder↔real mappings produced by PIIDetector.mask().
   * Also updates the stats counters.
   */
  addMappings: (mappings: Map<string, string>) => void;

  /** Look up the real value for a placeholder (for unmasking responses). */
  getRealValue: (placeholder: string) => string | undefined;

  /** Look up whether a real value already has a placeholder. */
  getPlaceholder: (realValue: string) => string | undefined;

  /** Wipe the entire session (e.g., user clicks "Clear Session"). */
  clearSession: () => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function emptyStats(): PIIStats {
  return {
    EMAIL: 0,
    PHONE: 0,
    CREDIT_CARD: 0,
    API_KEY: 0,
    IP_ADDRESS: 0,
    SSN: 0,
    ADDRESS: 0,
  };
}

/**
 * Extract the PIIType from a placeholder string like "[EMAIL_3]".
 */
function typeFromPlaceholder(placeholder: string): PIIType | null {
  const match = placeholder.match(/^\[([A-Z_]+)_\d+\]$/);
  if (!match) return null;
  return match[1] as PIIType;
}

// ─── Store ───────────────────────────────────────────────────────────────────

export const useSessionStore = create<SessionState>()((set, get) => ({
  enabled: true,

  placeholderToReal: new Map(),
  realToPlaceholder: new Map(),
  counters: new Map(),
  stats: emptyStats(),

  // ── Actions ──────────────────────────────────────────────────────────────

  setEnabled: (enabled) => set({ enabled }),

  addMappings: (mappings) => {
    const state = get();
    const p2r = new Map(state.placeholderToReal);
    const r2p = new Map(state.realToPlaceholder);
    const newStats = { ...state.stats };

    for (const [placeholder, realValue] of mappings) {
      // Skip if we already know this exact mapping
      if (p2r.has(placeholder)) continue;

      p2r.set(placeholder, realValue);
      r2p.set(realValue, placeholder);

      const piiType = typeFromPlaceholder(placeholder);
      if (piiType && piiType in newStats) {
        newStats[piiType]++;
      }
    }

    set({
      placeholderToReal: p2r,
      realToPlaceholder: r2p,
      stats: newStats,
    });
  },

  getRealValue: (placeholder) => get().placeholderToReal.get(placeholder),

  getPlaceholder: (realValue) => get().realToPlaceholder.get(realValue),

  clearSession: () =>
    set({
      placeholderToReal: new Map(),
      realToPlaceholder: new Map(),
      counters: new Map(),
      stats: emptyStats(),
    }),
}));
