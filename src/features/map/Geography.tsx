import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { Map as LibreMap } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { camera, resolveRegionHit, selectableCountry, type PilotCountry } from './mapModel';
import countries from './countries.json';
import nzRegions from './nz-regions.json';
import { auState, auStates } from '../explore/auStates';
import type { CountryImpact } from './IncidentImpact';
import styles from './Geography.module.css';

const worldUrl = new URL('../../../data/world.json', import.meta.url).href;
const nzUrl = `${import.meta.env.BASE_URL}geography/nz-regions-2025.geojson`;
const auUrl = `${import.meta.env.BASE_URL}geography/au-states-2021.geojson`;
const emptyRegions: FeatureCollection = { type: 'FeatureCollection', features: [] };
const PILOT_COVERAGE = ['AUS', 'NZL'] as const;
maplibregl.setWorkerUrl(workerUrl);
type ColourExpression = ['case', ['==', ['get', 'iso'], string], string, ['==', ['get', 'iso'], string], string, ['==', ['get', 'iso'], string], string, string];
const colour = (country: PilotCountry, covered: readonly string[], published: boolean): ColourExpression => [
  'case',
  ['==', ['get', 'iso'], covered.includes(country) ? country : ''], '#247b7b',
  ['==', ['get', 'iso'], covered.includes('AUS') ? 'AUS' : ''], '#20595f',
  ['==', ['get', 'iso'], covered.includes('NZL') ? 'NZL' : ''], published ? '#20595f' : '#6a5d45',
  '#1c313a',
];
const borderColour = (country: PilotCountry): ['case', ['==', ['get', 'iso'], string], string, string] => ['case', ['==', ['get', 'iso'], country], '#f3d797', '#75919a'];
function destinationFor(country: string) {
  const center = countries.find(item => item.code === country)?.center;
  return camera[country] ?? (center ? { center: center as [number, number], zoom: 1.4 } : camera.ALL);
}
function viewDestination(country: string, region: string | null, width: number, published: boolean) {
  if (country === 'ALL' && published) {
    return { center: [152, -27] as [number, number], zoom: width > 600 ? 1.91 : width > 420 ? 1.2 : .92 };
  }
  const target = country === 'NZL' && region ? nzRegions.find(item => item.code === region) : undefined;
  return target ? { center: target.center as [number, number], zoom: 4 } : destinationFor(country);
}

type Props = { country: PilotCountry; region: string | null; onCountryChange: (country: PilotCountry) => void; onRegionChange: (region: string | null) => void; covered?: readonly string[]; published?: boolean; activity?: { country: string; share: number }[]; impact?: CountryImpact[] };

function fillColour(country: string, covered: readonly string[], published: boolean, activity: Props['activity'], impact: Props['impact']): maplibregl.ExpressionSpecification {
  if (impact) {
    const counts = Object.fromEntries(impact.map(row => [row.country, row.count]));
    const count: maplibregl.ExpressionSpecification = ['coalesce', ['get', ['get', 'iso'], ['literal', counts]], -1];
    return ['step', count, '#1c313a', 0, '#204c58', 1, '#2d7e88', 5, '#41a8b0', 15, '#71c8ca'];
  }
  if (!activity) return colour(country, covered, published);
  if (!activity.length) return ['literal', '#1c313a'];
  const shares = Object.fromEntries(activity.map(row => [row.country, row.share]));
  const share: maplibregl.ExpressionSpecification = ['coalesce', ['get', ['get', 'iso'], ['literal', shares]], -1];
  return ['interpolate', ['linear'], share, -1, '#1c313a', 0, '#254b56', 1, '#328a96', 10, '#46b5bc', 40, '#edb779', 100, '#fff0a8'];
}

