/**
 * SafePrompt — useResponseObserver Hook
 *
 * Manages the lifecycle of the ResponseObserver within React,
 * providing the total unmasked count for UI feedback.
 */
import { useEffect, useRef, useState, useCallback } from "react";
import { ResponseObserver } from "../services/ResponseObserver";
import { useSessionStore } from "../../core/SessionStore";

export function useResponseObserver() {
  const [totalUnmasked, setTotalUnmasked] = useState(0);
  const observerRef = useRef<ResponseObserver | null>(null);
  const enabled = useSessionStore((s) => s.enabled);
  const mappingCount = useSessionStore((s) => s.placeholderToReal.size);

  useEffect(() => {
    const observer = new ResponseObserver();
    observerRef.current = observer;

    observer.start({
      onUnmask: (count) => setTotalUnmasked(count),
    });

    return () => {
      observer.stop();
      observerRef.current = null;
    };
  }, []);

  // Force a rescan whenever new mappings are added
  useEffect(() => {
    if (mappingCount > 0) {
      // Small delay to let the AI response render
      const timer = setTimeout(() => {
        observerRef.current?.forceRescan();
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [mappingCount]);

  const forceRescan = useCallback(() => {
    observerRef.current?.forceRescan();
  }, []);

  return {
    totalUnmasked,
    forceRescan,
    observerActive: enabled && mappingCount > 0,
  };
}
