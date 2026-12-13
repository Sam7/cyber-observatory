import { expect, it } from 'vitest';
import { parseNswNotices } from '../../ingestion/sources/nsw-ipc-notices';

const register = (date: string) => new TextEncoder().encode(`<html><table><thead><tr>
  <th>Agency Public Notification Date</th><th>Agency Date of Incident</th>
  <th>Agency Name</th><th><span>Agency Public Notification Link</span></th>
  </tr></thead><tbody><tr><td><strong>${date}</strong></td><td>25 November 2026</td>
  <td>Example Health &amp; Research</td><td><a href="https://example.org/?user=ignored#tracking">Open notice</a></td>
  </tr></tbody></table><table><tr><td>Expired notices</td></tr></table></html>`);

it('extracts notice dates and agency names without exposing tracked links or incident dates', () => {
  expect(parseNswNotices(register('2 December 2026'))).toEqual([{ day: '2026-12-02', agency: 'Example Health & Research' }]);
  expect(() => parseNswNotices(register('31 November 2026'))).toThrow('Invalid NSW notification date');
});