/** Geographic coverage is descriptive and never represents inferred attack origins. */
export function Geography({ country, region, onCountryChange, onRegionChange, covered = PILOT_COVERAGE, published = false, activity, impact }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<LibreMap | null>(null);
  const callback = useRef(onCountryChange);
  const regionCallback = useRef(onRegionChange);
  const current = useRef(country);
  const currentRegion = useRef(region);
  const currentCoverage = useRef(covered);
  const currentActivity = useRef(activity);
  const currentImpact = useRef(impact);
  const requestedNz = useRef(false);
  const requestedAu = useRef(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [regionReady, setRegionReady] = useState(false);
  const [auReady, setAuReady] = useState(false);
  const [ambiguous, setAmbiguous] = useState(false);
  const [relief, setRelief] = useState(published);
  const [reliefFailed, setReliefFailed] = useState(false);
  const showRelief = relief && !reliefFailed;
  const threatMode = activity !== undefined;
  useEffect(() => { callback.current = onCountryChange; }, [onCountryChange]);
  useEffect(() => { regionCallback.current = onRegionChange; }, [onRegionChange]);
  useEffect(() => { setAmbiguous(false); }, [country, region]);
  useEffect(() => {
    currentActivity.current = activity;
    currentImpact.current = impact;
    const map = instance.current;
    if (map?.getLayer('countries-fill')) map.setPaintProperty('countries-fill', 'fill-color', fillColour(country, covered, published, activity, impact));
  }, [activity, impact, country, covered, published]);
  useEffect(() => {
    const map = instance.current;
    if (!map?.getLayer('earth-relief')) return;
    map.setLayoutProperty('earth-relief', 'visibility', showRelief ? 'visible' : 'none');
    map.setPaintProperty('countries-fill', 'fill-opacity', showRelief ? .58 : .95);
  }, [showRelief]);
  useEffect(() => {
    current.current = country;
    currentRegion.current = region;
    currentCoverage.current = covered;
    const map = instance.current;
    if (!map) return;
    if (!threatMode && country === 'NZL' && map.getSource('nz-regions') && !requestedNz.current) {
      requestedNz.current = true;
      (map.getSource('nz-regions') as maplibregl.GeoJSONSource).setData(nzUrl);
    }
    if (!threatMode && country === 'AUS' && map.getSource('au-states') && !requestedAu.current) {
      requestedAu.current = true;
      (map.getSource('au-states') as maplibregl.GeoJSONSource).setData(auUrl);
    }
    if (map.getLayer('countries-border')) map.setPaintProperty('countries-border', 'line-color', borderColour(country));
    if (map.getLayer('regions-fill')) {
      map.setLayoutProperty('regions-fill', 'visibility', !threatMode && country === 'NZL' ? 'visible' : 'none');
      map.setLayoutProperty('regions-border', 'visibility', !threatMode && country === 'NZL' ? 'visible' : 'none');
      map.setPaintProperty('regions-fill', 'fill-color', ['case', ['==', ['get', 'REGC2025_V1_00'], region?.slice(-2) ?? ''], '#c0a269', '#63705b']);
    }
    if (map.getLayer('au-fill')) {
      map.setLayoutProperty('au-fill', 'visibility', !threatMode && country === 'AUS' ? 'visible' : 'none');
      map.setLayoutProperty('au-border', 'visibility', !threatMode && country === 'AUS' ? 'visible' : 'none');
      map.setPaintProperty('au-fill', 'fill-color', ['case', ['==', ['get', 'state_code_2021'], auState(region)?.code ?? ''], '#c0a269', '#63705b']);
    }
    map.easeTo({ ...viewDestination(country, region, map.getContainer().clientWidth, published), duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650 });
  }, [country, region, threatMode, published]);
  useEffect(() => {
    if (!container.current) return;
    let map: LibreMap;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: {
          version: 8,
          sources: {},
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#071923' } }],
          sky: { 'sky-color': '#041017', 'horizon-color': '#38b6c3', 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0] },
        },
        ...viewDestination(current.current, currentRegion.current, container.current.clientWidth, published),
        minZoom: 0.5, maxZoom: 5,
        attributionControl: false,
      });
      instance.current = map;
    } catch {
      setFailed(true);
      return;
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.on('style.load', () => {
      map.setProjection({ type: 'globe' });
      if (published) {
        for (const { name, center } of countries.filter(item => item.code === 'AUS' || item.code === 'NZL')) {
          const label = document.createElement('span');
          label.className = styles.placeLabel;
          label.textContent = name;
          label.setAttribute('aria-hidden', 'true');
          new maplibregl.Marker({ element: label, opacityWhenCovered: 0 }).setLngLat(center as [number, number]).addTo(map);
        }
      }
      if (published) {
        map.addSource('earth-relief', {
          type: 'raster',
          tiles: [new URL(import.meta.env.BASE_URL + 'geography/blue-marble/{z}/{x}/{y}.jpg', window.location.origin).href.replaceAll('%7B', '{').replaceAll('%7D', '}')],
          maxzoom: 1,
          tileSize: 256,
        });
        map.addLayer({ id: 'earth-relief', type: 'raster', source: 'earth-relief', layout: { visibility: showRelief ? 'visible' : 'none' }, paint: {
          'raster-opacity': .6, 'raster-saturation': -.76, 'raster-brightness-max': .51, 'raster-fade-duration': 0,
        } });
      }
      map.addSource('countries', { type: 'geojson', data: worldUrl });
      map.addLayer({ id: 'countries-fill', type: 'fill', source: 'countries', paint: { 'fill-color': fillColour(current.current, currentCoverage.current, published, currentActivity.current, currentImpact.current), 'fill-opacity': showRelief ? .58 : .95 } });
      map.addLayer({ id: 'countries-border', type: 'line', source: 'countries', paint: { 'line-color': borderColour(current.current), 'line-opacity': 0.9, 'line-width': 1 } });
      requestedNz.current = !currentActivity.current && current.current === 'NZL';
      requestedAu.current = !currentActivity.current && current.current === 'AUS';
      map.addSource('nz-regions', { type: 'geojson', data: requestedNz.current ? nzUrl : emptyRegions });
      map.addLayer({ id: 'regions-fill', type: 'fill', source: 'nz-regions', layout: { visibility: requestedNz.current ? 'visible' : 'none' }, paint: { 'fill-color': ['case', ['==', ['get', 'REGC2025_V1_00'], currentRegion.current?.slice(-2) ?? ''], '#c0a269', '#63705b'], 'fill-opacity': 0.55 } });
      map.addLayer({ id: 'regions-border', type: 'line', source: 'nz-regions', layout: { visibility: requestedNz.current ? 'visible' : 'none' }, paint: { 'line-color': '#d1c49b', 'line-width': 1 } });
      map.addSource('au-states', { type: 'geojson', data: requestedAu.current ? auUrl : emptyRegions });
      map.addLayer({ id: 'au-fill', type: 'fill', source: 'au-states', layout: { visibility: requestedAu.current ? 'visible' : 'none' }, paint: { 'fill-color': ['case', ['==', ['get', 'state_code_2021'], auState(currentRegion.current)?.code ?? ''], '#c0a269', '#63705b'], 'fill-opacity': 0.55 } });
      map.addLayer({ id: 'au-border', type: 'line', source: 'au-states', layout: { visibility: requestedAu.current ? 'visible' : 'none' }, paint: { 'line-color': '#d1c49b', 'line-width': 1 } });
      map.on('click', 'countries-fill', event => {
        if (current.current === 'NZL' && map.queryRenderedFeatures(event.point, { layers: ['regions-fill'] }).length) return;
        if (current.current === 'AUS' && map.queryRenderedFeatures(event.point, { layers: ['au-fill'] }).length) return;
        const target = selectableCountry(event.features?.[0]?.properties?.iso);
        if (target) {
          callback.current(target);
        }
      });
      map.on('click', 'regions-fill', event => {
        const hit = resolveRegionHit((event.features ?? []).map(feature => feature.properties?.REGC2025_V1_00), nzRegions.map(item => item.code.slice(-2)));
        setAmbiguous(hit.ambiguous);
        if (hit.code) regionCallback.current(`NZ-REGC-${hit.code}`);
      });
      map.on('click', 'au-fill', event => {
        const hit = resolveRegionHit((event.features ?? []).map(feature => feature.properties?.state_code_2021), auStates.map(item => item.code));
        setAmbiguous(hit.ambiguous);
        if (hit.code) regionCallback.current(`AU-STE-${hit.code}`);
      });
      map.on('mousemove', 'au-fill', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'au-fill', () => { map.getCanvas().style.cursor = ''; });
      map.on('mousemove', 'regions-fill', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'regions-fill', () => { map.getCanvas().style.cursor = ''; });
      map.on('mousemove', 'countries-fill', event => {
        map.getCanvas().style.cursor = selectableCountry(event.features?.[0]?.properties?.iso) ? 'pointer' : '';
      });
      map.on('mouseleave', 'countries-fill', () => { map.getCanvas().style.cursor = ''; });
      map.on('idle', () => {
        if (map.isSourceLoaded('countries')) setReady(true);
        if (requestedNz.current && map.isSourceLoaded('nz-regions')) setRegionReady(true);
        if (requestedAu.current && map.isSourceLoaded('au-states')) setAuReady(true);
      });
    });
    map.on('error', event => {
      if ('sourceId' in event && event.sourceId === 'earth-relief') {
        setReliefFailed(true);
        return;
      }
      console.error('Geography rendering failed', event.error);
      setFailed(true);
    });
    return () => { instance.current = null; map.remove(); };
  }, []);

  return <section className={styles.panel} data-published={published} aria-labelledby="geography-heading">
    <div className={styles.heading}><h2 id="geography-heading">{activity ? 'Threat activity geography' : published ? 'Incident geography' : 'Explore the pilot'}</h2></div>
    <div className={styles.mapFrame} data-map-failed={failed}>
      <div className={styles.map} ref={container} data-map-ready={ready ? 'true' : 'false'} data-region-ready={regionReady ? 'true' : 'false'} data-au-ready={auReady ? 'true' : 'false'} role="group" aria-label={activity ? 'Interactive threat activity globe' : impact ? 'Interactive globe showing documented affected countries. Use the country selector or incident impact table for keyboard navigation.' : published ? 'Interactive globe showing countries listed in snapshot coverage. Use the country selector for keyboard navigation.' : 'Interactive globe with pilot coverage in Australia and incidental evidence in New Zealand. Use the country selector for keyboard navigation.'} />
      {published && !failed && !reliefFailed && <button type="button" className={styles.relief} aria-pressed={showRelief} disabled={!ready} onClick={() => setRelief(value => !value)}>Earth relief</button>}
      {failed && <p className={styles.error} role="status">The map or its boundaries could not load. Use the country and region controls to explore.</p>}
    </div>
    <p className={styles.description}>{activity ? 'Country shading shows the selected Cloudflare distribution. Brighter countries have a higher share. Unlisted countries are unknown.' : impact ? 'Shading shows the number of incident records with documented impact in each country. The table gives exact counts.' : published ? 'Shading indicates inclusion in the snapshot coverage statement. Select a country on the globe or with the controls below.' : 'Select a country on the globe, or use the buttons below. Only Australia and New Zealand have pilot coverage.'} Drag to rotate and use the controls to zoom.</p>
    {ambiguous && <p className={styles.ambiguous} role="status">This point overlaps more than one displayed boundary. Use the region selector to choose explicitly.</p>}
    <div className={styles.controls} aria-label="Choose geography">
      {([['AUS', 'Australia'], ['NZL', 'New Zealand'], ['ALL', 'Global overview']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={country === value} onClick={() => callback.current(value)}>{label}</button>)}
      <label className={styles.countryPicker}>Choose a country <select value={countries.some(item => item.code === country) ? country : ''} onChange={event => { if (event.target.value) callback.current(event.target.value); }}><option value="">Select country</option>{countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
      {!threatMode && country === 'NZL' && <label className={styles.countryPicker}>Choose NZ region <select value={region ?? ''} onChange={event => regionCallback.current(event.target.value || null)}><option value="">All New Zealand</option>{region && !nzRegions.some(item => item.code === region) && <option value={region}>Unavailable region: {region}</option>}{nzRegions.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>}
      {!threatMode && country === 'AUS' && <label className={styles.countryPicker}>Choose Australian state or territory <select value={region ?? ''} onChange={event => regionCallback.current(event.target.value || null)}><option value="">All Australia</option>{auStates.map(item => <option key={item.code} value={`AU-STE-${item.code}`}>{item.name}</option>)}</select></label>}
    </div>
    <ul className={styles.legend} aria-label={activity ? 'Activity legend' : impact ? 'Incident impact legend' : 'Coverage legend'}>{activity ? <><li><i className={styles.activityScale} /> Lower to higher share</li><li><i className={styles.unmonitored} /> Unlisted</li></> : impact ? <><li><i className={styles.impactScale} /> Fewer to more matching records</li><li><i className={styles.unmonitored} /> Outside snapshot scope</li></> : published ? <><li><i className={styles.pilot} /> Listed in snapshot coverage</li><li><i className={styles.unmonitored} /> Not listed</li></> : <><li><i className={styles.pilot} /> Australian pilot</li><li><i className={styles.incidental} /> New Zealand incidental evidence</li><li><i className={styles.unmonitored} /> Not monitored</li></>}</ul>
    <p className={styles.note}>{published ? 'Not listed does not mean no incidents. ' : 'The pilot is incomplete; unmonitored does not mean no incidents. '}Country shapes are low-resolution Natural Earth data. Australian states use generalised ABS 2021 statistical boundaries; NZ regions use simplified 2025 boundaries including territorial waters. Boundaries are preliminary and may contain geometry errors; use the selectors near borders. <a href={`${import.meta.env.BASE_URL}geography/ATTRIBUTION.md`}>Map credits and boundaries</a>.{showRelief && ' Earth relief: NASA Blue Marble.'}</p>
  </section>;
}




