import { test, expect } from '@playwright/test';

test.beforeAll(async ({ page }) => {
  // Login before tests
  await page.goto('/login');
  await page.fill('input[name="email"]', 'owner@test.local');
  await page.fill('input[name="password"]', 'Test@1234');
  await page.click('button[type="submit"]');
  await page.waitForURL('/dashboard');
});

test('sidebar navigation - brands', async ({ page }) => {
  await page.click('text=Brands');
  await page.waitForURL('/brands');
  await expect(page.locator('.brands-list')).toBeVisible();
});

test('sidebar navigation - campaigns', async ({ page }) => {
  await page.click('text=Campaigns');
  await page.waitForURL('/campaigns');
  await expect(page.locator('.campaigns-list')).toBeVisible();
});

test('sidebar navigation - monitoring', async ({ page }) => {
  await page.click('text=System Monitoring');
  await page.waitForURL('/monitoring');
  await expect(page.locator('.monitoring-container')).toBeVisible();
});

test('sidebar navigation - settings', async ({ page }) => {
  await page.click('text=Settings');
  await page.waitForURL('/settings');
  await expect(page.locator('.settings-container')).toBeVisible();
  await expect(page.locator('text=Lưu thay đổi')).toBeVisible();
});

test('unknown route shows custom 404', async ({ page }) => {
  await page.goto('/unknown-route');
  // Custom 404 should have main and nav
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('nav')).toBeVisible();
  await expect(page.locator('text=404 — Không tìm thấy trang')).toBeVisible();
});

test('skip-link focus', async ({ page, }) => {
  // Focus first element (skip link)
  await page.focus('a[href="#main-content"]');
  // Press Enter to skip
  await page.keyboard.press('Enter');
  // Should be at main content
  await expect(page.locator('#main-content')).toBeVisible();
});