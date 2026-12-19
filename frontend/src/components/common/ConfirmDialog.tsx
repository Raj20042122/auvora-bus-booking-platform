import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './Button';

type ConfirmDialogProps = {
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({ title, description, confirmLabel = 'Confirm', busy, onConfirm, onClose }: ConfirmDialogProps) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const buttons = panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    buttons?.[buttons.length - 1]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) { event.preventDefault(); onClose(); }
      if (event.key === 'Tab' && panel.current) {
        const focusable = [...panel.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); previous?.focus(); };
  }, [busy, onClose]);
  return <div className="fixed inset-0 z-50 grid place-items-center bg-navy/55 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section ref={panel} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-pop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description" tabIndex={-1}>
      <div className="mb-4 flex items-start justify-between">
        <span className="grid size-11 place-items-center rounded-full bg-amber-50 text-amber-700"><AlertTriangle size={20} /></span>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded-lg p-2 text-muted hover:bg-canvas"><X size={19} /></button>
      </div>
      <h2 id="confirm-title" className="font-display text-xl font-bold text-ink">{title}</h2>
      <p id="confirm-description" className="mt-2 text-sm leading-6 text-muted">{description}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={busy}>Keep booking</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>{busy ? 'Cancelling…' : confirmLabel}</Button>
      </div>
    </section>
  </div>;
}
