import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { HubDialog } from './HubDialog';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  docked?: boolean;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  docked = false,
}: BottomSheetProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!open || !docked) return;
    const opener = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });

    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, docked]);

  if (!open) return null;

  const content = (
    <>
      {!docked && (
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0" aria-hidden="true">
          <span className="w-9 h-1 rounded-full bg-[var(--m3-outline)]" />
        </div>
      )}
      <header className="hub-sheet-header">
        <div className="min-w-0">
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {onClose && (
          <button
            ref={closeRef}
            type="button"
            className="workspace-icon-button"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </header>
      <div className="hub-sheet-body">{children}</div>
    </>
  );

  if (docked) {
    return (
      <aside
        className="hub-sheet hub-sheet--docked"
        aria-labelledby={titleId}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) onClose?.();
        }}
      >
        {content}
      </aside>
    );
  }

  return (
    <HubDialog className="hub-sheet" labelledBy={titleId} onClose={onClose}>
      {content}
    </HubDialog>
  );
}
