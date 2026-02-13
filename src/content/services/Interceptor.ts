/**
 * SafePrompt — ChatGPT DOM Interceptor
 *
 * Handles:
 * 1. Finding the ChatGPT textarea and send button
 * 2. "Secure Send" flow: grab text → mask PII → inject masked text → click real send
 * 3. Observing DOM changes (ChatGPT is a SPA, elements come and go)
 *
 * This is a vanilla-JS service (no React) consumed by React components via hooks.
 */

import { piiDetector } from "../../core/PIIDetector";
import { useSessionStore } from "../../core/SessionStore";

// ─── DOM Selectors ───────────────────────────────────────────────────────────
// ChatGPT's DOM changes frequently. We keep selectors centralized and ordered
// by specificity so we can quickly update if their markup changes.

const SELECTORS = {
  /** The contenteditable prompt area (ProseMirror) */
  textarea: [
    "#prompt-textarea",
    '[contenteditable="true"][id="prompt-textarea"]',
    "div.ProseMirror[contenteditable]",
  ],

  /** The native send button */
  sendButton: [
    '[data-testid="send-button"]',
    'button[aria-label="Send prompt"]',
    'form button[data-testid="send-button"]',
  ],

  /** The form wrapping textarea + send */
  form: ["form.w-full", "form"],

  /** The conversation turn container (for response observer — Step 5) */
  chatContainer: [
    '[class*="react-scroll-to-bottom"]',
    "main .flex.flex-col",
    'main [role="presentation"]',
  ],
} as const;

/**
 * Try each selector in order, return the first match or null.
 */
function query(group: readonly string[]): HTMLElement | null {
  for (const sel of group) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) return el;
  }
  return null;
}

// ─── Textarea Helpers ────────────────────────────────────────────────────────

/**
 * Read text from the ChatGPT prompt area.
 * ChatGPT uses a ProseMirror contenteditable div, not a <textarea>.
 */
export function getPromptText(): string {
  const el = query(SELECTORS.textarea);
  if (!el) return "";

  // ProseMirror stores text in <p> tags; innerText handles newlines correctly
  return el.innerText.trim();
}

/**
 * Set text in the ChatGPT prompt area.
 * We must dispatch proper input events so ProseMirror/React picks up the change.
 */
