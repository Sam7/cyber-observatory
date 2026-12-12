import { describe, expect, it } from 'vitest';
import { camera, resolveRegionHit, selectableCountry } from '../../src/features/map/mapModel';
import countries from '../../src/features/map/countries.json';
import world from '../../data/world.json';
describe('pilot geographic selection', () => {
  it('allows valid geography codes while rejecting unknown map codes', () => {
    expect(selectableCountry('AUS')).toBe('AUS');
    expect(selectableCountry('NZL')).toBe('NZL');
    expect(selectableCountry('USA')).toBe('USA');
    for (const other of ['ALL', '-99', null, undefined, 0]) expect(selectableCountry(other)).toBeNull();
  });
  it('has distinct regional views and a global overview', () => {
    expect(camera.AUS.center).not.toEqual(camera.NZL.center);
    expect(camera.ALL.zoom).toBeLessThan(camera.AUS.zoom);
  });
  it('does not choose arbitrarily where map features overlap', () => {
    expect(resolveRegionHit(['1', '1'], ['1', '2'])).toEqual({ code: '1', ambiguous: false });
    expect(resolveRegionHit(['1', '2'], ['1', '2'])).toEqual({ code: null, ambiguous: true });
    expect(resolveRegionHit([null, 'unknown'], ['1', '2'])).toEqual({ code: null, ambiguous: false });
  });
  it('keeps the accessible country list aligned to mapped codes', () => {
    const codes = [...new Set(world.features.map(feature => feature.properties.iso).filter(code => /^[A-Z]{3}$/.test(code) && code !== 'ALL'))].sort();
    expect(countries.map(country => country.code).sort()).toEqual(codes);
    for (const country of countries) expect(country.center[0] >= -180 && country.center[0] <= 180 && country.center[1] >= -90 && country.center[1] <= 90).toBe(true);
  });
});

