import { useEffect, useRef, type RefObject } from 'react';

/** Move focus into mobile details and restore the originating result on close. */
export function useMobileIncidentFocus(selected: string | null, ready: boolean, detailRef: RefObject<HTMLElement | null>) {
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (selected && ready && window.matchMedia('(max-width: 700px)').matches) {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: 'start' });
    } else if (!selected && previous.current) {
      document.querySelector<HTMLElement>(`[data-incident-id="${CSS.escape(previous.current)}"]`)?.focus();
    }
    previous.current = selected;
  }, [selected, ready, detailRef]);
}
