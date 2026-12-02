import { motion } from 'motion/react';
import { BookOpen, Briefcase, ChevronRight, MessageCircle, Terminal } from 'lucide-react';
import type { ChatMode } from '../../types';
import { BrandMark } from '../../ui/BrandMark';
import { CHAT_MODES_META, CHAT_MODE_ORDER } from '../../utils/chatUiHelpers';
import { cardStaggerContainer, cardStaggerItem } from '../../utils/motion';

const MODE_ICONS: Record<ChatMode, typeof MessageCircle> = {
  general: MessageCircle,
  professional: Briefcase,
  study: BookOpen,
  coding: Terminal,
};

interface ChatModePickerProps {
  activeMode: ChatMode;
  toolsCount: number;
  modelLabel: string;
  onSelectMode: (mode: ChatMode) => void;
}

export function ChatModePicker({
  activeMode,
  toolsCount,
  modelLabel,
  onSelectMode,
}: ChatModePickerProps) {
  return (
    <div
      data-testid="chat-mode-picker"
      className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center justify-center"
    >
      <motion.div
        variants={cardStaggerContainer}
        initial="initial"
        animate="animate"
        className="w-full max-w-2xl mx-auto space-y-6"
      >
        <motion.div variants={cardStaggerItem} className="text-center space-y-2.5">
          <div className="inline-flex justify-center">
            <BrandMark />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--hub-ink)]">
            Choose how to work
          </h1>
          <p className="text-sm text-[var(--hub-muted)] max-w-md mx-auto">
            Select a chat mode to tailor tools, prompts, and layout. Using{' '}
            <span className="font-semibold text-[var(--hub-ink)]">{modelLabel}</span>.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {CHAT_MODE_ORDER.map((mode) => {
            const meta = CHAT_MODES_META[mode];
            const Icon = MODE_ICONS[mode];
            const isPreferred = activeMode === mode;
            const isSecondaryAccent = mode === 'study';

            return (
              <motion.button
                key={mode}
                type="button"
                variants={cardStaggerItem}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                data-testid={`chat-mode-picker-${mode}`}
                onClick={() => onSelectMode(mode)}
                style={
                  isPreferred
                    ? {
                        borderColor: meta.accentHex,
                      }
                    : undefined
                }
                className="hub-glass-card hub-glass-interactive p-5 text-left flex flex-col justify-between gap-4 min-h-[154px] group"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    style={{
                      background: isSecondaryAccent
                        ? 'var(--hub-secondary-container)'
                        : 'var(--m3-primary-container)',
                      color: isSecondaryAccent
                        ? 'var(--hub-on-secondary-container)'
                        : 'var(--m3-on-primary-container)',
                      borderColor: isSecondaryAccent
                        ? 'color-mix(in srgb, var(--hub-secondary) 28%, transparent)'
                        : 'color-mix(in srgb, var(--m3-primary) 26%, transparent)',
                    }}
                    className="w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0"
                  >
                    <Icon className="w-5 h-5" />
                  </span>

                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--hub-muted)]">
                    <span>
                      {(mode === 'professional' || mode === 'coding') && toolsCount > 0
                        ? `${toolsCount} MCP tools`
                        : meta.badgeText}
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-lg font-bold text-[var(--hub-ink)]">
                      {meta.label}
                    </span>
                    <span
                      style={{ color: meta.accentHex }}
                      className="text-xs font-semibold"
                    >
                      {meta.tagline}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--hub-muted)]">
                    {meta.description}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
