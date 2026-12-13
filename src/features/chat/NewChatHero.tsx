import { Briefcase, Cpu, MessageCircle, SlidersHorizontal, Sparkles, Terminal } from 'lucide-react';
import type { ChatMode } from '../../types';
import {
  getSelectedNewChatShortcut,
  NEW_CHAT_SHORTCUTS,
  type NewChatShortcutId,
} from '../../utils/chatUiHelpers';

interface NewChatHeroProps {
  arcPlayKey: string;
  activeChatMode: ChatMode;
  activeModelShort: string;
  activeModelProvider: string;
  activeToolsCount: number;
  connectedServerCount: number;
  onSelectShortcut: (id: NewChatShortcutId) => void;
  onOpenModelPicker: () => void;
  onOpenToolsSheet: () => void;
}

const SHORTCUT_ICONS: Record<NewChatShortcutId, typeof MessageCircle> = {
  chat: MessageCircle,
  code: Terminal,
  tools: Briefcase,
};

export function NewChatHero({
  arcPlayKey,
  activeChatMode,
  activeModelShort,
  activeModelProvider,
  activeToolsCount,
  connectedServerCount,
  onSelectShortcut,
  onOpenModelPicker,
  onOpenToolsSheet,
}: NewChatHeroProps) {
  const selectedShortcut = getSelectedNewChatShortcut(activeChatMode);

  return (
    <div
      data-testid="new-chat-hero"
      className="chat-empty relative w-full max-w-2xl mx-auto px-2 sm:px-4 pt-4 pb-3 text-center flex flex-col items-center gap-4"
    >
      {/* Focal Headline + Single Indigo-to-Cyan Framing Arc */}
      <div className="relative w-full flex flex-col items-center pt-2 pb-1">
        <svg
          key={arcPlayKey}
          aria-hidden="true"
          viewBox="0 0 560 92"
          className="pointer-events-none w-[min(96%,520px)] h-[56px] sm:h-[68px] -mb-4 sm:-mb-5 select-none"
          fill="none"
        >
          <defs>
            <linearGradient id="mcpHubHeroArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6366F1" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <path
            d="M 28 78 Q 280 -24 532 78"
            stroke="url(#mcpHubHeroArcGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            className="chat-arc-stroke"
          />
        </svg>

        <h1 className="relative z-10 font-display text-2xl sm:text-4xl font-bold tracking-tight text-[var(--hub-ink)] text-balance px-2">
          What are we building today?
        </h1>
      </div>

      {/* Compact Mode Shortcuts: Chat, Code, Tools */}
      <div
        role="group"
        aria-label="Workspace mode shortcuts"
        className="flex flex-wrap items-center justify-center gap-2"
      >
        {NEW_CHAT_SHORTCUTS.map((shortcut) => {
          const Icon = SHORTCUT_ICONS[shortcut.id];
          const isSelected = selectedShortcut === shortcut.id;
          return (
            <button
              key={shortcut.id}
              type="button"
              data-testid={`new-chat-shortcut-${shortcut.id}`}
              aria-pressed={isSelected}
              onClick={() => onSelectShortcut(shortcut.id)}
              style={
                isSelected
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
              className="min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-semibold text-[var(--hub-ink)] inline-flex items-center gap-2 transition-colors hover:border-[var(--m3-primary)]"
            >
              <Icon
                style={isSelected ? { color: 'var(--m3-primary)' } : undefined}
                className="w-4 h-4 shrink-0"
              />
              <span>{shortcut.label}</span>
              {shortcut.id === 'tools' && activeToolsCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums opacity-80">
                  ({activeToolsCount})
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          data-testid="new-chat-tools-sheet-btn"
          onClick={onOpenToolsSheet}
          style={{
            backgroundColor: 'var(--m3-surface-container)',
            borderColor: 'var(--m3-outline)',
          }}
          aria-label="Open MCP tools and knowledge settings"
          className="min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:border-[var(--m3-primary)] inline-flex items-center gap-1.5 transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>MCP ({connectedServerCount})</span>
        </button>
      </div>

      {/* Concise Active Route & Capability Line */}
      <button
        type="button"
        onClick={onOpenModelPicker}
        className="min-h-[36px] px-3 py-1 rounded-lg text-xs text-[var(--hub-muted)] hover:text-[var(--hub-ink)] inline-flex items-center gap-1.5 transition-colors"
      >
        {activeModelProvider === 'gemini' ? (
          <Sparkles style={{ color: 'var(--m3-primary)' }} className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Cpu style={{ color: 'var(--hub-primary, var(--m3-primary))' }} className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="font-medium text-[var(--hub-ink)]">{activeModelShort}</span>
        <span aria-hidden="true">·</span>
        <span>
          {activeChatMode === 'coding'
            ? 'Spec → Build → Verify'
            : activeChatMode === 'professional'
              ? `${activeToolsCount} active MCP tool${activeToolsCount === 1 ? '' : 's'}`
              : activeChatMode === 'study'
                ? 'Study mode'
                : 'Direct chat'}
        </span>
      </button>
    </div>
  );
}
