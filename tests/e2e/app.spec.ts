import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/data/manifest.json', route => route.fulfill({ json: { state: 'pilot' } }));
});

async function mobilePane(page: Page, pane: 'List' | 'Map') {
  await page.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  const switcher = page.getByRole('group', { name: 'Explore display' });
  if (await switcher.isVisible()) await switcher.getByRole('button', { name: pane }).click();
}

test('guidance views support direct links and legacy anchors', async ({ page }) => {
  await page.goto('/?country=NZL&view=briefings');
  await expect(page.getByRole('heading', { name: 'Understand the risks.' })).toBeVisible();
  await expect(page.getByRole('group', { name: /Interactive globe/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Briefings' })).toHaveAttribute('aria-current', 'page');
  await page.goto('/#protect-yourself');
  await expect(page.getByRole('heading', { name: 'Concerned about a breach?' })).toBeVisible();
  await page.goto('/#threat-briefings');
  await expect(page.getByRole('heading', { name: 'Understand the risks.' })).toBeVisible();
});

test('pilot Coverage describes scope without inventing freshness', async ({ page }, testInfo) => {
  await page.goto('/?country=NZL&days=0&view=coverage');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Coverage' })).toHaveAttribute('aria-current', 'page');
  const coverage = page.getByRole('region', { name: 'Understand the coverage.' });
  await expect(coverage).toContainText('Incidental evidence');
  await expect(coverage).toContainText('SOURCE FRESHNESS');
  await expect(coverage).toContainText('Not recorded');
  await expect(page.getByRole('group', { name: /Interactive globe/ })).toHaveCount(0);
  await coverage.screenshot({ path: testInfo.outputPath('coverage.png') });
  await nav.getByRole('link', { name: 'Incidents' }).click();
  await expect(page.getByRole('combobox', { name: 'Geography' })).toHaveValue('NZL');
  await page.goBack();
  await expect(coverage).toBeVisible();
  await page.reload();
  await expect(coverage).toBeVisible();
  await page.getByRole('link', { name: 'Skip to incident explorer' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#incident-explorer')).toBeFocused();
  await page.goBack();
  await expect(coverage).toBeVisible();
  await nav.getByRole('link', { name: 'Get help' }).click();
  await expect(page.getByRole('region', { name: 'Concerned about a breach?' })).toBeVisible();
});

test('pilot Coverage reports an unavailable dataset instead of zero records', async ({ page }) => {
  await page.route('**/data/pilot.json', route => route.fulfill({ status: 503 }));
  await page.goto('/?view=coverage');
  await expect(page.getByRole('alert')).toContainText('Pilot coverage could not be loaded');
  await expect(page.getByText('PILOT RECORDS')).toHaveCount(0);
});

test('Trends and Incidents are addressable views with shared filters', async ({ page }, testInfo) => {
  await page.goto('/?country=ALL&days=0&sector=Retail&view=trends');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Trends' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', { name: 'Disclosures by month' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Incident feed' })).toBeHidden();
  await expect(page.getByLabel('Sector')).toHaveValue('Retail');
  await page.getByRole('region', { name: 'Disclosure trends' }).screenshot({ path: testInfo.outputPath('trends.png') });
  await nav.getByRole('link', { name: 'Incidents' }).click();
  await expect(page.getByRole('button', { name: /Bunnings/ })).toBeVisible();
  await expect(page.getByLabel('Sector')).toHaveValue('Retail');
  await page.goBack();
  await expect(nav.getByRole('link', { name: 'Trends' })).toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Disclosures by month' })).toBeVisible();
  await expect(page.getByLabel('Sector')).toHaveValue('Retail');
});

test('mobile List and Map share scope and survive history and reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile-specific workspace switch');
  await page.goto('/?country=ALL&days=0');
  const toggle = page.getByRole('group', { name: 'Explore display' });
  await expect(toggle.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Bunnings/ })).toBeVisible();
  await toggle.getByRole('button', { name: 'Map' }).click();
  await expect(page).toHaveURL(/pane=map/);
  const globe = page.getByRole('group', { name: /Interactive globe/ });
  await expect(globe).toBeVisible();
  await expect(globe).toHaveAttribute('data-map-ready', 'true');
  await globe.screenshot({ path: testInfo.outputPath('mobile-map.png') });
  await page.getByRole('button', { name: 'New Zealand', exact: true }).click();
  await toggle.getByRole('button', { name: 'List' }).click();
  await expect(page.getByRole('combobox', { name: 'Geography' })).toHaveValue('NZL');
  await expect(page.getByRole('button', { name: /Woolworths/ })).toBeVisible();
  await page.goBack();
  await expect(toggle.getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(globe).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Geography' })).toHaveValue('NZL');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Incidents' }).click();
  await expect(toggle.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Explore map' }).click();
  await expect(globe).toBeVisible();
});

test('mobile incident detail returns to the same filtered result', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile detail is a separate responsive view');
  await page.goto('/?country=ALL&days=0');
  await page.getByLabel('Find an organisation').fill('Bunnings');
  const record = page.getByRole('button', { name: /Bunnings/ });
  await record.click();
  await expect(page.locator('aside.detail')).toBeFocused();
  await expect(record).toBeHidden();
  await expect(page.getByRole('link', { name: /Public disclosure/ })).toHaveAttribute('href', /^https:\/\//);
  await page.goBack();
  await expect(page.getByLabel('Find an organisation')).toHaveValue('Bunnings');
  await expect(record).toBeFocused();
  await record.click();
  await page.reload();
  await expect(page.getByRole('button', { name: '← Back to results' })).toBeVisible();
  await page.getByRole('button', { name: '← Back to results' }).click();
  await expect(record).toBeFocused();
  await expect(page.getByLabel('Find an organisation')).toHaveValue('Bunnings');
});

test('the observatory makes navigation and incident exploration prominent', async ({ page }, testInfo) => {
  await page.goto('/?country=ALL&days=0');
  await expect(page.getByRole('heading', { name: /A clearer view of cyber incidents/ })).toBeVisible();
  await mobilePane(page, 'Map');
  await expect(page.getByRole('group', { name: /Interactive globe/ })).toHaveAttribute('data-map-ready', 'true');
  await page.getByRole('region', { name: 'Explore the pilot' }).screenshot({ path: testInfo.outputPath('observatory-map.png') });
  await mobilePane(page, 'List');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'Incidents' })).toHaveAttribute('aria-current', 'page');
  const feed = page.getByRole('heading', { name: 'Incident feed' });
  const trend = page.getByRole('heading', { name: 'Disclosures by month' });
  await expect(feed).toBeVisible();
  await expect(trend).toBeHidden();
  await nav.getByRole('link', { name: 'Trends' }).click();
  await expect(page).toHaveURL(/view=trends/);
  await expect(trend).toBeVisible();
  await expect(feed).toBeHidden();
  await nav.getByRole('link', { name: 'Incidents' }).click();
  await expect(feed).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('observatory-top.png') });
  await page.getByRole('region', { name: 'Public disclosures' }).screenshot({ path: testInfo.outputPath('observatory-explorer.png') });
});

