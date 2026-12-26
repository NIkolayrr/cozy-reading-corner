import type { Page } from '@playwright/test';
import { libraryKey } from '../../src/data/library.ts';
import { expect, signInWithGoogle, test } from './fixtures.ts';

async function holdChunk(page: Page, name: string) {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/assets/${name}-*.js`, async route => {
    await pending;
    await route.continue();
  }, { times: 1 });
  return release;
}

test('covers the viewport while opening the shelf and respects reduced motion', async ({ page }) => {
  const release = await holdChunk(page, 'Bookshelf');
  const loader = page.locator('.shelf-loader');
  try {
    await page.goto('/bookshelf', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status')).toHaveText('Opening your shelf');
    await expect(page.locator('.site-header')).toBeHidden();
    await expect(loader.locator('.loader-book')).toBeVisible();
    expect(await loader.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
    await expect(loader.locator('.loader-turn')).toHaveCSS('animation-name', 'turn-page');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => loader.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  } finally {
    release();
  }
  await expect(page.locator('#book-count')).toBeVisible();
  await expect(loader).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('keeps the loading screen up during account sync and removes it when ready', async ({ page }) => {
  await signInWithGoogle(page);
  const release = await holdChunk(page, 'cloudLibrary');
  const syncing = page.waitForRequest('**/assets/cloudLibrary-*.js');
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await syncing;
    await expect(page.getByRole('status')).toHaveText('Opening your shelf');
    await expect(page.locator('.site-header')).toBeHidden();
  } finally {
    release();
  }
  await expect(page.locator('#book-count')).toBeVisible();
  await expect(page.locator('.shelf-loader')).toHaveCount(0);
});

test('shows a usable retry action when opening a local shelf fails', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(key => localStorage.setItem(key, 'invalid library'), libraryKey);
  await page.goto('/bookshelf');
  await expect(page.getByRole('status')).toContainText('Couldn’t open your shelf');
  await expect(page.locator('.shelf-loader')).toHaveCount(0);
  await page.evaluate(key => localStorage.removeItem(key), libraryKey);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#book-count')).toBeVisible();
});
