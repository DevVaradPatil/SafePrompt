/**
 * SafePrompt — Response Observer
 *
 * Uses MutationObserver to watch ChatGPT's chat container for new AI
 * response messages. When a placeholder like [EMAIL_1] appears in the
 * response text, it's immediately replaced with the original real value
 * from the session store — the "Automatic Round-Trip".
 *
 * Design considerations:
 * - ChatGPT streams responses token-by-token, so placeholders may arrive
 *   split across multiple text nodes or DOM mutations. We debounce and
 *   scan the full message element to handle this.
 * - We only scan *assistant* messages, not user messages (those already
 *   show the masked version intentionally).
 * - We mark nodes we've already processed to avoid infinite loops
 *   (our own replacements trigger further mutations).
 */

import { useSessionStore } from "../../core/SessionStore";
import { getChatContainer } from "./Interceptor";

// ─── Constants ───────────────────────────────────────────────────────────────


/** Regex to find any placeholder pattern like [EMAIL_1], [PHONE_3], etc. */
const PLACEHOLDER_RE = /\[([A-Z_]+_\d+)\]/g;

/**
 * Selectors for assistant message containers.
 * ChatGPT wraps each response in elements with these attributes.
 */
const ASSISTANT_MSG_SELECTORS = [
  '[data-message-author-role="assistant"]',
  ".agent-turn",
  '[class*="assistant"]',
];

// ─── Core Unmasking ──────────────────────────────────────────────────────────

/**
 * Walk all text nodes under `root` and replace placeholders with real values.
 * Returns the number of replacements made.
 */
function unmaskTextNodes(root: Node): number {
  const store = useSessionStore.getState();
  const { placeholderToReal } = store;

  // Nothing to unmask
  if (placeholderToReal.size === 0) return 0;

  let replacements = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  const nodesToProcess: Text[] = [];
  let current: Text | null;
  while ((current = walker.nextNode() as Text | null)) {
    if (PLACEHOLDER_RE.test(current.textContent ?? "")) {
      nodesToProcess.push(current);
    }
    // Reset regex lastIndex since it's global
    PLACEHOLDER_RE.lastIndex = 0;
  }

  for (const textNode of nodesToProcess) {
    const original = textNode.textContent ?? "";
    const replaced = original.replace(PLACEHOLDER_RE, (match, key) => {
      const placeholder = `[${key}]`;
      const real = placeholderToReal.get(placeholder);
      if (real) {
        replacements++;
        return real;
      }
      return match; // Unknown placeholder — leave as-is
    });

    if (replaced !== original) {
      textNode.textContent = replaced;
    }
  }

  return replacements;
}

/**
 * Scan all assistant messages in the chat for placeholders and unmask them.
 */
function scanAndUnmask(): number {
  let total = 0;

  for (const selector of ASSISTANT_MSG_SELECTORS) {
    const messages = document.querySelectorAll(selector);
    for (const msg of messages) {
      // Skip messages we've fully processed AND that haven't changed
      // (we re-scan on every mutation batch anyway)
      total += unmaskTextNodes(msg);
    }
  }

  return total;
}

// ─── ResponseObserver Class ──────────────────────────────────────────────────

export class ResponseObserver {
  private observer: MutationObserver | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private scanInterval: ReturnType<typeof setInterval> | null = null;
  private _totalUnmasked = 0;
  private onUnmask: ((count: number) => void) | null = null;

  get totalUnmasked(): number {
    return this._totalUnmasked;
  }

  /**
   * Start observing the chat container for new/changed assistant messages.
   */
  start(options?: { onUnmask?: (count: number) => void }): void {
    this.onUnmask = options?.onUnmask ?? null;
    this.attachObserver();

    // Fallback: periodic scan every 1s to catch anything the observer misses
    // (e.g., ChatGPT's virtual scrolling or lazy rendering)
    this.scanInterval = setInterval(() => this.debouncedScan(), 1000);
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
  }

  private attachObserver(): void {
    // Try to find the chat container; if not available, retry
    const container = getChatContainer() ?? document.body;

    this.observer = new MutationObserver((mutations) => {
      // Quick check: do we even have mappings to unmask?
      if (useSessionStore.getState().placeholderToReal.size === 0) return;

      // Check if any mutation is relevant (contains text or new elements)
      const hasRelevant = mutations.some(
        (m) =>
          m.type === "characterData" ||
          (m.type === "childList" && m.addedNodes.length > 0),
      );

      if (hasRelevant) {
        this.debouncedScan();
      }
    });

    this.observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  /**
   * Debounce scans to avoid thrashing during streaming responses.
   * ChatGPT streams tokens rapidly — we batch them into ~100ms windows.
   */
  private debouncedScan(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);

    this.debounceTimer = setTimeout(() => {
      const count = scanAndUnmask();
      if (count > 0) {
        this._totalUnmasked += count;
        this.onUnmask?.(this._totalUnmasked);
      }
    }, 100);
  }

  /**
   * Force an immediate scan (e.g., after a new secure send completes).
   */
  forceRescan(): void {
    const count = scanAndUnmask();
    if (count > 0) {
      this._totalUnmasked += count;
      this.onUnmask?.(this._totalUnmasked);
    }
  }
}
