import { readFile } from 'node:fs/promises';
import { libraryKey } from '../../src/data/library.ts';
import { expect, legacyBooks, test } from './fixtures.ts';

test('shares the arranged shelf without sharing private data or changing the recipient’s library', async ({ page }) => {
  const books = [
    legacyBooks[0], { ...legacyBooks[1], display: 'horizontal' }, { ...legacyBooks[2], display: 'horizontal' },
    { id: 'ornament/' + crypto.randomUUID(), kind: 'cat', shelf: 'tbr' },
    { ...legacyBooks[3], display: 'cover', cover: 710 },
    { ...legacyBooks[1], id: 'wish', title: 'Secret wish', status: 'wishlist' },
  ];
  await page.context().route('https://covers.openlibrary.org/b/id/710-M.jpg?default=false', route => route.fulfill({
    contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="teal"/></svg>',
  }));
  await page.goto('/bookshelf');
  const open = page.getByRole('button', { name: 'Share bookshelf' });
  await expect(open).toBeDisabled();
  await page.evaluate(({ key, books }) => {
    localStorage.setItem(key, JSON.stringify(books));
  }, { key: libraryKey, books });
  await page.reload();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: async ({ url }: ShareData) => sessionStorage.setItem('sent', url!) });
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (value: string) => sessionStorage.setItem('copied', value),
    } });
  });
  await page.getByRole('button', { name: 'Favorites', exact: true }).click();
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Share bookshelf' });
  await expect(dialog.getByText('4 books · 1 ornament')).toBeVisible();
  const link = await dialog.getByLabel('Bookshelf link').inputValue();
  expect(new URL(link).pathname).toBe('/shelf');
  expect(new URL(link).search).toBe('');
  expect(new URL(link).hash).toMatch(/^#s=1/);
  await expect(dialog.getByRole('link', { name: 'Preview' })).toHaveAttribute('href', link);
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByText('Link copied.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(link);
  await dialog.getByRole('button', { name: 'Send to friends' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('sent'))).toBe(link);
  const downloading = page.waitForEvent('download', { timeout: 12000 });
  await dialog.getByRole('button', { name: 'Download image' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('My-Bookshelf.png');
  const png = await readFile(await download.path());
  expect(png.toString('ascii', 1, 4)).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(2048);
  expect(png.length).toBeGreaterThan(100000);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();

  const otherShelf = JSON.stringify([{ ...legacyBooks[1], title: 'A different shelf' }]);
  await page.evaluate(({ key, data }) => localStorage.setItem(key, data), { key: libraryKey, data: otherShelf });
  await page.goto(link);
  await page.reload();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Shared bookshelf' })).toBeVisible();
  await expect(main.getByRole('button')).toHaveCount(0);
  await expect(main.getByRole('region', { name: 'Currently reading' })).toContainText('The Lantern Room');
  await expect(main.locator('[data-shelf="tbr"] [data-title]')).toHaveCount(3);
  await expect(main.locator('[data-stacked]')).toHaveAttribute('data-title', 'A Quiet Orbit');
  await expect(main.getByRole('img', { name: 'Sleeping cat' })).toBeVisible();
  const cover = main.locator('[data-display="cover"] img');
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-loaded', 'true');
  await expect(main).not.toContainText(/Secret wish|Page 47|★|A different shelf/);
  await main.getByText('Book list').click();
  await expect(main.locator('details')).toContainText('Old Adventure · Mara Wells');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.evaluate(key => localStorage.getItem(key), libraryKey)).toBe(otherShelf);
  await page.goto('/#/shelf?' + new URL(link).hash.slice(1));
  await expect(page).toHaveURL(link);
  await expect(main.getByRole('img', { name: 'Sleeping cat' })).toBeVisible();
  await page.goto('/shelf#s=1z.invalid');
  await expect(main.getByText(/incomplete or invalid/)).toBeVisible();
  await expect(main.locator('.shelf-item')).toHaveCount(0);
});

test('allows an ornament-only snapshot and manual copying when clipboard access fails', async ({ page }) => {
  await page.goto('/bookshelf');
  await page.getByRole('button', { name: 'Add ornament' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to shelf' }).click();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.getByRole('button', { name: 'Share bookshelf' }).click();
  const field = page.getByLabel('Bookshelf link');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(field).toBeFocused();
  await expect(page.getByText(/Select Copy/)).toBeVisible();
  await page.goto(await field.inputValue());
  await expect(page.locator('.shared-shelf .ornament-art')).toHaveCount(1);
  await expect(page.locator('main .bookshelf')).toHaveCount(1);
});
