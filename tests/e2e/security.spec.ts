import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
function policy(source: string) {
  const value = config.headers.find(entry => entry.source === source)?.headers.find(header => header.key === 'Content-Security-Policy')?.value;
  if (!value) throw new Error(`Missing CSP for ${source}`);
  return value;
}
test('main policy loads the map and blocks an injected inline script', async ({ page }) => {
  await page.route('**/', async route => { const response = await route.fetch(); await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy('/') } }); });
  await page.goto('/');
  await expect(page.getByText('Research prototype.')).toBeVisible();
  const toggle = page.getByRole('group', { name: 'Explore display' });
  if (await toggle.isVisible()) await toggle.getByRole('button', { name: 'Map' }).click();
  await expect(page.getByRole('group', { name: /Interactive globe/ })).toHaveAttribute('data-map-ready', 'true');
  const executed = await page.evaluate(() => {
    const script = document.createElement('script'); script.textContent = 'document.documentElement.dataset.injected = "yes"'; document.head.append(script);
    return document.documentElement.dataset.injected;
  });
  expect(executed).toBeUndefined();
  const externalRequest = await page.evaluate(async () => {
    try { await fetch('https://example.com/'); return 'allowed'; } catch { return 'blocked'; }
  });
  expect(externalRequest).toBe('blocked');
  await expect(page.getByText('Research prototype.')).toBeVisible();
});
test('historical prototype remains available under its separate policy', async ({ page }) => {
  await page.route('**/prototype/', async route => { const response = await route.fetch(); await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': policy('/prototype/(.*)') } }); });
  const response = await page.goto('/prototype/');
  expect(response?.status()).toBe(200);
  await expect(page.locator('canvas').first()).toBeVisible();
});
