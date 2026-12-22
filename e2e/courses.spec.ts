import { expect, test, type Page } from '@playwright/test';

// Needs the backend running (E2E_WITH_BACKEND=1). No AI call is made: the flow stops before generation.
test.skip(!process.env.E2E_WITH_BACKEND, 'set E2E_WITH_BACKEND=1 with the backend running');

const uid = () => `e2e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function register(page: Page, role: 'teacher' | 'student') {
  const username = uid();
  await page.goto('/en/register');
  await page.getByText(role === 'teacher' ? 'Teacher or mentor' : 'Student', { exact: true }).click();
  await page.getByLabel('Full name').fill(`Test ${role}`);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(`${username}@example.test`);
  await page.getByLabel('Password').fill('correct-horse-battery-9');
  await page.getByRole('button', { name: /^Create (teacher|student) account$/ }).click();
  await page.waitForURL(`**/en/${role}`);
}

test('teacher uploads several references and picks ranges for a new section', async ({ page }) => {
  await register(page, 'teacher');
  await page.goto('/en/teacher/courses/new');
  await page.getByLabel('Course title').fill('E2E Physics');
  await page.getByRole('button', { name: 'Create course' }).click();
  await page.waitForURL(/\/en\/teacher\/courses\/[0-9a-f-]{36}$/);
  const courseUrl = page.url();

  await page.getByRole('button', { name: 'Add section' }).click();
  await expect(page.getByText('What is the section name?')).toBeVisible();
  await page.locator('#m3-section-composer').fill('Motion');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/Add the reference documents/)).toBeVisible();
  await page.locator('input[type=file]').setInputFiles([
    { name: 'motion.txt', mimeType: 'text/plain', buffer: Buffer.from('# Motion\n\nObjects move.\n\n# Friction\n\nFriction slows things down.\n\n# Gravity\n\nThings fall.') },
    { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not really a pdf') },
  ]);

  await expect(page.getByText(/fake\.pdf: Only PDF, DOCX, PPTX and TXT/)).toBeVisible();
  await expect(page.getByText('motion.txt')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/stay inside these documents only/)).toBeVisible();

  // The course's References tab lists the file.
  await page.goto(`${courseUrl}?tab=references`);
  await expect(page.getByText('motion.txt')).toBeVisible();
  await expect(page.getByText('3 sections')).toBeVisible();
});

test('students cannot list or upload course documents through the BFF', async ({ page }) => {
  await register(page, 'student');
  const id = '00000000-0000-4000-8000-000000000000';
  const list = await page.request.get(`/api/v1/courses/${id}/documents`);
  expect(list.status()).toBe(403);
  const up = await page.request.post(`/api/v1/courses/${id}/documents`, {
    headers: { 'content-type': 'application/octet-stream', 'x-file-name': 'a.txt', origin: new URL(page.url()).origin },
    data: Buffer.from('hello'),
  });
  expect(up.status()).toBe(403);
});

test('teacher creates a manual assessment for a section; publishing requires answer keys; no Preview tab at course level', async ({ page }) => {
  await register(page, 'teacher');
  await page.goto('/en/teacher/courses/new');
  await page.getByLabel('Course title').fill('E2E Assessments');
  await page.getByRole('button', { name: 'Create course' }).click();
  await page.waitForURL(/\/en\/teacher\/courses\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('link', { name: 'Preview' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Add section' }).click();
  await page.locator('#m3-section-composer').fill('Inertia');
  await page.getByRole('button', { name: 'Send' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await page.locator('#m3-section-composer').fill('Explain inertia with everyday examples.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('link', { name: /Inertia/ }).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: /Inertia/ }).first().click();
  await page.waitForURL(/\/sections\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('button', { name: 'Add section' })).toBeVisible();

  // Nothing was created automatically.
  const card = page.getByRole('region', { name: 'Assessments' });
  await expect(card.getByText('No assessments for this section yet.')).toBeVisible();
  await card.getByRole('button', { name: 'Create manually' }).click();
  await card.getByLabel('Title').fill('Inertia check');
  await card.getByRole('button', { name: 'Create', exact: true }).click();
  await page.waitForURL(/\/assessments\/[0-9a-f-]{36}$/);

  await page.getByRole('button', { name: 'Add question' }).click();
  await page.getByLabel('Question', { exact: true }).fill('What keeps a puck sliding on ice?');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Every question needs a prompt and an answer key' })).toBeVisible();

  await page.getByLabel('Multiple choice 1').fill('Inertia');
  await page.getByLabel('Multiple choice 2').fill('Friction');
  await page.getByRole('radio', { name: 'Correct answer: Inertia' }).check();
  await expect(page.getByText('Saved').last()).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
});
