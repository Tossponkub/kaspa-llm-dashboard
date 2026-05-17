// @ts-check
const { test, expect } = require('@playwright/test');

/**
 * KASPA LLM Dashboard — End-to-End Tests
 *
 * These tests verify the static dashboard against a real Google Sheet.
 * They run in CI after every push to ensure deploys don't ship a broken UI.
 *
 * Test design principles:
 *  - Each test is independent (no shared state)
 *  - Network-dependent assertions use generous timeouts (Sheet fetch ~3-5s)
 *  - Selectors target stable IDs, not fragile text content
 */

const DASHBOARD_PATH = '/dashboard.html';
const SHEET_LOAD_TIMEOUT = 15_000;

test.describe('Landing page (index.html)', () => {
  test('renders project portal with links to dashboard and chat', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/KASPA RAG/i);
    await expect(page.locator('h1')).toContainText('KASPA RAG');

    // Both navigation cards present
    await expect(page.locator('a[href="./dashboard.html"]')).toBeVisible();
    await expect(page.locator('a[href="./chat.html"]')).toBeVisible();
  });

  test('navigates to dashboard when card clicked', async ({ page }) => {
    await page.goto('/');
    await page.locator('a[href="./dashboard.html"]').click();
    await expect(page).toHaveURL(/dashboard\.html$/);
    await expect(page.locator('h1')).toContainText('Performance Dashboard');
  });
});

test.describe('Dashboard page (dashboard.html)', () => {
  test('page structure: header, status bar, all chart containers', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);

    // Header
    await expect(page.locator('.brand-text h1')).toContainText('KASPA LLM Performance Dashboard');

    // Status bar elements
    await expect(page.locator('#statusDot')).toBeVisible();
    await expect(page.locator('#statusText')).toBeVisible();
    await expect(page.locator('#totalRecords')).toBeVisible();
    await expect(page.locator('#totalColumns')).toBeVisible();

    // All 3 chart canvases mounted
    await expect(page.locator('#chartHistogram')).toBeAttached();
    await expect(page.locator('#chartErrorBar')).toBeAttached();
    await expect(page.locator('#chartBar')).toBeAttached();

    // Data container
    await expect(page.locator('#dataContainer')).toBeVisible();
  });

  test('loads Chart.js library successfully', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    const chartLoaded = await page.evaluate(() => typeof window.Chart !== 'undefined');
    expect(chartLoaded).toBe(true);
  });

  test('fetches data from Google Sheet and updates status to "เชื่อมต่อสำเร็จ"', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    await expect(page.locator('#statusText')).toContainText('เชื่อมต่อสำเร็จ', {
      timeout: SHEET_LOAD_TIMEOUT,
    });
  });

  test('Total Records counter > 0 after data loads', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    await page.waitForFunction(
      () => {
        const el = document.getElementById('totalRecords');
        const n = parseInt(el?.textContent || '0', 10);
        return n > 0;
      },
      null,
      { timeout: SHEET_LOAD_TIMEOUT }
    );
  });

  test('renders evaluation table with rows', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    const rows = page.locator('#dataContainer table tbody tr');
    await expect(rows.first()).toBeVisible({ timeout: SHEET_LOAD_TIMEOUT });
    expect(await rows.count()).toBeGreaterThan(0);
  });

  test('histogram canvas is drawn (non-empty pixels)', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);

    // Wait for data to load first
    await expect(page.locator('#statusText')).toContainText('เชื่อมต่อสำเร็จ', {
      timeout: SHEET_LOAD_TIMEOUT,
    });
    // Give Chart.js a moment to paint
    await page.waitForTimeout(800);

    const hasPixels = await page.evaluate(() => {
      const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('chartHistogram'));
      if (!canvas) return false;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // At least 1% of pixels should be non-transparent
      let drawn = 0;
      for (let i = 3; i < img.data.length; i += 4) {
        if (img.data[i] > 0) drawn++;
      }
      return drawn > (img.data.length / 4) * 0.01;
    });
    expect(hasPixels).toBe(true);
  });

  test('all three figure captions populated after load', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    await expect(page.locator('#statusText')).toContainText('เชื่อมต่อสำเร็จ', {
      timeout: SHEET_LOAD_TIMEOUT,
    });

    // Each caption should mention "Figure"
    await expect(page.locator('#captionHistogram')).toContainText(/Figure 1/);
    await expect(page.locator('#captionBar')).toContainText(/Figure 2/);
    await expect(page.locator('#captionErrorBar')).toContainText(/Figure 3/);
  });

  test('refresh button reloads data', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    await expect(page.locator('#statusText')).toContainText('เชื่อมต่อสำเร็จ', {
      timeout: SHEET_LOAD_TIMEOUT,
    });

    await page.locator('button:has-text("Refresh")').click();
    // Status briefly switches to loading
    // (We don't assert intermediate state — just verify final ok state)
    await expect(page.locator('#statusText')).toContainText('เชื่อมต่อสำเร็จ', {
      timeout: SHEET_LOAD_TIMEOUT,
    });
  });
});

test.describe('Security headers (CSP)', () => {
  test('dashboard ships Content-Security-Policy meta tag', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toBeTruthy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain('cdn.jsdelivr.net');
    expect(csp).toContain('docs.google.com');
  });

  test('dashboard ships X-Content-Type-Options nosniff', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    const xcto = await page.locator('meta[http-equiv="X-Content-Type-Options"]').getAttribute('content');
    expect(xcto).toBe('nosniff');
  });

  test('no console errors on initial page load', async ({ page }) => {
    const errors = /** @type {string[]} */ ([]);
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(DASHBOARD_PATH);
    await expect(page.locator('#statusText')).toContainText('เชื่อมต่อสำเร็จ', {
      timeout: SHEET_LOAD_TIMEOUT,
    });
    // CSP "blocked" warnings about external fonts can appear as errors in some
    // browsers — filter those out and only fail on application errors
    const appErrors = errors.filter(
      (e) => !/Content Security Policy|Refused to load/i.test(e)
    );
    expect(appErrors).toEqual([]);
  });
});

test.describe('Accessibility smoke test', () => {
  test('main heading is exactly one <h1>', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    expect(await page.locator('h1').count()).toBe(1);
  });

  test('html lang attribute is set to th', async ({ page }) => {
    await page.goto(DASHBOARD_PATH);
    const lang = await page.locator('html').getAttribute('lang');
    expect(lang).toBe('th');
  });
});
