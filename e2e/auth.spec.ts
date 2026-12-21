import { expect, test, type Page } from '@playwright/test';

// Needs the backend running with the development seed (admin/admin) at API_BASE_URL.
// Enabled with E2E_WITH_BACKEND=1 (CI frontend job doesn't start the backend yet).
test.skip(!process.env.E2E_WITH_BACKEND, 'set E2E_WITH_BACKEND=1 with the backend running');

const uid = () => `e2e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = 'correct-horse-battery-9';

async function register(page: Page, role: 'teacher' | 'student') {
  const username = uid();
  await page.goto('/en/register');
  await page.getByText(role === 'teacher' ? 'Teacher or mentor' : 'Student', { exact: true }).click();
  await page.getByLabel('Full name').fill(`Test ${role}`);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(`${username}@example.test`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: /^Create (teacher|student) account$/ }).click();
  await page.waitForURL(`**/en/${role}`);
  return username;
}

test('signed-out users are sent to login; BFF refuses without a session', async ({ page, request }) => {
  await page.goto('/en/admin');
  await expect(page).toHaveURL(/\/en\/login$/);
  const res = await request.get('/api/v1/admin/overview');
  expect(res.status()).toBe(401);
});

test('teacher registers, sees the 3-panel workspace, and chat reports AI not configured', async ({ page }) => {
  await register(page, 'teacher');
  await expect(page.getByRole('link', { name: 'Create course' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Assistant' })).toBeVisible();
  await page.getByLabel(/Describe the course/).fill('Hello');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /administrator needs to activate/ })).toBeVisible();
});

test('student cannot reach teacher or admin areas (UX redirect + backend 403)', async ({ page }) => {
  await register(page, 'student');
  await page.goto('/en/teacher');
  await expect(page).toHaveURL(/\/en\/student$/);
  const res = await page.request.get('/api/v1/admin/users');
  expect(res.status()).toBe(403);
  const body = await res.text();
  expect(body).not.toContain('passwordHash');
});

test('dev admin signs in and sees AI models without credentials', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('admin');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/en/admin');
  await page.getByRole('link', { name: 'AI models' }).click();
  await expect(page.getByRole('heading', { name: 'Gemini Flash 3.5' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'GPT Sol' })).toBeVisible();
  const html = await page.content();
  expect(html).not.toMatch(/AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}/);
});

test('bad credentials show a generic error', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByLabel('Username').fill('nobody_here');
  await page.getByLabel('Password').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('form').getByRole('alert')).toBeVisible();
});

test('guest home: course guide shows the free-question allowance and the server decides', async ({ page }) => {
  await page.goto('/en');
  await expect(page.getByRole('heading', { name: 'What do you want to learn?' })).toBeVisible();
  await expect(page.getByText(/\d of 5 free questions left/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign up free' })).toBeVisible();
  await page.getByLabel('Ask what you want to learn…').fill('I want to learn physics');
  await page.getByRole('button', { name: 'Send' }).click();
  // No model is active in local dev: the guest gets a clear message and is not charged.
  await expect(page.getByRole('alert').filter({ hasText: /administrator needs to activate/ })).toBeVisible();
  const cookies = await page.context().cookies();
  const guest = cookies.find((c) => c.name.endsWith('m3g'));
  expect(guest?.httpOnly).toBe(true);
});
