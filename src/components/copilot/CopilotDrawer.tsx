"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, Check, Loader2, SlidersHorizontal, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { CompanionMessage, CopilotEditProposal, Trip } from "@/types/trip";

interface CopilotDrawerProps {
  open: boolean;
  trip: Trip;
  dayIndex: number;
  onClose: () => void;
  onApply: (proposal: CopilotEditProposal) => void;
}

export function CopilotDrawer({
  open,
  trip,
  dayIndex,
  onClose,
  onApply,
}: CopilotDrawerProps) {
  const [instruction, setInstruction] = useState("");
  const [loading, setLoading] = useState(false);
  const [proposal, setProposal] = useState<CopilotEditProposal | null>(null);
  const [history, setHistory] = useState<CompanionMessage[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeDay = trip.days.find((d) => d.dayIndex === dayIndex) ?? trip.days[0];
  const sampleStop = activeDay?.stops[0]?.name;

  const quickEdits = [
    trip.daysCount >= 2 && sampleStop
      ? `Move "${sampleStop}" to ${dayIndex < trip.daysCount ? `Day ${dayIndex + 1} afternoon` : "Day 1 afternoon"}`
      : "Shift today's schedule 2 hours later",
    "Shift today's schedule 2 hours later",
    "Swap an outdoor stop for something indoors",
    "Add one famous cafe from bonus picks",
    trip.daysCount >= 2 ? `Swap Day ${dayIndex} with Day ${dayIndex === 1 ? 2 : 1}` : "Slow down the pace",
  ];

  async function requestEdit(promptText: string) {
    const clean = promptText.trim();
    if (clean.length < 3) return;
    setLoading(true);
    setError(null);
    setProposal(null);
    try {
      const res = await fetch("/api/trips/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trip, dayIndex, instruction: clean, history }),
      });
      const data = (await res.json()) as { proposal?: CopilotEditProposal; error?: string };
      if (!res.ok || !data.proposal) {
        setError(data.error || "Could not draft an edit proposal.");
      } else {
        setProposal(data.proposal);
        setHistory((prev) => [
          ...prev.slice(-6),
          { role: "user", content: clean },
          { role: "assistant", content: data.proposal!.summary },
        ]);
      }
    } catch {
      setError("Network error while drafting edit.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/30 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-[460px] flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-brand" />
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Trip Companion</h3>
              <p className="text-[11.5px] text-ink-muted">
                Viewing Day {dayIndex} · shifts across all {trip.daysCount} days
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 calm-scroll">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Quick companion moves
            </p>
            <div className="flex flex-col gap-1.5">
              {quickEdits.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setInstruction(q);
                    void requestEdit(q);
                  }}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-border bg-canvas px-3 py-2 text-left text-[12.5px] font-medium text-ink hover:border-brand/50 hover:bg-brand-soft/40 disabled:opacity-60 transition"
                >
                  <span className="truncate">{q}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                </button>
              ))}
            </div>
          </div>

          {history.length > 0 && (
            <div className="space-y-1.5 rounded-[var(--radius-input)] border border-border/70 bg-canvas p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Recent context
              </p>
              {history.slice(-4).map((m, i) => (
                <p
                  key={i}
                  className={
                    m.role === "user"
                      ? "text-[12px] text-ink"
                      : "pl-2 text-[11.5px] text-ink-muted border-l-2 border-brand/40"
                  }
                >
                  {m.content}
                </p>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void requestEdit(instruction);
            }}
            className="space-y-2.5"
          >
            <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Tell your companion what to shift
            </label>
            <textarea
              rows={3}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder='e.g. "I do not want to do this temple today, move it to tomorrow afternoon"'
              className="w-full rounded-[var(--radius-input)] border border-border bg-canvas p-3 text-[13.5px] text-ink focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
            <button
              type="submit"
              disabled={loading || instruction.trim().length < 3}
              className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius-input)] bg-ink px-4 py-2.5 text-[13.5px] font-medium text-white hover:bg-ink/90 disabled:opacity-60 transition"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{loading ? "Computing atomic diff…" : "Preview changes"}</span>
            </button>
          </form>

          {error && (
            <p className="rounded-[var(--radius-input)] border border-accent/25 bg-accent-soft px-3 py-2 text-[12.5px] text-accent">
              {error}
            </p>
          )}

          {proposal && (
            <div className="space-y-3 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/40 p-4">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-brand">
                  Proposed diff · {proposal.source} · {proposal.actions.length} action
                  {proposal.actions.length === 1 ? "" : "s"}
                </p>
                <h4 className="mt-0.5 text-[14.5px] font-semibold text-ink">
                  {proposal.summary}
                </h4>
              </div>
              <p className="text-[12.5px] leading-relaxed text-ink-secondary">
                {proposal.reason}
              </p>

              {proposal.budgetDelta && (
                <p className="rounded-[6px] bg-surface px-2.5 py-1.5 font-mono text-[11.5px] text-ink-secondary">
                  Est. spend: {formatCurrency(proposal.budgetDelta.before, trip.localCurrency)} →{" "}
                  <strong className="text-ink">
                    {formatCurrency(proposal.budgetDelta.after, trip.localCurrency)}
                  </strong>
                </p>
              )}

              {proposal.updatedDailyBudget && (
                <p className="rounded-[6px] bg-surface px-2.5 py-1.5 font-mono text-[11.5px] text-ink-secondary">
                  Daily target:{" "}
                  <strong className="text-ink">
                    {formatCurrency(proposal.updatedDailyBudget, trip.localCurrency)}/day
                  </strong>
                </p>
              )}

              {/* Multi-day diffs */}
              <div className="space-y-3">
                {proposal.diffs.map((diff) => (
                  <div key={diff.dayIndex} className="space-y-1.5">
                    <p className="font-mono text-[11px] font-semibold text-ink">
                      Day {diff.dayIndex}
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                      <div className="rounded-[8px] border border-border bg-surface p-2">
                        <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                          Before ({diff.beforeStops.length})
                        </p>
                        <ul className="space-y-0.5 text-ink-secondary">
                          {diff.beforeStops.map((s) => (
                            <li key={s.id} className="truncate">
                              {s.startTime} · {s.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-[8px] border border-brand/35 bg-surface p-2">
                        <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-brand">
                          After ({diff.afterStops.length})
                        </p>
                        <ul className="space-y-0.5 font-medium text-ink">
                          {diff.afterStops.map((s) => (
                            <li key={s.id} className="truncate">
                              {s.startTime} · {s.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {proposal.warnings.length > 0 && (
                <div className="space-y-1 rounded-[8px] border border-warning/30 bg-warning-soft px-3 py-2 text-[11.5px] text-warning">
                  {proposal.warnings.map((w) => (
                    <p key={w} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onApply(proposal);
                    setProposal(null);
                    setInstruction("");
                    onClose();
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-input)] bg-brand px-3 py-2 text-[13px] font-semibold text-white hover:bg-brand-hover transition"
                >
                  <Check className="h-4 w-4" />
                  Apply changes
                </button>
                <button
                  type="button"
                  onClick={() => setProposal(null)}
                  className="rounded-[var(--radius-input)] border border-border bg-surface px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink transition"
                >
                  Discard
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
