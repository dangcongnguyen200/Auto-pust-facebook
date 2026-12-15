import { test, expect } from '@playwright/test';

test.describe('Accessibility', () => {
  test.beforeAll(async ({ page }) => {
    await page.goto('/');
  });

  test('skip-link is focusable', async ({ page }) => {
    await page.focus('a[href="#main-content"]');
    await expect(page.locator('a[href="#main-content"]')).toHaveClass('sr-only');
  });

  test('main content has main role', async ({ page }) => {
    await expect(page.locator('main')).toHaveRole('main');
  });

  test('each input has associated label', async ({ page }) => {
    // Navigate to settings page
    await page.goto('/settings');
    
    // Find all input elements
    const inputs = page.locator('input');
    const count = await inputs.count();
    
    for (let i = 0; i < count; i++) {
      const input = inputs.nth(i);
      // Check for associated label
      const id = await input.getAttribute('id');
      if (id) {
        const label = page.locator(`label[for="${id}"]`);
        await expect(label).toBeVisible();
      }
    }
  });

  test('main content visible', async ({ page }) => {
    await expect(page.locator('main')).toBeVisible();
  });
});