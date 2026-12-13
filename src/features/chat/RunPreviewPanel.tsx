import { CheckCircle2, ChevronRight, Clock, Eye, ListChecks, PlayCircle, Wrench, XCircle } from 'lucide-react';
import type { LiveRunProgressSummary } from '../../utils/chatUiHelpers';

interface RunPreviewPanelProps {
  isNewChat: boolean;
  liveProgress: LiveRunProgressSummary | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const EXAMPLE_RUN_STEPS = [
  {
    stage: 'Plan',
    title: 'Inspect files & map spec',
    detail: 'Reads workspace tree and tests before proposing changes',
    Icon: ListChecks,
  },
  {
    stage: 'Tool',
    title: 'Execute verified MCP action',
    detail: 'Write actions pause for explicit user approval',
    Icon: Wrench,
  },
  {
    stage: 'Result',
    title: 'Diff, trace & summary',
    detail: 'Shows exact tool duration and output checks',
    Icon: CheckCircle2,
  },
] as const;

export function RunPreviewPanel({
  isNewChat,
  liveProgress,
  collapsed,
  onToggleCollapse,
}: RunPreviewPanelProps) {
  // On New Chat, show the explicitly labeled angled-edge example run card on desktop (`lg+`)
  if (isNewChat) {
    return (
      <aside
        aria-label="Example workflow preview"
        data-testid="new-chat-example-preview"
        className="hidden lg:flex w-[300px] xl:w-[324px] shrink-0 flex-col justify-center pr-5 pl-2 py-6"
      >
        <div className="chat-preview-angled p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pr-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--hub-secondary)]">
              <Eye className="w-3.5 h-3.5" />
              <span>Example run</span>
            </span>
            <span className="text-[11px] font-medium text-[var(--hub-muted)]">
              Preview only
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-sm font-bold text-[var(--hub-ink)]">
              Plan → Tool → Result
            </h2>
            <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
              Illustrative workflow preview. Actual run progress appears here once you send a task.
            </p>
          </div>

          <ol className="space-y-3">
            {EXAMPLE_RUN_STEPS.map((step, index) => {
              const Icon = step.Icon;
              return (
                <li
                  key={step.stage}
                  style={{
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }}
                  className="rounded-xl border p-3 flex items-start gap-2.5"
                >
                  <span
                    style={{
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)',
                    }}
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--hub-muted)]">
                      <span>{index + 1}. {step.stage}</span>
                    </div>
                    <div className="text-xs font-semibold text-[var(--hub-ink)] mt-0.5">
                      {step.title}
                    </div>
                    <div className="text-[11px] text-[var(--hub-muted)] mt-0.5 leading-snug">
                      {step.detail}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </aside>
    );
  }

  // After sending: strictly show actual run progress only when real tool/plan/approval/trace data exists
  if (!liveProgress) return null;

  if (collapsed) {
    return (
      <div className="hidden lg:flex shrink-0 items-start pt-4 pr-3">
        <button
          type="button"
          data-testid="expand-live-run-panel"
          onClick={onToggleCollapse}
          style={{
            backgroundColor: 'var(--m3-surface-container)',
            borderColor: 'var(--m3-outline)',
          }}
          className="min-h-[40px] px-3 rounded-xl border text-xs font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1.5 hover:border-[var(--m3-primary)]"
        >
          <PlayCircle style={{ color: 'var(--m3-primary)' }} className="w-3.5 h-3.5" />
          <span>Run Progress</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Live run progress"
      data-testid="live-run-progress-panel"
      className="hidden lg:flex w-[300px] xl:w-[324px] shrink-0 flex-col justify-start pr-5 pl-2 py-4 overflow-y-auto"
    >
      <div className="chat-preview-angled p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 pr-4">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                liveProgress.isLive ? 'bg-cyan-400 animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <span className="text-xs font-bold text-[var(--hub-ink)] truncate">
              {liveProgress.headline}
            </span>
          </div>
          <button
            type="button"
            aria-label="Collapse run progress panel"
            onClick={onToggleCollapse}
            className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-2">
          {liveProgress.steps.map((step) => {
            const statusColor =
              step.status === 'done'
                ? 'text-emerald-500'
                : step.status === 'error'
                  ? 'text-rose-500'
                  : step.status === 'waiting'
                    ? 'text-amber-500'
                    : 'text-cyan-400';

            return (
              <li
                key={step.id}
                style={{
                  backgroundColor: 'var(--m3-surface)',
                  borderColor: 'var(--m3-outline)',
                }}
                className="rounded-xl border p-2.5 flex items-start gap-2"
              >
                <span className={`mt-0.5 shrink-0 ${statusColor}`}>
                  {step.status === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : step.status === 'error' ? (
                    <XCircle className="w-3.5 h-3.5" />
                  ) : step.status === 'waiting' ? (
                    <Clock className="w-3.5 h-3.5" />
                  ) : (
                    <PlayCircle className="w-3.5 h-3.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--hub-muted)]">
                    {step.stage}
                  </div>
                  <div className="text-xs font-semibold text-[var(--hub-ink)] truncate">
                    {step.label}
                  </div>
                  {step.detail && (
                    <div className="text-[11px] text-[var(--hub-muted)] truncate mt-0.5">
                      {step.detail}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}
