import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MoreHorizontal } from 'lucide-react';
import { popoverVariants } from '../utils/motion';

interface OverflowMenuProps {
  label?: string;
  icon?: ReactNode;
  align?: 'left' | 'right';
  placement?: 'bottom' | 'top';
  triggerClassName?: string;
  menuClassName?: string;
  testId?: string;
  children: (close: () => void) => ReactNode;
}

export function OverflowMenu({
  label = 'More actions',
  icon,
  align = 'right',
  placement = 'bottom',
  triggerClassName = '',
  menuClassName = '',
  testId,
  children,
}: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const posClasses =
    placement === 'top'
      ? `bottom-full mb-2 ${align === 'right' ? 'right-0' : 'left-0'}`
      : `top-full mt-2 ${align === 'right' ? 'right-0' : 'left-0'}`;

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        data-testid={testId}
        onClick={() => setOpen((v) => !v)}
        className={
          triggerClassName ||
          'min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] transition-colors'
        }
      >
        {icon ?? <MoreHorizontal className="w-4 h-4" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            aria-label={label}
            variants={popoverVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`absolute z-40 min-w-[216px] max-w-[calc(100vw-24px)] rounded-[18px] border border-[var(--m3-outline)] bg-[var(--m3-surface-container-high)]/95 backdrop-blur-xl p-1.5 shadow-xl ${posClasses} ${menuClassName}`}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
