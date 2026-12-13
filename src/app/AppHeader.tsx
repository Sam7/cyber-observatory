import { AppSectionLink } from '../features/explore/AppSectionLink';
import { AppViewLink } from '../features/explore/AppViewLink';
import { writeView, type ViewState } from '../features/explore/view';

export function AppHeader({ view, onChange }: { view: ViewState; onChange: (next: Partial<ViewState>) => void }) {
  const mapView = { appView: 'explore', pane: 'map', selected: null } as const;
  return <header className="header app-header">
    <a href="./" className="brand"><span aria-hidden="true">◎</span> Cyber Observatory</a>
    <nav className="primary-nav" aria-label="Main navigation">
      <AppViewLink view={view} target="overview" onChange={onChange}>Overview</AppViewLink>
      <AppViewLink view={view} target="explore" onChange={onChange}>Incidents</AppViewLink>
      <a href={writeView({ ...view, ...mapView })} aria-current={view.appView === 'explore' && view.pane === 'map' ? 'page' : undefined} onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onChange(mapView);
        requestAnimationFrame(() => document.getElementById('geography-panel')?.focus());
      }}>Explore map</a>
      <AppViewLink view={view} target="trends" onChange={onChange}>Trends</AppViewLink>
      <AppViewLink view={view} target="coverage" onChange={onChange}>Coverage</AppViewLink>
      <AppSectionLink view={view} onChange={onChange} section="threat-briefings">Briefings</AppSectionLink>
      <AppSectionLink view={view} onChange={onChange} section="protect-yourself">Get help</AppSectionLink>
    </nav>
  </header>;
}
