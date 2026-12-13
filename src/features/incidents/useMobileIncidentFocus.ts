import { useEffect, useRef, type RefObject } from 'react';

/** Keep mobile detail navigation keyboard- and screen-reader-friendly. */
export function useMobileIncidentFocus(selected: string | null, ready: boolean, detailRef: RefObject<HTMLElement | null>) {
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (!window.matchMedia('(max-width: 700px)').matches) { previous.current = selected; return; }
    if (selected && ready) {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: 'start' });
    } else if (!selected && previous.current) {
      document.querySelector<HTMLButtonElement>(`[data-incident-id="${CSS.escape(previous.current)}"]`)?.focus();
    }
    previous.current = selected;
  }, [selected, ready, detailRef]);
}
