import { motion } from 'motion/react';

export function TypingIndicator({ label = 'Thinking' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="typing-indicator"
      className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)]/85 text-xs font-medium text-[var(--hub-muted)]"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-[var(--m3-primary)]"
            animate={{ y: [0, -3.5, 0], opacity: [0.45, 1, 0.45] }}
            transition={{
              duration: 0.9,
              repeat: Infinity,
              delay: i * 0.16,
              ease: 'easeInOut',
            }}
          />
        ))}
      </span>
      <span>{label}…</span>
    </div>
  );
}