test('keyboard users can skip to the explorer and reach map controls', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByText('Research prototype.')).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to incident explorer' });
  await expect(skip).toBeFocused();
  await skip.screenshot({ path: testInfo.outputPath('skip-link.png') });
  await page.keyboard.press('Enter');
  await expect(page.locator('#incident-explorer')).toBeFocused();
  await mobilePane(page, 'Map');
  const map = page.getByRole('group', { name: /Interactive globe with pilot coverage/ });
  await expect(map.getByRole('button', { name: 'Zoom in' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Choose a country' })).toBeVisible();
  await skip.focus();
  const canvas = map.locator('.maplibregl-canvas');
  for (let i = 0; i < 12 && !await canvas.evaluate(element => element === document.activeElement); i++) await page.keyboard.press('Tab');
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveCSS('outline-style', 'solid');
});

test('threat briefings link practical guidance without attributing a specific incident', async ({ page }, testInfo) => {
  await page.goto('/?view=explore');
  await page.getByRole('button', { name: /Bunnings/ }).click();
  await page.getByRole('link', { name: 'Understand common threats ↓' }).click();
  await expect(page).toHaveURL(/view=briefings/);
  const briefings = page.getByRole('region', { name: 'Understand the risks.' });
  await expect(briefings).toContainText('does not establish what happened in any individual incident');
  await expect(briefings.getByRole('link', { name: /supply chain guidance/ })).toHaveAttribute('href', 'https://www.cyber.gov.au/publication/cyber-supply-chain-risk-management');
  await expect(briefings.getByRole('link', { name: /using AI securely/ })).toHaveAttribute('href', 'https://www.cyber.gov.au/publication/small-business-cyber-security-handbook/using-ai-securely-in-your-business');
  await briefings.screenshot({ path: testInfo.outputPath('briefings.png') });
  await page.getByRole('link', { name: 'find local help' }).click();
  await expect(page).toHaveURL(/view=help/);
  await expect(page.getByRole('region', { name: 'Concerned about a breach?' })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByText('Original sources')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('pilot custom dates coordinate the feed and remain in the URL', async ({ page }) => {
  await page.goto('/?country=ALL');
  await page.getByRole('combobox', { name: 'Disclosure period' }).selectOption('custom');
  await page.getByLabel('From date').fill('2025-01-01');
  await page.getByLabel('To date').fill('2025-12-31');
  await page.getByRole('button', { name: 'Apply dates' }).click();
  await expect(page).toHaveURL(/from=2025-01-01&to=2025-12-31/);
  await expect(page.getByRole('button', { name: /Qantas/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Bunnings/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('From date')).toHaveValue('2025-01-01');
  await expect(page.getByRole('button', { name: /Qantas/ })).toBeVisible();
});

test('pilot filters, evidence and caveats stay in sync', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?view=explore');
  await expect(page.getByText('Research prototype.')).toBeVisible();
  await expect(page.getByText('Manually curated · not live')).toBeVisible();
  await expect(page.getByRole('button', { name: /Bunnings/ })).toBeVisible();
  await page.getByRole('button', { name: /Bunnings/ }).click();
  await expect(page.getByText('Original sources')).toBeVisible();
  if (testInfo.project.name === 'mobile') await expect(page.getByText('Original sources')).toBeInViewport();
  await expect(page.getByRole('link', { name: /Public disclosure/ })).toHaveAttribute('href', /^https:\/\//);
  await expect(page.getByRole('link', { name: 'Guidance if you are affected ↓' })).toHaveAttribute('href', /view=help/);
  await page.getByRole('link', { name: 'Guidance if you are affected ↓' }).click();
  await expect(page.getByRole('region', { name: 'Concerned about a breach?' })).toContainText('This site does not ask for or check your email address.');
  await page.goBack();
  await expect(page.getByText('Original sources')).toBeVisible();
  if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: '← Back to results' }).click();
  await page.getByLabel('Find an organisation').fill('no organisation matches');
  await expect(page.getByText('No matching pilot records.')).toBeVisible();
  await expect(page.getByText('Follow the evidence.')).toBeVisible();
  await page.getByLabel('Find an organisation').fill('');
  await page.getByRole('combobox', { name: 'Geography' }).selectOption('NZL');
  await expect(page.getByRole('button', { name: /Woolworths/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Bunnings/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Historical globe prototype/ })).toHaveAttribute('href', './prototype/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('shows an explicit error if the dataset cannot be loaded', async ({ page }) => {
  await page.route('**/data/pilot.json', route => route.fulfill({ status: 503 }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
});


test('rejects malformed pilot data', async ({ page }) => {
  await page.route('**/data/pilot.json', route => route.fulfill({ json: {} }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
});


test('time, sector and URL navigation coordinate the feed and trend', async ({ page }) => {
  await page.goto('/?days=0&country=ALL');
  await expect(page.getByLabel('Disclosure period')).toHaveValue('0');
  await page.getByLabel('Sector').selectOption('Retail');
  await expect(page).toHaveURL(/sector=Retail/);
  await expect(page.getByRole('button', { name: /Bunnings/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Qantas/ })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Trends' }).click();
  await expect(page.getByRole('heading', { name: 'Disclosures by month' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Incidents' }).click();
  await page.getByRole('button', { name: /Bunnings/ }).click();
  await expect(page).toHaveURL(/incident=bunnings-2026-12/);
  await page.goBack();
  await expect(page.getByText('Follow the evidence.')).toBeVisible();
  await page.goForward();
  await expect(page.getByText('Original sources')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Original sources')).toBeVisible();
});

test('unknown deep-link filters and incidents are explained', async ({ page }) => {
  await page.goto('/?sector=Missing&incident=not-found&days=');
  await expect(page.getByLabel('Sector')).toHaveValue('Missing');
  await expect(page.getByRole('option', { name: 'Unavailable sector: Missing' })).toBeAttached();
  await expect(page.getByLabel('Disclosure period')).toHaveValue('30');
  await expect(page.getByRole('heading', { name: 'Incident unavailable' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByText('Follow the evidence.')).toBeVisible();
});


test('geographic controls coordinate with the incident selection', async ({ page }) => {
  await page.goto('/?view=explore');
  await mobilePane(page, 'Map');
  const region = page.getByRole('button', { name: 'New Zealand', exact: true });
  await expect(page.getByRole('group', { name: /Interactive globe/ })).toHaveAttribute('data-map-ready', 'true');
  await expect(region).toBeVisible();
  await region.click();
  await expect(page.getByRole('combobox', { name: 'Geography' })).toHaveValue('NZL');
  await expect(page).toHaveURL(/country=NZL/);
  await expect(region).toHaveAttribute('aria-pressed', 'true');
  await mobilePane(page, 'List');
  await expect(page.getByRole('button', { name: /Woolworths/ })).toBeVisible();
  await expect(page.getByText('The map or its boundaries could not load.')).toHaveCount(0);
});

test('unmonitored countries are selectable without implying zero incidents', async ({ page }) => {
  await page.goto('/?view=explore');
  await mobilePane(page, 'Map');
  await page.getByLabel('Choose a country').selectOption('USA');
  await expect(page).toHaveURL(/country=USA/);
  await expect(page.getByText('USA is not monitored in this pilot.')).toBeVisible();
  await expect(page.getByText('MATCHING RECORDS', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Choose a country')).toHaveValue('USA');
  await expect(page.getByText('USA is not monitored in this pilot.')).toBeVisible();
});

test('NZ region navigation preserves uncertainty and supports deep links', async ({ page }) => {
  await page.goto('/?country=NZL');
  await mobilePane(page, 'Map');
  const map = page.getByRole('group', { name: /Interactive globe/ });
  await expect(map).toHaveAttribute('data-region-ready', 'true');
  await page.getByLabel('Choose NZ region').selectOption('NZ-REGC-02');
  await expect(page).toHaveURL(/region=NZ-REGC-02/);
  await expect(page.getByText('Regional impact is not established in this pilot.')).toBeVisible();
  await expect(page.getByText('MATCHING RECORDS', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Choose NZ region')).toHaveValue('NZ-REGC-02');
  await page.getByLabel('Choose NZ region').selectOption('');
  await page.goBack();
  await expect(page.getByLabel('Choose NZ region')).toHaveValue('NZ-REGC-02');
  await page.getByLabel('Choose NZ region').selectOption('');
  await mobilePane(page, 'List');
  await expect(page.getByText('MATCHING RECORDS', { exact: true })).toBeVisible();
});


test('clicking an NZ region selects it without assigning unsourced incidents', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Coordinate-based globe check uses the desktop viewport');
  await page.goto('/?country=NZL');
  const globe = page.getByRole('group', { name: /Interactive globe/ });
  await expect(globe).toHaveAttribute('data-region-ready', 'true');
  const bounds = await globe.boundingBox();
  if (!bounds) throw new Error('Globe is unavailable');
  await globe.click({ position: { x: bounds.width / 2 + 29, y: 243 } });
  await expect(page).toHaveURL(/region=NZ-REGC-\d{2}/);
  await expect(page.getByText('Regional impact is not established in this pilot.')).toBeVisible();
});

test('restores a hidden pilot claim and provides a direct incident link', async ({ page }, testInfo) => {
  await page.goto('/?country=NZL&region=NZ-REGC-02&incident=mind-2026-12');
  await expect(page.getByText('outside the current filters')).toBeVisible();
  await page.getByRole('region', { name: 'Public disclosures' }).screenshot({ path: testInfo.outputPath('link-recovery.png') });
  await page.getByRole('button', { name: 'Show selected incident' }).click();
  await expect(page.getByRole('heading', { name: 'Mind Australia' })).toBeVisible();
  await expect(page.locator('aside.detail').getByText('Unverified claim', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Link to this incident' })).toHaveAttribute('href', '/?country=ALL&days=0&claims=1&incident=mind-2026-12');
});

test('Australian state navigation retains the pilot regional uncertainty', async ({ page }, testInfo) => {
  await page.goto('/?country=AUS&region=AU-STE-1');
  await mobilePane(page, 'Map');
  const globe = page.getByRole('group', { name: /Interactive globe/ });
  await expect(globe).toHaveAttribute('data-au-ready', 'true');
  await expect(page.getByLabel('Choose Australian state or territory')).toHaveValue('AU-STE-1');
  await expect(page.getByText('Regional impact is not established in this pilot.')).toBeVisible();
  await globe.screenshot({ path: testInfo.outputPath('australia.png') });
  if (testInfo.project.name === 'desktop') {
    const bounds = await globe.boundingBox();
    if (!bounds) throw new Error('Globe is unavailable');
    await globe.click({ position: { x: bounds.width / 2 + 42, y: 235 } });
    await expect(page.getByLabel('Choose Australian state or territory')).toHaveValue('AU-STE-3');
  }
  await page.getByLabel('Choose Australian state or territory').selectOption('AU-STE-2');
  await expect(page).toHaveURL(/region=AU-STE-2/);
  await page.reload();
  await expect(page.getByLabel('Choose Australian state or territory')).toHaveValue('AU-STE-2');
});

test('loads regional boundaries only when their country is selected', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => { if (request.url().includes('/geography/') && request.url().endsWith('.geojson')) requests.push(new URL(request.url()).pathname); });
  await page.goto('/?country=ALL');
  await mobilePane(page, 'Map');
  const globe = page.getByRole('group', { name: /Interactive globe/ });
  await expect(globe).toHaveAttribute('data-map-ready', 'true');
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'New Zealand', exact: true }).click();
  await expect(globe).toHaveAttribute('data-region-ready', 'true');
  expect(requests.filter(path => path.endsWith('nz-regions-2025.geojson'))).toHaveLength(1);
  expect(requests.filter(path => path.endsWith('au-states-2021.geojson'))).toHaveLength(0);
  await page.getByRole('button', { name: 'Australia', exact: true }).click();
  await expect(globe).toHaveAttribute('data-au-ready', 'true');
  expect(requests.filter(path => path.endsWith('au-states-2021.geojson'))).toHaveLength(1);
  await page.getByRole('button', { name: 'New Zealand', exact: true }).click();
  await expect(page.getByLabel('Choose NZ region')).toBeVisible();
  expect(requests.filter(path => path.endsWith('nz-regions-2025.geojson'))).toHaveLength(1);
});

test('keeps geographic selectors usable if a regional asset fails', async ({ page }) => {
  await page.route('**/geography/au-states-2021.geojson', route => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/?view=explore');
  await mobilePane(page, 'Map');
  await expect(page.getByText('The map or its boundaries could not load.')).toBeVisible();
  await page.getByLabel('Choose Australian state or territory').selectOption('AU-STE-1');
  await expect(page.getByText('Regional impact is not established in this pilot.')).toBeVisible();
  await expect(page).toHaveURL(/region=AU-STE-1/);
});
