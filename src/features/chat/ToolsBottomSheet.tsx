import { BookOpen, Check, Globe, Server, ShieldCheck, Sparkles, Upload, Wrench } from 'lucide-react';
import type { KnowledgeSourceMode, McpServerConfig } from '../../types';
import { BottomSheet } from '../../ui/BottomSheet';

interface ToolsBottomSheetProps {
  open: boolean;
  onClose: () => void;
  servers: McpServerConfig[];
  activeToolsCount: number;
  activeKnowledgeSource: KnowledgeSourceMode;
  confirmBeforeWrite: boolean;
  supportsWebSearch: boolean;
  onToggleServer: (serverId: string) => void;
  onSelectKnowledgeSource: (source: KnowledgeSourceMode) => void;
  onToggleConfirmBeforeWrite: (next: boolean) => void;
}

const SOURCE_OPTIONS: Array<{
  id: KnowledgeSourceMode;
  label: string;
  hint: string;
  Icon: typeof Sparkles;
}> = [
  { id: 'auto', label: 'Auto', hint: 'Balanced context selection', Icon: Sparkles },
  { id: 'uploaded', label: 'Uploaded Files', hint: 'Prioritize attached documents', Icon: Upload },
  { id: 'web', label: 'Web Search', hint: 'Google Search grounding (Gemini routes)', Icon: Globe },
  { id: 'general', label: 'AI Knowledge', hint: 'Model knowledge without extra grounding', Icon: BookOpen },
];

export function ToolsBottomSheet({
  open,
  onClose,
  servers,
  activeToolsCount,
  activeKnowledgeSource,
  confirmBeforeWrite,
  supportsWebSearch,
  onToggleServer,
  onSelectKnowledgeSource,
  onToggleConfirmBeforeWrite,
}: ToolsBottomSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="MCP Tools & Grounding"
      subtitle={`${activeToolsCount} active tool${activeToolsCount === 1 ? '' : 's'} available for tool-enabled runs`}
    >
      <div className="space-y-5">
        <section className="space-y-2" aria-label="Connected MCP servers">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--hub-muted)]">
              MCP Servers
            </h3>
            <span className="text-xs font-mono text-[var(--hub-muted)]">
              {servers.filter((s) => s.enabled && s.status === 'connected').length}/{servers.length} connected
            </span>
          </div>

          <div className="space-y-2">
            {servers.map((server) => {
              const connected = server.status === 'connected';
              const toolCount = server.tools.filter((t) => !server.disabledTools?.includes(t.name)).length;
              return (
                <div
                  key={server.id}
                  style={{
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: server.enabled && connected ? 'var(--m3-primary)' : 'var(--m3-outline)',
                  }}
                  className="rounded-xl border p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      style={{
                        backgroundColor: 'var(--m3-surface-container-high)',
                        color: connected ? 'var(--m3-primary)' : 'var(--hub-muted)',
                      }}
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    >
                      <Server className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--hub-ink)] truncate">
                        {server.name}
                      </div>
                      <div className="text-xs text-[var(--hub-muted)] flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            connected ? 'bg-emerald-500' : 'bg-slate-500'
                          }`}
                        />
                        <span>{connected ? `${toolCount} tools ready` : server.status}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={server.enabled}
                    data-testid={`tools-sheet-server-${server.id}`}
                    onClick={() => onToggleServer(server.id)}
                    style={
                      server.enabled
                        ? {
                            backgroundColor: 'var(--m3-primary-container)',
                            color: 'var(--m3-on-primary-container)',
                            borderColor: 'var(--m3-primary)',
                          }
                        : {
                            backgroundColor: 'var(--m3-surface-container)',
                            borderColor: 'var(--m3-outline)',
                          }
                    }
                    className="min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold shrink-0"
                  >
                    {server.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-2" aria-label="Knowledge source">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--hub-muted)] px-1">
            Knowledge Source
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SOURCE_OPTIONS.map(({ id, label, hint, Icon }) => {
              const selected = activeKnowledgeSource === id;
              const disabledNote = id === 'web' && !supportsWebSearch;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`tools-sheet-source-${id}`}
                  aria-pressed={selected}
                  onClick={() => onSelectKnowledgeSource(id)}
                  style={
                    selected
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
                  className="min-h-[52px] px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 text-[var(--hub-ink)]"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{label}</div>
                      <div className="text-[11px] opacity-80 leading-snug">
                        {disabledNote ? 'Switch to a Gemini model for live web grounding' : hint}
                      </div>
                    </div>
                  </div>
                  {selected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>

        <section
          style={{
            backgroundColor: 'var(--m3-surface)',
            borderColor: 'var(--m3-outline)',
          }}
          className="rounded-xl border p-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck style={{ color: 'var(--m3-primary)' }} className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1.5">
                <span>Confirm before write tools</span>
              </div>
              <p className="text-[11px] text-[var(--hub-muted)]">
                Pause and ask approval before mutating files, notes, or external state.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={confirmBeforeWrite}
            onClick={() => onToggleConfirmBeforeWrite(!confirmBeforeWrite)}
            style={
              confirmBeforeWrite
                ? {
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                    borderColor: 'var(--m3-primary)',
                  }
                : {
                    backgroundColor: 'var(--m3-surface-container)',
                    borderColor: 'var(--m3-outline)',
                  }
            }
            className="min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold shrink-0 inline-flex items-center gap-1"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>{confirmBeforeWrite ? 'On' : 'Off'}</span>
          </button>
        </section>
      </div>
    </BottomSheet>
  );
}
