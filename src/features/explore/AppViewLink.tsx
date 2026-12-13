import { writeView, type ViewState } from './view';

export function AppViewLink({ view, target, onChange, children }: { view: ViewState; target: ViewState['appView']; onChange: (changes: Partial<ViewState>) => void; children: string }) {
  const next = { ...view, appView: target, pane: target === 'explore' ? 'list' as const : view.pane };
  return <a href={`${window.location.pathname}${writeView(next)}`} aria-current={view.appView === target && (target !== 'explore' || view.pane === 'list') ? 'page' : undefined} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (view.appView !== target || (target === 'explore' && view.pane === 'map')) onChange({ appView: target, ...(target === 'explore' ? { pane: 'list' } : {}) });
    const focusTarget = target === 'overview' ? 'daily-brief' : target === 'coverage' ? 'coverage-view' : target === 'briefings' ? 'threat-briefings' : target === 'help' ? 'protect-yourself' : 'incident-explorer';
    requestAnimationFrame(() => document.getElementById(focusTarget)?.focus());
  }}>{children}</a>;
}
