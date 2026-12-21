import { expect, test } from '@playwright/test';

test.describe('Arabic browser', () => {
  test.use({ locale: 'ar-EG' });

  test('redirects to Arabic RTL with a nonce CSP', async ({ page }) => {
    const response = await page.goto('/');
    expect(page.url()).toMatch(/\/ar$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("'nonce-");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(response?.headers()['x-powered-by']).toBeUndefined();
  });
});

test('English is LTR', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Explore courses');
});

test('language switcher keeps the page and flips locale', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en/login');
  const switcher = page.getByRole('navigation', { name: 'Language' });
  await switcher.locator('summary').click();
  await switcher.getByRole('link', { name: 'العربية' }).click();
  await expect(page).toHaveURL(/\/ar\/login$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

for (const [path, width] of [['/ar', 1440], ['/en/register', 1440], ['/en/login', 1440], ['/en', 390]] as const) {
  test(`no CSP violations on ${path} at ${width}px (shadcn/Base UI must not emit inline styles)`, async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) violations.push(m.text());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    if (width < 1024) {
      await page.getByRole('button', { name: 'Menu' }).click(); // opens the shadcn Sheet drawer
      await expect(page.getByRole('link', { name: 'Explore courses' })).toBeVisible();
    }
    expect(violations).toEqual([]);
  });
}

test('side menu collapses to icons and expands again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en');
  const nav = page.locator('aside');
  const wide = (await nav.boundingBox())?.width ?? 0;
  await page.getByRole('button', { name: 'Collapse menu' }).click();
  await expect(page.getByRole('button', { name: 'Expand menu' })).toBeVisible();
  expect((await nav.boundingBox())?.width ?? 0).toBeLessThan(80);
  await expect(page.getByRole('link', { name: 'Explore courses' })).toBeVisible(); // still reachable by its label
  await expect(page.getByRole('heading', { name: 'Explore courses' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand menu' }).click();
  expect((await nav.boundingBox())?.width ?? 0).toBeCloseTo(wide, 0);
});

test('side menu appearance sets dark mode and accent color', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en');
  const appearance = page.getByRole('navigation', { name: 'Home' }).getByRole('group', { name: 'Appearance' });
  await appearance.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await appearance.getByRole('radio', { name: 'Red' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'red');
});
