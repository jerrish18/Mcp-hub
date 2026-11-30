import { useState } from 'react';
import { ChevronDown, ChevronUp, Cpu, FolderCode, PlayCircle, Sparkles } from 'lucide-react';
import {
  CODING_ROLE_METADATA,
  formatContextWindowLabel,
  getModelById,
  getShortModelName,
  normalizeModelId,
  PROVIDER_INFO,
} from '../../config/models';
import { resolveCodingRoleModel } from '../../services/llm/codingOrchestrator';
import type {
  CodeOrchestrationMode,
  CodeOrchestrationSettings,
  CodingExecutionStyle,
  CodingRole,
  CodingSessionState,
  ModelConfig,
} from '../../types';

interface CodeOrchestrationBarProps {
  orchestration: CodeOrchestrationSettings;
  availableModels: ModelConfig[];
  activeModelId: string;
  codingSession?: CodingSessionState;
  workspaceOpen: boolean;
  onToggleWorkspace: () => void;
  onSetOrchestrationMode: (mode: CodeOrchestrationMode) => void;
  onSetExecutionStyle: (style: CodingExecutionStyle) => void;
  onChooseRole: (role: CodingRole) => void;
  onToggleAutoRun: () => void;
}

const ROLES: CodingRole[] = ['architect', 'coder', 'reviewer'];
const EXECUTION_STYLES: Array<{ id: CodingExecutionStyle; label: string; title: string }> = [
  { id: 'auto', label: 'Auto', title: 'Automatically choose Fast Path or Plan-First' },
  { id: 'fast', label: 'Fast', title: 'Skip plan pause on scoped quick changes' },
  { id: 'plan', label: 'Plan', title: 'Always inspect & plan before editing' },
];

