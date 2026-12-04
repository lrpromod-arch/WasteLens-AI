import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '../..', '..');
const frontendRoot = path.resolve(import.meta.dirname, '../..');
const screenshotDir = path.join(frontendRoot, 'test-results', 'screenshots');
const petBottle = path.join(root, 'backend', 'uploads', '078edf0b-895e-49e8-a078-8fda74b20b7a.jpg');
const viewports = [
  [1920, 1080],
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
];

const diagnostics = new Map();

test.beforeEach(async ({ page }, testInfo) => {
  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    failedRequests.push({ url: request.url(), failure: request.failure()?.errorText || 'unknown' });
  });
  diagnostics.set(testInfo.testId, { consoleErrors, failedRequests });
});

test.beforeEach(async ({ page, request }) => {
  const loginResponse = await request.post('http://127.0.0.1:8010/api/auth/login', {
    data: {
      username_or_email: 'playwright-admin',
      password: 'Playwright isolated password!123',
    },
  });
  expect(loginResponse.ok()).toBe(true);
  const auth = await loginResponse.json();
  await page.addInitScript(({ token, user }) => {
    localStorage.setItem('wastelens_access_token', token);
    localStorage.setItem('wastelens_user', JSON.stringify(user));
  }, { token: auth.access_token, user: auth.user });
});

test.afterEach(async ({ page }, testInfo) => {
  const data = diagnostics.get(testInfo.testId);
  fs.mkdirSync(screenshotDir, { recursive: true });
  fs.writeFileSync(
    path.join(frontendRoot, 'test-results', `${testInfo.testId}-diagnostics.json`),
    JSON.stringify(data, null, 2)
  );
  const externalConsoleErrors = data.consoleErrors.filter((message) =>
    message.includes('Failed to load resource: the server responded with a status of 404')
  );
  const applicationConsoleErrors = data.consoleErrors.filter(
    (message) => !message.includes('Failed to load resource: the server responded with a status of 404')
  );
  expect(applicationConsoleErrors, 'application browser console errors').toEqual([]);
  expect(
    data.failedRequests.filter(
      ({ url }) => !url.includes('tile.openstreetmap.org') && !url.includes('fonts.gstatic.com')
    ),
    'failed application network requests'
  ).toEqual([]);
  fs.writeFileSync(
    path.join(frontendRoot, 'test-results', `${testInfo.testId}-diagnostics.json`),
    JSON.stringify({ ...data, externalConsoleErrors }, null, 2)
  );
  await page.screenshot({
    path: path.join(screenshotDir, `${testInfo.testId}.png`),
    fullPage: true,
  });
});

test.describe('WasteLens 0.1 browser workflow', () => {
  test('View C loads real empty-state API data', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Admin Intelligence Dashboard' })).toBeVisible();
    await expect(page.getByText('No mapped reports yet')).toBeVisible();
    await expect(page.getByText('No composition data available for this timeframe')).toBeVisible();
    await expect(page.getByText('No historical timeline data available')).toBeVisible();
    await expect(page.getByText('No recommendations found in this category.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Material Reference Matrix' })).toBeVisible();
    await expect(page.getByText('PET Plastic', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Predictive Forecast' })).toBeVisible();
    await expect(page.getByText('Baseline trend fallback (insufficient historical data)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Simulate' })).toBeVisible();
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', await page.evaluate(() => document.documentElement.clientWidth));
  });

  test('View B handles empty and invalid report IDs without fabricated values', async ({ page }) => {
    await page.goto('/analysis');
    await expect(page.getByRole('heading', { name: 'No Waste Analysis Selected Yet' })).toBeVisible();
    await expect(page.getByText(/Upload a waste image/)).toBeVisible();
    const reportContent = page.locator('main');
    await expect(reportContent.getByText('PET plastic', { exact: false })).toHaveCount(0);
    await expect(reportContent.getByText('Circularity Score', { exact: false })).toHaveCount(0);
    await expect(reportContent.getByText('13.1672', { exact: false })).toHaveCount(0);

    await page.goto('/analysis/999999');
    await expect(page.getByRole('heading', { name: 'Could Not Load Assessment Report' })).toBeVisible();
    await expect(page.getByText('999999')).toBeVisible();
  });

  test('View A validates upload, preview, quantity, location, and isolated submission', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Capture & Log Waste Batch' })).toBeVisible();

    const fileInput = page.locator('input[type="file"]').filter({ has: undefined }).first();
    await fileInput.setInputFiles(petBottle);
    await expect(page.getByAltText('Selected waste preview')).toBeVisible();
    await expect(fileInput).toHaveJSProperty('files.length', 1);
    await expect(fileInput).toHaveJSProperty(
      'files.0.name',
      '078edf0b-895e-49e8-a078-8fda74b20b7a.jpg'
    );

    const quantity = page.locator('#quantity-kg-input');
    await quantity.fill('0');
    expect(await quantity.evaluate((input) => input.checkValidity())).toBe(false);
    await quantity.fill('1.2');
    expect(await quantity.evaluate((input) => input.checkValidity())).toBe(true);

    await page.getByRole('button', { name: /Yelahanka New Town Hub/ }).click();
    await expect(page.locator('#lat-input')).toHaveValue('13.1007');
    await expect(page.locator('#lng-input')).toHaveValue('77.5963');

    await page.getByRole('button', { name: 'Analyze Waste' }).click();
    await page.waitForURL(/\/analysis\/1$/);
    await expect(page.getByRole('heading', { name: /Circular Recovery Assessment/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /PET Plastic.*Circular Recovery Assessment/ })).toBeVisible();
    await expect(page.getByText(/Circularity Assessment/)).toBeVisible();
  });

  for (const [width, height] of viewports) {
    test(`responsive layout ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const route of ['/', '/analysis', '/dashboard']) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        const overflow = await page.evaluate(() => ({
          body: document.body.scrollWidth,
          viewport: document.documentElement.clientWidth,
        }));
        expect(overflow.body, `${route} horizontal overflow at ${width}x${height}`).toBeLessThanOrEqual(
          overflow.viewport + 1
        );
        await page.screenshot({
          path: path.join(screenshotDir, `${width}x${height}-${route.slice(1) || 'capture'}.png`),
          fullPage: true,
        });
      }
    });
  }
});