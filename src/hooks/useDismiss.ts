import { useEffect, useRef } from 'react';

// Only the top-most open layer (dialog, sheet, menu) reacts to Escape.
const stack: Array<React.MutableRefObject<() => void>> = [];

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || stack.length === 0) return;
  e.stopPropagation();
  stack[stack.length - 1].current();
}

/** Closes the layer on Escape while `active` is true. */
export function useEscape(active: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    stack.push(ref);
    if (stack.length === 1) document.addEventListener('keydown', onKey);
    return () => {
      const i = stack.lastIndexOf(ref);
      if (i >= 0) stack.splice(i, 1);
      if (stack.length === 0) document.removeEventListener('keydown', onKey);
    };
  }, [active]);
}

/** Closes a popover when the pointer goes down outside `ref`. */
export function useClickOutside<T extends HTMLElement>(active: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    if (!active) return;
    const handler = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) cb.current();
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [active]);
  return ref;
}