function formatTokensCompact(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K`;
  return String(Math.round(tokens));
}

export function CodeOrchestrationBar({
  orchestration,
  availableModels,
  activeModelId,
  codingSession,
  workspaceOpen,
  onToggleWorkspace,
  onSetOrchestrationMode,
  onSetExecutionStyle,
  onChooseRole,
  onToggleAutoRun,
}: CodeOrchestrationBarProps) {
  const [rolesExpanded, setRolesExpanded] = useState(false);

  const usableModels = availableModels.filter((m) => m.id !== 'cloud-auto');
  const isSingle = orchestration.mode === 'single';
  const executionStyle: CodingExecutionStyle = orchestration.executionStyle ?? 'auto';

  const stats = codingSession?.contextStats ?? {
    estimatedTokens: 0,
    contextWindow: getModelById(activeModelId, availableModels).contextWindow || 128_000,
    ratio: 0,
    compacted: false,
  };
  const pct = Math.min(100, Math.round((stats.ratio || 0) * 100));

  const fileCount = Object.values(codingSession?.files ?? {}).filter(
    (f) => f.status !== 'deleted'
  ).length;
  const diffCount = Object.values(codingSession?.diffs ?? {}).filter(
    (d) => d.status === 'pending'
  ).length;

  return (
    <section
      aria-label="Code orchestration controls"
      data-testid="code-orchestration-bar"
      style={{
        backgroundColor: 'var(--m3-surface-container)',
        borderColor: 'var(--m3-outline)',
      }}
      className="shrink-0 border-b px-3 sm:px-5 py-1.5 space-y-1.5"
    >
      {/* Primary Row (single row on mobile, wraps cleanly on narrow desktop panes) */}
      <div className="flex items-center justify-between gap-2 flex-nowrap md:flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0 md:flex-wrap">
          <button
            type="button"
            data-testid="code-roles-expand-btn"
            aria-expanded={rolesExpanded}
            onClick={() => setRolesExpanded((v) => !v)}
            style={
              rolesExpanded
                ? {
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                    borderColor: 'var(--m3-primary)',
                  }
                : {
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }
            }
            className="lg:hidden min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Cpu className="w-4 h-4 shrink-0" />
            <span>{isSingle ? 'Single' : 'Roles'}</span>
            {rolesExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          <button
            type="button"
            data-testid="code-single-mode-btn"
            aria-pressed={isSingle}
            onClick={() => onSetOrchestrationMode(isSingle ? 'custom' : 'single')}
            style={
              isSingle
                ? {
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                    borderColor: 'var(--m3-primary)',
                  }
                : {
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }
            }
            className="hidden lg:inline-flex min-h-[44px] px-3 rounded-xl border text-xs font-semibold text-slate-800 dark:text-slate-100 items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{isSingle ? 'Single-Model' : 'Multi-Role'}</span>
          </button>

          <div
            role="radiogroup"
            aria-label="Coding execution style"
            data-testid="code-execution-style-group"
            style={{
              backgroundColor: 'var(--m3-surface)',
              borderColor: 'var(--m3-outline)',
            }}
            className="hidden md:inline-flex items-center rounded-xl border p-0.5 gap-0.5 shrink-0"
          >
            {EXECUTION_STYLES.map((item) => {
              const active = executionStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={item.title}
                  data-testid={`code-style-${item.id}`}
                  onClick={() => onSetExecutionStyle(item.id)}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--m3-primary-container)',
                          color: 'var(--m3-on-primary-container)',
                        }
                      : undefined
                  }
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    active ? '' : 'text-slate-600 dark:text-slate-300 hover:opacity-90'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="code-autorun-toggle"
            aria-pressed={orchestration.autoRun}
            onClick={onToggleAutoRun}
            style={
              orchestration.autoRun
                ? {
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                    borderColor: 'var(--m3-primary)',
                  }
                : {
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }
            }
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90"
          >
            <PlayCircle className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Auto</span>
            <span className="hidden sm:inline">Auto-Run</span>
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Unboxed Context Window Meter */}
          <div
            data-testid="code-context-meter"
            className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap"
            title="Estimated context window usage before automatic 75% compaction"
          >
            <span>
              {formatTokensCompact(stats.estimatedTokens)} / {formatTokensCompact(stats.contextWindow)}
            </span>
            <span aria-hidden="true">·</span>
            <span className={pct >= 75 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
              {pct}%
            </span>
            {stats.compacted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans font-semibold text-blue-700 dark:text-blue-300">
                  Compacted
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid="code-workspace-toggle-btn"
            aria-pressed={workspaceOpen}
            onClick={onToggleWorkspace}
            style={
              workspaceOpen
                ? {
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                    borderColor: 'var(--m3-primary)',
                  }
                : {
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }
            }
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90"
          >
            <FolderCode className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Workspace</span>
            <span className="sm:hidden">Files</span>
            <span className="font-mono tabular-nums opacity-75">
              {fileCount}f · {diffCount}d
            </span>
          </button>
        </div>
      </div>

      {/* Role Model Pickers (compact on lg+, toggled on mobile to keep mobile header single-row) */}
      <div
        className={`${rolesExpanded ? 'grid' : 'hidden lg:grid'} grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5`}
      >
        <div className="sm:col-span-3 md:hidden flex flex-wrap items-center justify-between gap-2 pb-1">
          <div
            role="radiogroup"
            aria-label="Mobile coding execution style"
            style={{
              backgroundColor: 'var(--m3-surface)',
              borderColor: 'var(--m3-outline)',
            }}
            className="inline-flex items-center rounded-xl border p-0.5 gap-0.5"
          >
            {EXECUTION_STYLES.map((item) => {
              const active = executionStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSetExecutionStyle(item.id)}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--m3-primary-container)',
                          color: 'var(--m3-on-primary-container)',
                        }
                      : undefined
                  }
                  className="min-h-[40px] px-3 rounded-lg text-xs font-semibold"
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {usableModels.length} models · Ctx {pct}%
          </span>
        </div>
        <div className="sm:col-span-3 lg:hidden flex items-center justify-between gap-2 pb-1">
          <button
            type="button"
            aria-pressed={isSingle}
            onClick={() => onSetOrchestrationMode(isSingle ? 'custom' : 'single')}
            style={
              isSingle
                ? {
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                    borderColor: 'var(--m3-primary)',
                  }
                : {
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }
            }
            className="min-h-[44px] px-3 rounded-xl border text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{isSingle ? 'Single-Model Mode Active' : 'Switch to Single-Model Mode'}</span>
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {usableModels.length} models · Ctx {pct}%
          </span>
        </div>

        {ROLES.map((role) => {
          const meta = CODING_ROLE_METADATA[role];
          const { model } = resolveCodingRoleModel(role, orchestration, availableModels, activeModelId);
          const assignment = orchestration.roles[role];
          const assigned = assignment && normalizeModelId(assignment) === model.id;

          return (
            <div key={role} className="flex min-w-0 flex-col gap-0.5">
              <span className="px-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {meta.label}
              </span>
              <button
                type="button"
                aria-label={`${meta.label} model: ${getShortModelName(model)}`}
                aria-haspopup="dialog"
                data-testid={`role-select-${role}`}
                disabled={isSingle}
                onClick={() => onChooseRole(role)}
                style={{
                  backgroundColor: 'var(--m3-surface)',
                  borderColor: 'var(--m3-outline)',
                }}
                className="flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs text-slate-900 dark:text-slate-100 disabled:opacity-70"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-semibold">{getShortModelName(model)}</span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-400">
                    {!isSingle && !assigned && 'Auto · '}
                    {PROVIDER_INFO[model.provider].name} · {formatContextWindowLabel(model.contextWindow)}
                    {!isSingle && assignment && !assigned && ' · Assigned model unavailable'}
                  </span>
                </span>
                {!isSingle && <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
