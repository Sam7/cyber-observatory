import styles from './CoverageView.module.css';
import { snapshotDay } from '../explore/published';
import { OfficialSourceLeads } from '../overview/OfficialSourceLeads';

type Coverage =
  | { mode: 'pilot'; asOf: string | null; recordCount: number | null; countries: [string, 'pilot' | 'incidental'][]; failed: boolean }
  | { mode: 'research'; generatedAt: string; recordCount: number; countries: string[]; description: string }
  | { mode: 'published'; generatedAt: string; recordCount: number; countries: string[]; description: string; version: string };

const countryName: Record<string, string> = { AUS: 'Australia', NZL: 'New Zealand', AU: 'Australia', NZ: 'New Zealand' };

/** Describe only coverage and freshness present in the loaded snapshot. */
export function CoverageView({ coverage }: { coverage: Coverage }) {
  const pilot = coverage.mode === 'pilot';
  const research = coverage.mode === 'research';
  const date = pilot ? coverage.asOf : snapshotDay(coverage.generatedAt);
  return <section id="coverage-view" tabIndex={-1} className={styles.coverage} aria-labelledby="coverage-heading">
    <div className={styles.heading}><div><p className="eyebrow">03 / METHODOLOGY</p><h1 id="coverage-heading">Understand the coverage.</h1></div><span className={styles.tag}>{pilot ? 'RESEARCH PILOT' : research ? 'LOCAL RESEARCH DRAFT' : 'PUBLISHED SNAPSHOT'}</span></div>
    <p className={styles.lead}>{pilot ? 'This research sample includes reported incidents and unverified claims; it has not been independently audited. ' : research ? 'The local dataset contains provisional records assembled for editorial review. ' : 'The observatory records public disclosures. '}It is not a count of every attack, and the absence of a record does not mean an incident did not occur.</p>
    {pilot && coverage.failed ? <p role="alert">Pilot coverage could not be loaded. Please try again later.</p> : pilot && coverage.recordCount === null ? <p role="status">Loading pilot coverage…</p> : <>
      <div className={styles.metrics}>
        <div><span>{pilot ? 'PILOT RECORDS' : research ? 'DRAFT RECORDS' : 'SNAPSHOT INCIDENTS'}</span><strong>{coverage.recordCount}</strong><small>{pilot || research ? 'Awaiting publication review' : 'Records in this snapshot, not all attacks'}</small></div>
        <div><span>{pilot ? 'PILOT AS OF' : research ? 'DRAFT LOADED' : 'SNAPSHOT GENERATED'}</span><strong>{date ?? 'Unknown'}</strong><small>{pilot ? 'Manually curated; not live' : research ? 'Local preview date in UTC' : 'Generation date in UTC, not source freshness'}</small></div>
        <div><span>{pilot ? 'SOURCE FRESHNESS' : 'INCIDENT SOURCE FRESHNESS'}</span><strong>Not recorded</strong><small>{pilot ? 'Individual source check times are unavailable' : 'Official discovery checks are listed separately below'}</small></div>
      </div>
      <div className={styles.columns}><div><h3>Geographic scope</h3>
        <p>{pilot ? 'This sample has limited, uneven geographic coverage. Labels describe the pilot, not the location of an intrusion.' : coverage.description}</p>
        <ul className={styles.countries}>{pilot ? coverage.countries.map(([code, label]) => <li key={code}><strong>{countryName[code] ?? code}</strong><span>{label === 'pilot' ? 'Pilot coverage' : 'Incidental evidence'}</span></li>) : coverage.countries.map(code => <li key={code}><strong>{countryName[code] ?? code}</strong><span>Listed in snapshot coverage</span></li>)}</ul>
        <p>Areas outside this list are not represented by the coverage statement. Coverage is not a measure of cyber risk or safety.</p>
      </div><div><h3>What the data can tell you</h3>
        <ul><li>Dates in the explorer describe public disclosure, unless a different date is explicitly labelled.</li><li>Source-linked details and uncertainty are available from each incident. A missing detail is not a confirmed negative.</li><li>Counts depend on available reporting and review; incomplete coverage prevents reliable comparisons.</li></ul>
        <h3>What is not available yet</h3><p>A source-by-source health history, completeness estimate and independently verified coverage denominator are not provided in this snapshot.</p>
        {coverage.mode === 'published' && <p className={styles.version}>Dataset version: {coverage.version}</p>}
      </div></div>
      {!pilot && <OfficialSourceLeads now={Date.now()} />}
    </>}
  </section>;
}
