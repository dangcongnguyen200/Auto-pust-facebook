import { test, expect } from '@playwright/test';

test('content navigation', async ({ page }) => {
  // Login first
  await page.goto('/login');
  await page.fill('input[name="email"]', 'owner@test.local');
  await page.fill('input[name="password"]', 'Test@1234');
  await page.click('button[type="submit"]');
  await page.waitForURL('/dashboard');

  // Navigate to content
  await page.click('text=Content');
  await page.waitForURL('/content');

  // Verify content list is visible
  await expect(page.locator('.content-list')).toBeVisible();

  // Create new content
  await page.click('text=Create Content');
  await page.waitForURL('/content/new');

  await page.fill('input[name="title"]', 'Test Content');
  await page.fill('textarea[name="prompt"]', 'Write about marketing');
  await page.click('button[type="submit"]');
  await page.waitForURL('/content');

  // Verify content created
  await expect(page.locator('.content-item')).toContainText('Test Content');

  // Edit content
  await page.click(`text=Edit`);
  await page.fill('input[name="title"]', 'Updated Content');
  await page.click('button[type="submit"]');
  await expect(page.locator('.content-item')).toContainText('Updated Content');

  // Delete content
  await page.click(`text=Delete`);
  await page.acceptDialog();
  await expect(page.locator('.content-item')).not.toContainText('Test Content');
});