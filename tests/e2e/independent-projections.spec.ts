import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

async function interceptProjection(page: Page, root: string, prefix: string, data: unknown) {
  const body = JSON.stringify(data);
  const sha256 = createHash('sha256').update(body).digest('hex');
  await page.route('**' + root + 'manifest.json', route => route.fulfill({ json: { version: 1, sha256 } }));
  await page.route('**' + root + prefix + '-' + sha256 + '.json', route => route.fulfill({ contentType: 'application/json', body }));
}

if (process.env.VITE_OFFICIAL_NOTICES_URL === '/fixture/notices/') {
  test('independently loads and ages notices without changing the reviewed snapshot', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-15T03:00:00Z'));
    const source = {
      id: 'nz-ncsc-news', status: 'ok', checkedAt: '2026-12-15T02:00:00Z', lastSuccess: '2026-12-15T02:00:00Z',
      records: [{ id: 'fixture', day: '2026-12-14', label: 'Synthetic notice for testing', url: 'https://www.ncsc.govt.nz/news/synthetic' }],
    };
    await interceptProjection(page, '/fixture/notices/', 'notices', { version: 1, sources: [source] });
    await page.goto('/');
    await expect(page.getByText('2 records in this snapshot')).toBeVisible();
    const freshness = page.getByRole('region', { name: 'Official source freshness' });
    await expect(freshness).toContainText('Last success 2026-12-15 UTC');
    await expect(freshness.getByText('Synthetic notice for testing')).toHaveCount(0);
    await page.getByRole('link', { name: /Official notices and source coverage/ }).click();
    await expect(page.getByRole('link', { name: /Synthetic notice for testing/ })).toBeVisible();
    await interceptProjection(page, '/fixture/notices/', 'notices', {
      version: 1, sources: [{ ...source, checkedAt: '2026-12-16T02:00:00Z', status: 'error' }],
    });
    await page.clock.setFixedTime(new Date('2026-12-16T03:00:00Z'));
    await page.reload();
    await expect(page.getByRole('link', { name: /Synthetic notice for testing/ })).toBeVisible();
    await expect(page.getByText(/latest check failed/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Synthetic notice for testing/ })).toHaveCount(1);
    await page.goto('/');
    await expect(freshness).toContainText('Last success 2026-12-15 UTC · latest check failed');
    await expect(page.getByText('2 records in this snapshot')).toBeVisible();
  });
}

if (process.env.VITE_THREAT_ACTIVITY_URL === '/fixture/activity/') {
  test('reads a country-share release without touching the incident selection', async ({ page }) => {
    await interceptProjection(page, '/fixture/activity/', 'activity', {
      version: 1, provider: 'cloudflare-radar', updatedAt: '2026-12-15T00:00:00Z',
      distributions: [{ direction: 'target', days: 7, from: '2026-12-08', to: '2026-12-14', rows: [{ country: 'AUS', share: 4.5 }] }],
    });
    await page.goto('/?pane=map&country=NZL&days=0');
    await page.getByRole('button', { name: 'Threat activity' }).click();
    const country = page.getByRole('table').getByRole('button', { name: 'Australia' });
    await country.click();
    await expect(country).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('table')).toContainText('4.5');
    await page.getByRole('combobox', { name: 'Period', exact: true }).selectOption('30');
    await expect(page.getByText('This direction and period are unavailable.')).toBeVisible();
    await page.getByRole('button', { name: 'Incident impact' }).click();
    await expect(page).toHaveURL(/country=NZL/);
    await page.getByRole('button', { name: 'Threat activity' }).click();
    await expect(page.getByRole('combobox', { name: 'Period', exact: true })).toHaveValue('30');
  });
}
