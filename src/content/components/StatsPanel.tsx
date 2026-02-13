/**
 * SafePrompt — Stats Panel
 *
 * Glassmorphism card showing session stats, enable/disable toggle,
 * and a clear-session button. Rendered inside the FloatingWidget.
 */
import { useSessionStore } from "../../core";
import type { PIIStats } from "../../core";
import { useResponseObserver } from "../hooks/useResponseObserver";

const STAT_LABELS: { key: keyof PIIStats; icon: string; label: string }[] = [
  { key: "EMAIL", icon: "✉️", label: "Emails" },
  { key: "PHONE", icon: "📞", label: "Phone Numbers" },
  { key: "CREDIT_CARD", icon: "💳", label: "Credit Cards" },
  { key: "API_KEY", icon: "🔑", label: "API Keys" },
  { key: "IP_ADDRESS", icon: "🌐", label: "IP Addresses" },
  { key: "SSN", icon: "🆔", label: "SSNs" },
  { key: "ADDRESS", icon: "📍", label: "Addresses" },
];

interface StatsPanelProps {
  onClose: () => void;
}

export default function StatsPanel({ onClose }: StatsPanelProps) {
  const stats = useSessionStore((s) => s.stats);
  const enabled = useSessionStore((s) => s.enabled);
  const setEnabled = useSessionStore((s) => s.setEnabled);
  const clearSession = useSessionStore((s) => s.clearSession);
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const { totalUnmasked } = useResponseObserver();

  const activeStats = STAT_LABELS.filter((s) => stats[s.key] > 0);

  return (
    <div className="w-72 rounded-2xl border border-white/10 bg-gray-900/80 p-4 shadow-2xl backdrop-blur-xl">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">🛡️</span>
          <h3 className="text-sm font-semibold text-white">SafePrompt</h3>
        </div>
        <button
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Close panel"
        >
          ✕
        </button>
      </div>

      {/* Toggle */}
      <div className="mb-3 flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
        <span className="text-xs text-gray-300">PII Masking</span>
        <button
          role="switch"
          aria-checked={enabled}
          onClick={() => setEnabled(!enabled)}
          className={`
            relative h-6 w-11 rounded-full transition-colors duration-200
            ${enabled ? "bg-indigo-500" : "bg-gray-600"}
          `}
        >
          <span
            className={`
              absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm
              transition-transform duration-200
              ${enabled ? "translate-x-5" : "translate-x-0"}
            `}
          />
        </button>
      </div>

      {/* Stats */}
      <div className="mb-3 space-y-1">
        {total === 0 ? (
          <div className="rounded-xl bg-white/5 px-3 py-4 text-center">
            <p className="text-xs text-gray-400">No PII detected yet.</p>
            <p className="mt-1 text-[10px] text-gray-500">
              Start typing in the ChatGPT prompt to see detections.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-2 rounded-xl bg-indigo-500/10 px-3 py-2 text-center">
              <span className="text-lg font-bold text-indigo-400">{total}</span>
              <span className="ml-1 text-xs text-indigo-300">
                item{total !== 1 ? "s" : ""} protected
              </span>
            </div>
            {activeStats.map(({ key, icon, label }) => (
              <div
                key={key}
                className="flex items-center justify-between rounded-lg px-3 py-1.5 transition-colors hover:bg-white/5"
              >
                <span className="flex items-center gap-2 text-xs text-gray-300">
                  <span>{icon}</span>
                  {label}
                </span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-white">
                  {stats[key]}
                </span>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Round-trip indicator */}
      {totalUnmasked > 0 && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2">
          <span className="text-xs">🔄</span>
          <span className="text-xs text-emerald-400">
            {totalUnmasked} item{totalUnmasked !== 1 ? "s" : ""} unmasked in responses
          </span>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-white/5 pt-2">
        <span className="text-[10px] text-gray-500">Session-only · no data stored</span>
        {total > 0 && (
          <button
            onClick={clearSession}
            className="rounded-lg px-2 py-1 text-[10px] text-red-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
