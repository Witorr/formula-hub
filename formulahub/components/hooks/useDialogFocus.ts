'use client';

import { useEffect, useRef } from 'react';

/** Suspend keyboard containment for an upper dialog without losing the original return target. */
export function useDialogFocus(open: boolean, suspended = false) {
  const ref = useRef<HTMLDivElement>(null);
  const suspendedRef = useRef(suspended);
  const lastInside = useRef<HTMLElement | null>(null);
  useEffect(() => { suspendedRef.current = suspended; }, [suspended]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = ref.current;
    if (!root) return;
    const selector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]';
    const getTargets = () => [...root.querySelectorAll<HTMLElement>(selector)].filter(element => element.getClientRects().length > 0 && !element.closest('[inert]'));
    if (!suspendedRef.current) (root.querySelector<HTMLElement>('[data-dialog-autofocus]') || getTargets()[0] || root).focus();
    const remember = (event: FocusEvent) => { if (event.target instanceof HTMLElement) lastInside.current = event.target; };
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || suspendedRef.current) return;
      const targets = getTargets();
      const first = targets[0], last = targets[targets.length - 1];
      if (!first) { event.preventDefault(); root.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    root.addEventListener('focusin', remember);
    root.addEventListener('keydown', handler);
    return () => {
      root.removeEventListener('focusin', remember); root.removeEventListener('keydown', handler);
      if (previous?.isConnected && !previous.closest('[inert]')) previous.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open || suspended) return;
    const frame = requestAnimationFrame(() => {
      const root = ref.current;
      if (root && !root.contains(document.activeElement)) {
        const target = lastInside.current;
        if (target?.isConnected && !target.closest('[inert]')) target.focus({ preventScroll: true });
        else (root.querySelector<HTMLElement>('[data-dialog-autofocus]') || root).focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, suspended]);
  return ref;
}
