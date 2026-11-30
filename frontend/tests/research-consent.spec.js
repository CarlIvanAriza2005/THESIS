import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { CONSENT_API, TEST_ACCOUNTS, TEST_PASSWORD, TEST_CONSENT_DOCUMENT } from './support/research-consent-fixture.js';

// One "I agree" button (author decision 2026-11-26): no checkboxes, no decline button.
const agreeButton = page => page.getByRole('button', { name: 'I agree', exact: true });
async function signIn(page, email) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
async function sessionToken(page) {
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('logic-lab-session')).token);
}
async function consentStatus(request, token) {
  const response = await request.get(`${CONSENT_API}/research/consent`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.status()).toBe(200);
  return response.json();
}

test('existing account sees the consent and agrees with one I agree button; acceptance survives reload', async ({ page, request }) => {
  const consentPosts = [];
  page.on('request', req => {
    if (req.method() === 'POST' && req.url() === `${CONSENT_API}/research/consent`) consentPosts.push(req.postDataJSON());
  });
  await signIn(page, TEST_ACCOUNTS.existing);
  await expect(page).toHaveURL(/\/consent$/);
  await expect(page.getByRole('heading', { name: 'Research consent', exact: true })).toBeVisible();
  await expect(page.getByText(TEST_CONSENT_DOCUMENT.content.researchConsent.purpose, { exact: true })).toBeVisible();
  await expect(page.getByText(TEST_CONSENT_DOCUMENT.content.privacyAcknowledgment.aiProcessing, { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Decline/ })).toHaveCount(0);
  await expect(page.getByTestId('consent-agree')).toContainText('18 years of age or older');
  const agree = agreeButton(page);
  await expect(agree).toBeEnabled();
  const token = await sessionToken(page);
  expect((await consentStatus(request, token)).accepted).toBe(false);
  expect(consentPosts).toEqual([]);
  await agree.click();
  await expect(page).toHaveURL(/\/app$/);
  expect(consentPosts).toEqual([{
    researchConsent: true,
    privacyAcknowledged: true,
    version: TEST_CONSENT_DOCUMENT.version,
    documentHash: TEST_CONSENT_DOCUMENT.hash,
  }]);
  const saved = await consentStatus(request, token);
  expect(saved.accepted).toBe(true);
  expect(saved.acceptedAt).toEqual(expect.any(String));
  await page.reload();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/consent');
  await expect(page).toHaveURL(/\/consent$/);
  await expect(page.getByRole('status')).toContainText('You agreed on');
  await expect(agreeButton(page)).toHaveCount(0);
  expect((await consentStatus(request, token)).acceptedAt).toBe(saved.acceptedAt);
});

test('newly registered account is gated and cannot bypass consent through a protected URL', async ({ page, request }) => {
  const email = `consent-new-${randomUUID()}@example.test`;
  await page.goto('/login');
  await page.getByRole('link', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Full name').fill('Consent Test Student');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD);
  await page.getByLabel('Confirm password').fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  // Registration signs the new account in; the consent gate then takes over.
  await expect(page).toHaveURL(/\/consent$/);
  await expect(agreeButton(page)).toBeVisible();
  const token = await sessionToken(page);
  const blocked = await request.get(`${CONSENT_API}/progress`, { headers: { Authorization: `Bearer ${token}` } });
  expect(blocked.status()).toBe(403);
  expect((await blocked.json()).error.code).toBe('RESEARCH_CONSENT_REQUIRED');
  await page.goto('/exercises');
  await expect(page).toHaveURL(/\/consent$/);
  expect((await consentStatus(request, token)).accepted).toBe(false);
});

test('not clicking I agree saves nothing, and every page stays behind the consent', async ({ page, request }) => {
  await signIn(page, TEST_ACCOUNTS.decline);
  await expect(page).toHaveURL(/\/consent$/);
  const token = await sessionToken(page);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/consent$/);
  const status = await consentStatus(request, token);
  expect(status.accepted).toBe(false);
  expect(status.acceptedAt).toBeNull();
});

test('save failure keeps the gate closed and permits an explicit retry', async ({ page, request }) => {
  await signIn(page, TEST_ACCOUNTS.saveError);
  await expect(page).toHaveURL(/\/consent$/);
  const token = await sessionToken(page);
  const failed = page.waitForResponse(response => response.url() === `${CONSENT_API}/research/consent` && response.request().method() === 'POST');
  await agreeButton(page).click();
  expect((await failed).status()).toBe(500);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/consent$/);
  expect((await consentStatus(request, token)).accepted).toBe(false);
  await agreeButton(page).click();
  await expect(page).toHaveURL(/\/app$/);
  expect((await consentStatus(request, token)).accepted).toBe(true);
});

test('status failure blocks protected content until the real API succeeds on retry', async ({ page }) => {
  const failed = page.waitForResponse(response => response.url() === `${CONSENT_API}/research/consent` && response.status() === 500);
  await signIn(page, TEST_ACCOUNTS.statusError);
  await failed;
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: "You're in. Welcome to Logic Lab." })).not.toBeVisible();
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page).toHaveURL(/\/consent$/);
  await expect(agreeButton(page)).toBeVisible();
});
