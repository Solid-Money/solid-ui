import { useEffect, useId, useRef, useState } from 'react';

/** A short definition reachable by hover, keyboard or tap. */
export function Help({ label, children }: { label: string; children: string }) {
  const id = useId();
  const host = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState<'hover' | 'focus' | 'pinned' | null>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!host.current?.contains(event.target as Node)) setOpen(null);
    };
    const dismiss = () => setOpen(null);
    const anotherTip = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.help')) outside(event);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(null);
      }
    };
    window.addEventListener('resize', dismiss);
    document.addEventListener('pointerover', anotherTip);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', dismiss);
      document.removeEventListener('pointerover', anotherTip);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  function place() {
    const node = host.current;
    if (!node) return;
    const { left, width, top } = node.getBoundingClientRect();
    const center = left + width / 2;
    const modal = node.closest('dialog')?.getBoundingClientRect();
    const min = (modal?.left ?? 0) + 12;
    const max = (modal?.right ?? window.innerWidth) - 12;
    const widthLimit = Math.min(296, max - min);
    const target = Math.max(min + widthLimit / 2, Math.min(center, max - widthLimit / 2));
    node.style.setProperty('--tip-width', widthLimit + 'px');
    node.style.setProperty('--shift', target - center + 'px');
    node.dataset.side = top - (modal?.top ?? 0) > 170 ? 'above' : 'below';
  }

  return (
    <span
      className="help"
      ref={host}
      onPointerEnter={e => {
        if (e.pointerType === 'mouse') {
          place();
          setOpen(value => value ?? 'hover');
        }
      }}
      onPointerLeave={() => setOpen(value => (value === 'hover' ? null : value))}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={!!open}
        onClick={() => {
          place();
          setOpen(value => (value === 'pinned' ? null : 'pinned'));
        }}
        onFocus={e => {
          if (e.currentTarget.matches(':focus-visible')) {
            place();
            setOpen('focus');
          }
        }}
        onBlur={() => setOpen(null)}
      >
        ?
      </button>
      <span role="tooltip" id={id} hidden={!open}>
        {children}
      </span>
    </span>
  );
}
