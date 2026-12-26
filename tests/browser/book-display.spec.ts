import { libraryKey } from '../../src/data/library.ts';
import { expect, legacyBooks, signInWithGoogle, test } from './fixtures.ts';

test('changes individual book positions, stacks adjacent books and keeps the layout on import', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(({ key, books }) => localStorage.setItem(key, JSON.stringify(books)), {
    key: libraryKey, books: [legacyBooks[1], legacyBooks[2], legacyBooks[3]],
  });
  await page.reload();
  await page.goto('/bookshelf');
  const first = page.locator('[data-book-id="later"]');
  const second = page.locator('[data-book-id="other"]');
  const read = page.locator('[data-book-id="finished"]');
  const arrange = page.getByRole('button', { name: 'Arrange', exact: true });
  const control = (name: string) => page.getByRole('group', { name: 'Book display' }).getByRole('button', { name });

  await arrange.click();
  await expect(control('Vertical')).toHaveAttribute('aria-pressed', 'true');
  await control('Horizontal').click();
  await second.getByRole('button').click();
  await control('Horizontal').click();
  await expect(second).toHaveAttribute('data-stacked', 'true');
  await expect(page.getByRole('button', { name: 'Move down' })).toBeEnabled();
  await expect.poll(async () => {
    const bottom = await first.getByRole('button').boundingBox();
    const top = await second.getByRole('button').boundingBox();
    return top && bottom && Math.abs(top.x - bottom.x) < 0.25 && top.y + top.height <= bottom.y;
  }).toBe(true);
  await page.getByRole('button', { name: 'Move down' }).click();
  await expect(first).toHaveAttribute('data-stacked', 'true');
  await read.getByRole('button').click();
  await control('Cover out').click();
  await expect(read.locator('.book-cover-author')).toHaveText('Mara Wells');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.reload();
  await expect(first).toHaveAttribute('data-stacked', 'true');
  await expect(read).toHaveAttribute('data-display', 'cover');
  await first.getByRole('button').click();
  await expect(page.getByRole('dialog', { name: 'Winter Atlas' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(first.getByRole('button')).toBeFocused();

  await signInWithGoogle(page);
  await page.getByRole('button', { name: 'Import shelf' }).click();
  await expect(first).toHaveAttribute('data-stacked', 'true');
  await expect(read).toHaveAttribute('data-display', 'cover');
  await arrange.click();
  await second.getByRole('button').click();
  await control('Vertical').click();
  await expect(second).toHaveAttribute('data-display', 'vertical');
  await expect(first).not.toHaveAttribute('data-stacked');
  await first.getByRole('button').click();
  await control('Cover out').click();
  await expect(first).toHaveAttribute('data-display', 'cover');
  await page.reload();
  await expect(second).toHaveAttribute('data-display', 'vertical');
  await expect(first).toHaveAttribute('data-display', 'cover');
  await expect(read).toHaveAttribute('data-display', 'cover');
});

test('wraps tall stacks, starts a new one after an ornament and shows a loaded cover without overlay text', async ({ page }) => {
  const horizontal = Array.from({ length: 5 }, (_, i) => ({
    ...legacyBooks[1], title: 'Volume ' + i, id: 'volume-' + i, display: 'horizontal',
  }));
  const items = [
    ...horizontal, { id: 'ornament/' + crypto.randomUUID(), kind: 'cat', shelf: 'tbr' },
    { ...horizontal[0], id: 'separate', title: 'Separate' }, { ...legacyBooks[2], display: 'cover', cover: 811 },
  ];
  await page.context().route('https://covers.openlibrary.org/b/id/811-M.jpg?default=false', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="teal"/></svg>',
  }));
  await page.goto('/bookshelf');
  await page.evaluate(({ key, items }) => localStorage.setItem(key, JSON.stringify(items)), { key: libraryKey, items });
  await page.reload();
  await expect(page.locator('[data-stacked]')).toHaveCount(3);
  const cover = page.locator('[data-display="cover"]');
  await cover.scrollIntoViewIfNeeded();
  await expect(cover.locator('.book-cover-image')).toHaveAttribute('data-loaded', 'true');
  await expect(cover.locator('.book-spine-title')).toBeHidden();
  const buttons = page.locator('[data-shelf="tbr"] .shelf-item button');
  const boxes = await buttons.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().toJSON()));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
    }
  }
  for (const button of await buttons.all()) {
    await button.click({ trial: true });
  }
});
