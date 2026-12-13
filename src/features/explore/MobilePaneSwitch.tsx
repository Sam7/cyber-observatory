import type { ViewState } from './view';

export function MobilePaneSwitch({ pane, onChange }: { pane: ViewState['pane']; onChange: (pane: ViewState['pane']) => void }) {
  return <div className="mobile-pane-switch" role="group" aria-label="Explore display">
    <button type="button" aria-pressed={pane === 'list'} onClick={() => onChange('list')}>List</button>
    <button type="button" aria-pressed={pane === 'map'} onClick={() => onChange('map')}>Map</button>
  </div>;
}