export function setPromptText(text: string): void {
  const el = query(SELECTORS.textarea);
  if (!el) return;

  // Clear existing content
  el.innerHTML = "";

  // Split by newlines and create <p> elements (ProseMirror format)
  const lines = text.split("\n");
  for (const line of lines) {
    const p = document.createElement("p");
    if (line === "") {
      p.innerHTML = "<br>";
    } else {
      p.textContent = line;
    }
    el.appendChild(p);
  }

  // Dispatch events so React/ProseMirror reacts
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Click the native ChatGPT send button.
 */
export function clickSendButton(): boolean {
  const btn = query(SELECTORS.sendButton);
  if (!btn) return false;

  // ChatGPT may disable the button briefly; wait for it
  if (btn.hasAttribute("disabled")) {
    setTimeout(() => btn.click(), 100);
  } else {
    btn.click();
  }
  return true;
}

// ─── Secure Send Flow ────────────────────────────────────────────────────────

export interface SecureSendResult {
  success: boolean;
  originalText: string;
  maskedText: string;
  itemsMasked: number;
  error?: string;
}

/**
 * The main "Secure Send" pipeline:
 * 1. Grab prompt text
 * 2. Detect & mask PII
 * 3. Store mappings in session
 * 4. Inject masked text back into textarea
 * 5. Programmatically click send
 */
export function secureSend(): SecureSendResult {
  const store = useSessionStore.getState();

  // If masking is disabled, just click send normally
  if (!store.enabled) {
    clickSendButton();
    return {
      success: true,
      originalText: "",
      maskedText: "",
      itemsMasked: 0,
    };
  }

  const originalText = getPromptText();

  if (!originalText) {
    return {
      success: false,
      originalText: "",
      maskedText: "",
      itemsMasked: 0,
      error: "No text in prompt",
    };
  }

  // Run the PII detection + masking
  const counters = new Map(store.counters);
  const { masked, newMappings } = piiDetector.mask(originalText, counters);

  // Store the new mappings
  if (newMappings.size > 0) {
    useSessionStore.setState({ counters });
    store.addMappings(newMappings);
  }

  // Inject masked text into the textarea
  setPromptText(masked);

  // Brief delay to let ProseMirror process the DOM change, then click send
  setTimeout(() => {
    clickSendButton();
  }, 50);

  return {
    success: true,
    originalText,
    maskedText: masked,
    itemsMasked: newMappings.size,
  };
}

// ─── DOM Availability Watcher ────────────────────────────────────────────────
// ChatGPT is a SPA — the textarea doesn't exist on first load and may be
// destroyed/recreated on navigation. We use a MutationObserver to detect when
// key elements become available.

type ElementCallback = (el: HTMLElement) => void;

export class DOMWatcher {
  private observer: MutationObserver | null = null;
  private onTextareaReady: ElementCallback | null = null;
  private onSendButtonReady: ElementCallback | null = null;
  private polling: ReturnType<typeof setInterval> | null = null;

  /**
   * Start watching for the ChatGPT textarea and send button.
   */
  start(callbacks: {
    onTextareaReady?: ElementCallback;
    onSendButtonReady?: ElementCallback;
  }): void {
    this.onTextareaReady = callbacks.onTextareaReady ?? null;
    this.onSendButtonReady = callbacks.onSendButtonReady ?? null;

    // Immediate check
    this.check();

    // Poll every 500ms as a fallback (MutationObserver can miss SPA transitions)
    this.polling = setInterval(() => this.check(), 500);

    // Also observe DOM mutations for quicker detection
    this.observer = new MutationObserver(() => this.check());
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.polling) {
      clearInterval(this.polling);
      this.polling = null;
    }
  }

  private check(): void {
    if (this.onTextareaReady) {
      const textarea = query(SELECTORS.textarea);
      if (textarea) {
        this.onTextareaReady(textarea);
      }
    }
    if (this.onSendButtonReady) {
      const sendBtn = query(SELECTORS.sendButton);
      if (sendBtn) {
        this.onSendButtonReady(sendBtn);
      }
    }
  }
}

// ─── Keyboard Intercept ──────────────────────────────────────────────────────
// Optionally intercept Enter key on the textarea to trigger Secure Send
// instead of the native send.

export function attachEnterIntercept(enabled: () => boolean): () => void {
  const handler = (e: KeyboardEvent) => {
    // Only intercept Enter without Shift (Shift+Enter = newline in ChatGPT)
    if (e.key !== "Enter" || e.shiftKey) return;

    // Only act if the target is the ChatGPT textarea
    const textarea = query(SELECTORS.textarea);
    if (!textarea || !textarea.contains(e.target as Node)) return;

    // Only intercept when masking is enabled
    if (!enabled()) return;

    // Check if there's actually PII to mask
    const text = getPromptText();
    const matches = piiDetector.detect(text);
    if (matches.length === 0) return; // Let native send handle it

    // Intercept!
    e.preventDefault();
    e.stopPropagation();
    secureSend();
  };

  // Use capture phase to beat ChatGPT's own listeners
  document.addEventListener("keydown", handler, true);

  return () => document.removeEventListener("keydown", handler, true);
}

// ─── Exports for querying DOM state ──────────────────────────────────────────

export function isTextareaAvailable(): boolean {
  return query(SELECTORS.textarea) !== null;
}

export function isSendButtonAvailable(): boolean {
  return query(SELECTORS.sendButton) !== null;
}

export function getChatContainer(): HTMLElement | null {
  return query(SELECTORS.chatContainer);
}
