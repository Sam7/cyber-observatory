import { expect, test } from '@playwright/test';
import { incidentPageSlug } from '../../src/domain/incident-path';

test('serves the real release, incident detail and source links without mocked data', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Daily cyber brief' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Regional coverage' })).toContainText('New Zealand');
  await expect(page.getByText('Pilot snapshot')).toHaveCount(0);
  const trackRecord = page.getByRole('region', { name: 'Incident track record' });
  await expect(trackRecord).toBeVisible();
  await expect(trackRecord.getByRole('heading', { name: 'MediSecure Ltd' })).toHaveCount(1);
  await expect(trackRecord.getByRole('heading', { name: 'Waikato District Health Board' })).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Official notices', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Official notices and source coverage/ })).toBeVisible();
  await page.getByRole('button', { name: '30 days' }).click();
  await expect(page.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Show all incidents' }).click();
  await page.screenshot({ path: testInfo.outputPath('real-release-overview.png'), fullPage: true, scale: 'css' });
  await page.getByRole('searchbox', { name: 'Search the incident archive' }).fill('Waikato');
  await page.getByRole('button', { name: 'Find incidents' }).click();
  await expect(page).toHaveURL(/country=ALL&days=0&q=Waikato/);
  await expect(page.getByRole('button', { name: /Waikato District Health Board/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /MediSecure/ })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Daily cyber brief' })).toBeVisible();
  for (const [id, name, evidence] of [
    ['incident-medisecure-2024', 'MediSecure Ltd', 'MediSecure data breach'],
    ['incident-waikato-dhb-2021', 'Waikato District Health Board', 'Ministry of Health Annual Report 2020/21'],
  ]) {
    await page.goto(`/?country=ALL&days=0&incident=${id}`);
    const inspector = page.locator('aside.detail');
    await expect(inspector.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(inspector.getByRole('link', { name: new RegExp(evidence) })).toHaveAttribute('href', /^https:\/\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
    await page.goto(`/incidents/${incidentPageSlug(id)}/`);
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: evidence, exact: true })).toHaveAttribute('href', /^https:\/\//);
  }
});

test('switches globe treatments and isolates unavailable threat activity', async ({ page }, testInfo) => {
  await page.goto('/?pane=map&country=ALL&days=0');
  const relief = page.getByRole('button', { name: 'Earth relief' });
  await expect(relief).toBeEnabled();
  await expect(relief).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: testInfo.outputPath('relief-globe.png'), scale: 'css' });
  await relief.click();
  await expect(relief).toHaveAttribute('aria-pressed', 'false');
  await page.screenshot({ path: testInfo.outputPath('vector-globe.png'), scale: 'css' });
  await page.getByRole('button', { name: 'Threat activity' }).click();
  await expect(page.getByText('Threat activity is unavailable.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Incident impact' }).click();
  await expect(page.getByRole('heading', { name: 'Incident geography' })).toBeVisible();
  await expect(page).toHaveURL(/country=ALL/);
});
