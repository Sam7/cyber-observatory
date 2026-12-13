import { SaxesParser } from 'saxes';

export const nswNoticesUrl = 'https://www.ipc.nsw.gov.au/privacy/MNDB-scheme/public-notifications';
const headings = ['Agency Public Notification Date', 'Agency Date of Incident', 'Agency Name', 'Agency Public Notification Link'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function noticeDay(text: string): string {
  const match = /^(\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(text);
  const month = match ? months.indexOf(match[2]) + 1 : 0;
  if (!match || !month) throw new Error('Unrecognised NSW notification date');
  const day = `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  const date = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== day) throw new Error('Invalid NSW notification date');
  return day;
}

/** Read only the shaped current-notification table. Linked pages and attributes are not collected. */
export function parseNswNotices(bytes: Uint8Array) {
  if (bytes.byteLength > 500_000) throw new Error('NSW register exceeds size limit');
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const tables = [...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].filter(match => match[0].includes(headings[3]));
  if (tables.length !== 1) throw new Error('Expected one current NSW notification table');
  const parser = new SaxesParser();
  const rows: string[][] = [];
  let row: string[] | undefined;
  let cell: string | undefined;
  let depth = 0;
  parser.on('doctype', () => { throw new Error('Unexpected doctype inside NSW table'); });
  parser.on('opentag', tag => {
    if (++depth > 16 || !['table', 'thead', 'tbody', 'tr', 'th', 'td', 'span', 'strong', 'a'].includes(tag.name)) throw new Error('Unexpected NSW table structure');
    if (tag.name === 'tr') {
      if (row || rows.length >= 150) throw new Error('Unexpected NSW table row');
      row = [];
    }
    if (tag.name === 'td' || tag.name === 'th') {
      if (!row || row.length >= 4 || cell !== undefined) throw new Error('Unexpected NSW table cell');
      cell = '';
    }
  });
  parser.on('text', text => {
    if (cell === undefined) return;
    cell += text;
    if (cell.length > 1000) throw new Error('NSW table cell exceeds size limit');
  });
  parser.on('closetag', tag => {
    --depth;
    if (tag.name === 'td' || tag.name === 'th') {
      row!.push(cell!.replace(/\s+/g, ' ').trim());
      cell = undefined;
    }
    if (tag.name === 'tr') {
      if (row?.length !== 4) throw new Error('Unexpected NSW notification column count');
      rows.push(row);
      row = undefined;
    }
  });
  parser.write(tables[0][0]).close();
  const [header, ...notices] = rows;
  if (!header || !headings.every((heading, i) => heading === header[i]) || !notices.length) throw new Error('NSW notification table header or rows have changed');
  return notices.map(([date, , agency]) => {
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ().&’'–-]{0,159}$/u.test(agency)) throw new Error('Unexpected NSW notification agency name');
    return { day: noticeDay(date), agency };
  }).sort((a, b) => b.day.localeCompare(a.day) || a.agency.localeCompare(b.agency));
}
