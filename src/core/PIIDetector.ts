/**
 * SafePrompt — PII Detection Engine (Hybrid: Regex + Heuristic)
 *
 * Layer 1: Regex-based detection for structured PII
 * Layer 2: Heuristic/keyword-proximity detection (extensible for NLP)
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export type PIIType =
  | "EMAIL"
  | "PHONE"
  | "CREDIT_CARD"
  | "API_KEY"
  | "IP_ADDRESS"
  | "SSN"
  | "ADDRESS";

export interface PIIMatch {
  /** The type of PII detected */
  type: PIIType;
  /** The original sensitive value */
  value: string;
  /** Start index in the source string */
  start: number;
  /** End index (exclusive) in the source string */
  end: number;
}

// ─── Regex Patterns (Layer 1) ────────────────────────────────────────────────

const PATTERNS: Record<string, { type: PIIType; regex: RegExp }> = {
  email: {
    type: "EMAIL",
    regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  },

  phone: {
    type: "PHONE",
    // Matches: +1-800-555-0199, (555) 123-4567, +44 20 7946 0958, 555.123.4567
    regex:
      /(?:\+?(\d{1,3})[-.\s]?)?(?:\((\d{1,4})\)|(\d{1,4}))[-.\s]?(\d{1,4})[-.\s]?(\d{1,9})(?:\s?(?:ext|x)\.?\s?(\d{1,5}))?/g,
  },

  creditCard: {
    type: "CREDIT_CARD",
    // Visa, MasterCard, Amex, Discover — with optional separators
    regex:
      /\b(?:4[0-9]{3}|5[1-5][0-9]{2}|3[47][0-9]{2}|6(?:011|5[0-9]{2}))[-\s]?[0-9]{4}[-\s]?[0-9]{4}[-\s]?[0-9]{3,4}\b/g,
  },

  apiKey: {
    type: "API_KEY",
    // Known prefixes: OpenAI sk-, GitHub ghp_/gho_/ghs_, AWS AKIA
    regex:
      /\b(?:sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{36,}|gho_[a-zA-Z0-9]{36,}|ghs_[a-zA-Z0-9]{36,}|AKIA[0-9A-Z]{16})\b/g,
  },

  apiKeyGeneric: {
    type: "API_KEY",
    // Generic high-entropy strings (32+ hex/base64 chars that look like keys)
    // Only matches when preceded by common key-like context words
    regex:
      /(?<=(?:key|token|secret|password|api[_-]?key|auth)\s*[:=]\s*["']?)[A-Za-z0-9+/=_-]{32,}(?=["']?\s)/gi,
  },

  ipAddress: {
    type: "IP_ADDRESS",
    // IPv4
    regex:
      /\b(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
  },

  ssn: {
    type: "SSN",
    regex: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
};

// ─── Heuristic Patterns (Layer 2) ────────────────────────────────────────────

interface HeuristicRule {
  type: PIIType;
  /** Keywords that signal proximity of this PII type */
  keywords: RegExp;
  /** The value pattern to look for near the keyword */
  valuePattern: RegExp;
  /** Max character distance between keyword and value */
  proximity: number;
}

const HEURISTIC_RULES: HeuristicRule[] = [
  {
    type: "SSN",
    keywords: /\b(?:ssn|social\s*security(?:\s*number)?|ss#)\b/i,
    valuePattern: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,
    proximity: 80,
  },
  {
    type: "ADDRESS",
    keywords:
      /\b(?:address|street|avenue|blvd|boulevard|apt|suite|zip\s*code)\b/i,
    // US-style street address: "123 Main St" or "456 Oak Avenue, Apt 7"
    valuePattern:
      /\b\d{1,6}\s+[A-Z][a-zA-Z\s]{2,30}(?:St|Ave|Blvd|Dr|Ln|Rd|Way|Ct|Pl|Cir|Boulevard|Avenue|Street|Drive|Lane|Road|Court|Place|Circle)\.?(?:\s*,?\s*(?:Apt|Suite|Unit|#)\s*\d{1,5})?\b/g,
    proximity: 120,
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Validate that a phone match actually looks like a phone number
 * (avoids matching plain short numbers like "42" or "2024").
 */
function isValidPhone(match: string): boolean {
  const digitsOnly = match.replace(/\D/g, "");
  // Must have 7-15 digits to be a plausible phone number
  return digitsOnly.length >= 7 && digitsOnly.length <= 15;
}

/**
 * Basic Luhn check for credit card numbers.
 */
function passesLuhn(cc: string): boolean {
  const digits = cc.replace(/\D/g, "");
  let sum = 0;
  let alternate = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }

  return sum % 10 === 0;
}

// ─── PIIDetector Class ───────────────────────────────────────────────────────

export class PIIDetector {
  private enabled = true;

  /** Toggle detection on/off */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Scan text and return all PII matches, sorted by position.
   */
  detect(text: string): PIIMatch[] {
    if (!this.enabled || !text.trim()) return [];

    const matches: PIIMatch[] = [];

    // Layer 1 — Regex patterns
    for (const [key, { type, regex }] of Object.entries(PATTERNS)) {
      // Reset lastIndex for global regex reuse
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;

      while ((m = regex.exec(text)) !== null) {
        const value = m[0];

        // Post-validation filters
        if (key === "phone" && !isValidPhone(value)) continue;
        if (key === "creditCard" && !passesLuhn(value)) continue;

        matches.push({
          type,
          value,
          start: m.index,
          end: m.index + value.length,
        });
      }
    }

    // Layer 2 — Heuristic / keyword proximity
    for (const rule of HEURISTIC_RULES) {
      const keywordMatch = rule.keywords.exec(text);
      if (!keywordMatch) continue;

      const keywordEnd = keywordMatch.index + keywordMatch[0].length;

      // Search within the proximity window after the keyword
      const searchStart = Math.max(0, keywordMatch.index - rule.proximity);
      const searchEnd = Math.min(text.length, keywordEnd + rule.proximity);
      const window = text.slice(searchStart, searchEnd);

      rule.valuePattern.lastIndex = 0;
      let vm: RegExpExecArray | null;

      while ((vm = rule.valuePattern.exec(window)) !== null) {
        const absoluteStart = searchStart + vm.index;
        const value = vm[0];

        // Avoid duplicating something already found by Layer 1
        const isDuplicate = matches.some(
          (existing) =>
            existing.start === absoluteStart &&
            existing.end === absoluteStart + value.length,
        );
        if (isDuplicate) continue;

        matches.push({
          type: rule.type,
          value,
          start: absoluteStart,
          end: absoluteStart + value.length,
        });
      }
    }

    // Sort by position (earliest first) for consistent replacement
    return matches.sort((a, b) => a.start - b.start);
  }

  /**
   * Mask all detected PII in the text, returning masked text + the mapping.
   * Processes matches in reverse order to preserve indices.
   *
   * @param counters - running counters per type so IDs are globally unique per session
   */
  mask(
    text: string,
    counters: Map<PIIType, number>,
  ): { masked: string; newMappings: Map<string, string> } {
    const matches = this.detect(text);
    const newMappings = new Map<string, string>();

    if (matches.length === 0) {
      return { masked: text, newMappings };
    }

    // Process in reverse so earlier indices remain valid
    let masked = text;
    for (let i = matches.length - 1; i >= 0; i--) {
      const match = matches[i];
      const count = (counters.get(match.type) ?? 0) + 1;
      counters.set(match.type, count);

      const placeholder = `[${match.type}_${count}]`;
      newMappings.set(placeholder, match.value);

      masked =
        masked.slice(0, match.start) + placeholder + masked.slice(match.end);
    }

    return { masked, newMappings };
  }
}

/** Singleton instance for the extension */
export const piiDetector = new PIIDetector();
