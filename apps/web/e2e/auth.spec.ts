import { test, expect, beforeAll, afterAll } from '@playwright/test';

test.beforeAll(async ({ page }) => {
  // Login before tests
  await page.goto('/login');
  await page.fill('input[name="email"]', 'owner@test.local');
  await page.fill('input[name="password"]', 'Test@1234');
  await page.click('button[type="submit"]');
  await page.waitForURL('/dashboard');
});

test('login flow', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('text=Login')).toBeVisible();
  await page.fill('input[name="email"]', 'test@test.com');
  await page.fill('input[name="password"]', 'Test@1234');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/dashboard');
  await expect(page.locator('.topbar')).toBeVisible();
});

test('login fails with wrong credentials', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name="email"]', 'test@test.com');
  await page.fill('input[name="password"]', 'wrongpassword');
  await page.click('button[type="submit"]');
  await expect(page.locator('.error-message')).toBeVisible();
});

test('register flow', async ({ page }) => {
  await page.goto('/register');
  await page.fill('input[name="email"]', 'newuser@test.com');
  await page.fill('input[name="password"]', 'Test@1234');
  await page.fill('input[name="organizationName"]', 'New Org');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/dashboard');
});

test('logout flow', async ({ page }) => {
  await page.click('text=Logout');
  await expect(page).toHaveURL('/login');
});

test('protected route redirects when not logged in', async ({ page }) => {
  await page.goto('/history');
  await expect(page.locator('text=Login')).toBeVisible();
});