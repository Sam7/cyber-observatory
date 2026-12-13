import { writeView, type ViewState } from './view';

/** Guidance links preserve the caller's filter and incident context. */
export function AppSectionLink({ view, onChange, section, children }: { view: ViewState; onChange: (changes: Partial<ViewState>) => void; section: 'threat-briefings' | 'protect-yourself'; children: string }) {
  const target = section === 'threat-briefings' ? 'briefings' : 'help';
  const href = `${window.location.pathname}${writeView({ ...view, appView: target })}`;
  return <a href={href} aria-current={view.appView === target ? 'page' : undefined} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (view.appView !== target) onChange({ appView: target });
    requestAnimationFrame(() => document.getElementById(section)?.focus());
  }}>{children}</a>;
}
