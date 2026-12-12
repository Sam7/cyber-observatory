import { useState, type FormEvent } from 'react';
import { validDate, type ViewState } from './view';

type Props = { view: ViewState; years: string[]; asOf?: string; pilot?: boolean; onChange: (change: Partial<ViewState>) => void };
function CustomRange({ range, onChange }: { range: NonNullable<ViewState['range']>; onChange: Props['onChange'] }) {
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const [error, setError] = useState(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validDate(from) || !validDate(to) || from > to) { setError(true); return; }
    setError(false);
    onChange({ range: { from, to }, year: null, days: 0, selected: null });
  }
  return <form className="custom-range" onSubmit={submit} noValidate>
    <label>From date<input type="date" value={from} onChange={event => setFrom(event.target.value)} aria-describedby={error ? 'range-error' : undefined} /></label>
    <label>To date<input type="date" value={to} onChange={event => setTo(event.target.value)} aria-describedby={error ? 'range-error' : undefined} /></label>
    <button type="submit">Apply dates</button>
    {error && <p id="range-error" role="alert">Enter two valid dates with the start on or before the end.</p>}
  </form>;
}
export function PeriodSelect({ view, years, asOf, pilot = false, onChange }: Props) {
  const value = view.range ? 'custom' : view.year ? `year:${view.year}` : String(view.days);
  return <><label>Disclosure period<select value={value} onChange={event => {
    const selected = event.target.value;
    if (selected === 'custom' && asOf) onChange({ range: { from: asOf, to: asOf }, year: null, days: 0, selected: null });
    else if (selected.startsWith('year:')) onChange({ range: null, year: selected.slice(5), days: 30, selected: null });
    else if (selected !== 'custom') onChange({ range: null, year: null, days: Number(selected) as ViewState['days'], selected: null });
  }}>
    <option value="1">Snapshot day</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="365">Last 365 days</option><option value="0">{pilot ? 'All pilot dates' : 'All dates, including unknown'}</option>
    {view.year && !years.includes(view.year) && <option value={`year:${view.year}`}>Calendar {view.year} · no exact dates</option>}
    {years.map(year => <option value={`year:${year}`} key={year}>Calendar {year}</option>)}
    <option value="custom" disabled={!asOf}>Custom range</option>
  </select></label>{view.range && <CustomRange key={`${view.range.from}:${view.range.to}`} range={view.range} onChange={onChange} />}</>;
}
