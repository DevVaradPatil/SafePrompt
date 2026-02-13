/**
 * SafePrompt — Floating Widget
 *
 * A draggable, collapsible shield icon that expands into a stats panel.
 * Glassmorphism aesthetic, dark-mode aware, stays on top of ChatGPT UI.
 */
import { useState, useRef, useCallback, useEffect } from "react";
import { useSessionStore } from "../../core";
import StatsPanel from "./StatsPanel.tsx";

export default function FloatingWidget() {
  const [expanded, setExpanded] = useState(false);

  // ── Drag logic ───────────────────────────────────────────────────────────
  const dragRef = useRef<HTMLDivElement>(null);
  const posRef = useRef({ x: 0, y: 0 }); // bottom-right offset from viewport
  const dragState = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ dragging: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  const [pos, setPos] = useState({ right: 24, bottom: 24 });

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      // Only drag from the shield bubble, not the panel
      if ((e.target as HTMLElement).closest("[data-panel]")) return;

      dragState.current = {
        dragging: true,
        startX: e.clientX,
        startY: e.clientY,
        originX: pos.right,
        originY: pos.bottom,
      };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [pos],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragState.current.dragging) return;
    const dx = dragState.current.startX - e.clientX;
    const dy = dragState.current.startY - e.clientY;

    const newRight = Math.max(0, Math.min(window.innerWidth - 60, dragState.current.originX + dx));
    const newBottom = Math.max(0, Math.min(window.innerHeight - 60, dragState.current.originY + dy));

    posRef.current = { x: newRight, y: newBottom };
    setPos({ right: newRight, bottom: newBottom });
  }, []);

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const wasDragging = dragState.current.dragging;
      const dx = Math.abs(e.clientX - dragState.current.startX);
      const dy = Math.abs(e.clientY - dragState.current.startY);
      dragState.current.dragging = false;

      // If it was a click (not a drag), toggle expanded
      if (wasDragging && dx < 4 && dy < 4) {
        setExpanded((prev) => !prev);
      }
    },
    [],
  );

  // ── Badge count ──────────────────────────────────────────────────────────
  const stats = useSessionStore((s) => s.stats);
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const enabled = useSessionStore((s) => s.enabled);

  // ── Keyboard shortcut (Alt+Shift+S to toggle) ───────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key === "S") {
        setExpanded((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div
      ref={dragRef}
      className="fixed z-[2147483647] select-none"
      style={{ right: pos.right, bottom: pos.bottom }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {/* Expanded Panel */}
      {expanded && (
        <div
          data-panel
          className="absolute bottom-16 right-0 mb-2 animate-in fade-in slide-in-from-bottom-2"
          onClick={(e) => e.stopPropagation()}
        >
          <StatsPanel onClose={() => setExpanded(false)} />
        </div>
      )}

      {/* Shield Bubble */}
      <div
        className={`
          relative flex h-12 w-12 items-center justify-center rounded-full
          shadow-lg cursor-grab active:cursor-grabbing
          text-white text-xl transition-all duration-200
          ${
            enabled
              ? "bg-gradient-to-br from-indigo-500 to-purple-600 hover:shadow-indigo-500/40 hover:shadow-xl"
              : "bg-gray-500 hover:bg-gray-400"
          }
        `}
        title="SafePrompt — Click to toggle panel · Drag to move"
      >
        🛡️
        {/* Badge */}
        {total > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow-sm">
            {total > 99 ? "99+" : total}
          </span>
        )}
        {/* Disabled indicator */}
        {!enabled && (
          <span className="absolute -bottom-0.5 -left-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-yellow-500 text-[8px]">
            ⏸
          </span>
        )}
      </div>
    </div>
  );
}
