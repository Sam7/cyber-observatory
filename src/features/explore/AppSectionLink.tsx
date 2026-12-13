import { writeView, type ViewState } from './view';

/** Transitional links keep guidance reachable from every app view. */
export function AppSectionLink({ view, onChange, section, children }: { view: ViewState; onChange: (changes: Partial<ViewState>) => void; section: 'threat-briefings' | 'protect-yourself'; children: string }) {
  const href = `${window.location.pathname}${writeView({ ...view, appView: 'explore' })}#${section}`;
  return <a href={href} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (view.appView !== 'explore') onChange({ appView: 'explore' });
    window.location.hash = section;
    requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ block: 'start' }));
  }}>{children}</a>;
}
