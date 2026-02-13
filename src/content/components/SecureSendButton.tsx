/**
 * SafePrompt — Secure Send Button
 *
 * A portal-rendered button that positions itself near the ChatGPT send button.
 * When clicked, it runs the Secure Send flow (mask PII → inject → send).
 *
 * Renders into the main document (outside Shadow DOM) so it can sit
 * adjacent to ChatGPT's native send button.
 */
import { useEffect, useState, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useInterceptor } from "../hooks/useInterceptor";
import { useSessionStore } from "../../core";
import { piiDetector } from "../../core/PIIDetector";
import { getPromptText } from "../services/Interceptor";

const BUTTON_ID = "safeprompt-secure-send";

export default function SecureSendButton() {
  const { sendButtonReady, textareaReady, secureSend } = useInterceptor();
  const enabled = useSessionStore((s) => s.enabled);
  const [piiCount, setPiiCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const portalContainer = useRef<HTMLDivElement | null>(null);

  // Create a portal container in the main document (not shadow DOM)
  useEffect(() => {
    let el = document.getElementById(BUTTON_ID) as HTMLDivElement | null;
    if (!el) {
      el = document.createElement("div");
      el.id = BUTTON_ID;
      el.style.cssText = "position:absolute;z-index:2147483646;pointer-events:none;";
      document.body.appendChild(el);
    }
    portalContainer.current = el;
    return () => {
      el?.remove();
      portalContainer.current = null;
    };
  }, []);

  // Poll the textarea for live PII count (lightweight — runs on requestAnimationFrame)
  useEffect(() => {
    if (!textareaReady || !enabled) {
      setPiiCount(0);
      return;
    }

    let raf: number;
    let lastText = "";

    const poll = () => {
      const text = getPromptText();
      if (text !== lastText) {
        lastText = text;
        const matches = piiDetector.detect(text);
        setPiiCount(matches.length);
      }
      raf = requestAnimationFrame(poll);
    };

    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [textareaReady, enabled]);

  // Position the button next to ChatGPT's send button
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!sendButtonReady) return;

    const updatePosition = () => {
      const nativeSend = document.querySelector<HTMLElement>(
        '[data-testid="send-button"], button[aria-label="Send prompt"]',
      );
      if (!nativeSend) {
        setPosition(null);
        return;
      }
      const rect = nativeSend.getBoundingClientRect();
      setPosition({
        top: rect.top,
        left: rect.left - 44, // 44px to the left of native button
      });
    };

    updatePosition();
    const interval = setInterval(updatePosition, 300);
    return () => clearInterval(interval);
  }, [sendButtonReady]);

  const handleClick = useCallback(() => {
    const result = secureSend();
    if (result.itemsMasked > 0) {
      setFlash(true);
      setTimeout(() => setFlash(false), 600);
    }
  }, [secureSend]);

  // Don't render if essential elements aren't available or no PII detected
  if (!portalContainer.current || !position || !enabled || piiCount === 0) {
    return null;
  }

  return createPortal(
    <div
      style={{
        position: "fixed",
        top: position.top,
        left: position.left,
        pointerEvents: "auto",
      }}
    >
      <button
        onClick={handleClick}
        title={`Secure Send — ${piiCount} PII item${piiCount !== 1 ? "s" : ""} detected`}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 36,
          height: 36,
          borderRadius: "50%",
          border: "none",
          cursor: "pointer",
          fontSize: 16,
          background: flash
            ? "linear-gradient(135deg, #22c55e, #16a34a)"
            : "linear-gradient(135deg, #6366f1, #a855f7)",
          color: "white",
          boxShadow: flash
            ? "0 0 12px rgba(34,197,94,0.6)"
            : "0 2px 8px rgba(99,102,241,0.4)",
          transition: "all 0.2s ease",
          position: "relative",
          fontFamily: "system-ui, sans-serif",
        }}
        onMouseEnter={(e) => {
          (e.target as HTMLElement).style.transform = "scale(1.1)";
        }}
        onMouseLeave={(e) => {
          (e.target as HTMLElement).style.transform = "scale(1)";
        }}
      >
        🛡️
        {/* PII count badge */}
        <span
          style={{
            position: "absolute",
            top: -4,
            right: -4,
            background: "#ef4444",
            color: "white",
            fontSize: 9,
            fontWeight: 700,
            borderRadius: 9999,
            minWidth: 16,
            height: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 3px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
          }}
        >
          {piiCount}
        </span>
      </button>
    </div>,
    portalContainer.current,
  );
}
