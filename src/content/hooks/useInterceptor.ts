/**
 * SafePrompt — useInterceptor Hook
 *
 * Manages the lifecycle of the DOM watcher, Enter key intercept,
 * and provides the secureSend function to React components.
 */
import { useEffect, useState, useCallback, useRef } from "react";
import {
  DOMWatcher,
  secureSend,
  attachEnterIntercept,
  isTextareaAvailable,
  isSendButtonAvailable,
} from "../services/Interceptor";
import type { SecureSendResult } from "../services/Interceptor";
import { useSessionStore } from "../../core/SessionStore";

interface InterceptorState {
  /** Whether the ChatGPT textarea is currently in the DOM */
  textareaReady: boolean;
  /** Whether the ChatGPT send button is currently in the DOM */
  sendButtonReady: boolean;
  /** Last send result (for toast/feedback) */
  lastResult: SecureSendResult | null;
}

export function useInterceptor() {
  const [state, setState] = useState<InterceptorState>({
    textareaReady: isTextareaAvailable(),
    sendButtonReady: isSendButtonAvailable(),
    lastResult: null,
  });

  const enabledRef = useRef(true);

  // Keep the ref in sync with the store
  const enabled = useSessionStore((s) => s.enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  // Start DOM watcher + Enter key intercept
  useEffect(() => {
    const watcher = new DOMWatcher();
    watcher.start({
      onTextareaReady: () =>
        setState((prev) => (prev.textareaReady ? prev : { ...prev, textareaReady: true })),
      onSendButtonReady: () =>
        setState((prev) => (prev.sendButtonReady ? prev : { ...prev, sendButtonReady: true })),
    });

    const detachEnter = attachEnterIntercept(() => enabledRef.current);

    return () => {
      watcher.stop();
      detachEnter();
    };
  }, []);

  // Expose secureSend wrapped with result tracking
  const handleSecureSend = useCallback(() => {
    const result = secureSend();
    setState((prev) => ({ ...prev, lastResult: result }));
    return result;
  }, []);

  return {
    ...state,
    secureSend: handleSecureSend,
  };
}
