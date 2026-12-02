import { type ReactNode, useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { accordionBodyVariants, M3_FAST_EASE } from '../utils/motion';

interface AccordionSectionProps {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  headerRight?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}

export function AccordionSection({
  id,
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  headerRight,
  children,
  className = '',
  testId,
}: AccordionSectionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;
  const contentId = useId();
  const headingId = useId();

  const toggle = () => {
    const next = !isOpen;
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <section
      id={id}
      tabIndex={-1}
      data-testid={testId}
      aria-labelledby={headingId}
      className={`hub-glass-card overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          aria-controls={contentId}
          className="flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left group"
        >
          {icon && (
            <span className="hub-medallion shrink-0">{icon}</span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id={headingId}
                className="font-display text-[15px] font-semibold text-[var(--hub-ink)] truncate"
              >
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && (
              <p className="text-xs text-[var(--hub-muted)] line-clamp-1 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <motion.span
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={M3_FAST_EASE}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--hub-muted)] group-hover:text-[var(--hub-ink)] group-hover:bg-[var(--m3-surface-container-high)] shrink-0 transition-colors"
            aria-hidden="true"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
        </button>

        {headerRight && (
          <div className="shrink-0 flex items-center gap-1.5">{headerRight}</div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={contentId}
            initial="collapsed"
            animate="open"
            exit="collapsed"
            variants={accordionBodyVariants}
            className="overflow-hidden"
          >
            <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[var(--m3-outline)]/65 space-y-4">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
