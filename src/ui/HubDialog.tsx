import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface HubDialogProps {
  children: ReactNode;
  className?: string;
  label?: string;
  labelledBy?: string;
  onClose?: () => void;
  style?: CSSProperties;
  testId?: string;
}

export function HubDialog({ children, className, label, labelledBy, onClose, style, testId }: HubDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-dialog-focus]')?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <dialog ref={dialogRef} className={className} aria-label={label} aria-labelledby={labelledBy}
      data-testid={testId} style={style}
      onCancel={event => { event.preventDefault(); onClose?.(); }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) onClose?.();
      }}>
      {children}
    </dialog>,
    document.body
  );
}
