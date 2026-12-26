import { expect, seedBooks, test } from './fixtures.ts';

test('saves wishes separately, shares a guest copy, and moves gifts to TBR', async ({ page }) => {
  await seedBooks(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (value: string) => { sessionStorage.setItem('copied', value); },
    } });
  });
  await page.goto('/bookshelf');
  const tab = page.getByRole('button', { name: 'Wishlist', exact: true });
  const wishlist = page.locator('#wishlist');
  const share = wishlist.getByRole('button', { name: 'Share wishlist' });
  const disclosure = page.getByRole('main').getByText('As an Amazon Associate I earn from qualifying purchases.');
  await tab.click();
  await expect(disclosure).toHaveCount(0);
  await expect(share).toBeDisabled();
  await wishlist.getByRole('button', { name: 'Add to wishlist' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add manually' }).click();
  await dialog.getByLabel('Title', { exact: true }).fill('Снежната кралица');
  await dialog.getByLabel('Author (optional)').fill('Hans Christian Andersen');
  await dialog.getByRole('button', { name: 'Save to wishlist' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#book-count')).toHaveText('4 books');
  await page.reload();
  await page.getByRole('button', { name: 'Winter Atlas by Rowan Gray' }).click();
  await dialog.getByRole('button', { name: 'Move to wishlist' }).click();
  await expect(wishlist.getByRole('listitem')).toHaveCount(2);
  await expect(page.locator('#library-feedback')).toContainText('Moved Winter Atlas');
  await expect(disclosure).toBeVisible();
  const amazon = wishlist.getByRole('link', { name: /Buy on Amazon, Снежната кралица/ });
  await expect(amazon).toHaveAttribute('rel', /sponsored/);
  await expect(amazon).toHaveAttribute('target', '_blank');
  const url = new URL((await amazon.getAttribute('href'))!);
  expect(url.origin).toBe('https://www.amazon.com');
  expect(url.searchParams.get('k')).toBe('Снежната кралица Hans Christian Andersen');
  expect(url.searchParams.get('tag')).toBe('cozyreadin0af-20');
  await share.click();
  const link = await dialog.getByLabel('Wishlist link').inputValue();
  expect(new URL(link).pathname).toBe('/wishlist');
  expect(new URL(link).search).toBe('');
  expect(new URL(link).hash).toMatch(/^#list=/);
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(dialog.getByText('Link copied.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(link);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await wishlist.getByRole('listitem').filter({ hasText: 'Winter Atlas' }).getByText('Remove').click();
  await wishlist.getByText('Confirm removal').click();
  await expect(page.locator('#library-feedback')).toContainText('Removed Winter Atlas');
  await wishlist.getByText('Move to TBR').click();
  await expect(share).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('region', { name: 'To be read' }).getByText('Снежната кралица')).toBeVisible();
  await expect(page.getByText('Winter Atlas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await dialog.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible();
  await page.goto(link);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Снежната кралица' })).toBeVisible();
  await expect(page.getByText('Winter Atlas')).toBeVisible();
  await expect(page.getByText('The Lantern Room')).toHaveCount(0);
  await expect(disclosure).toBeVisible();
  await expect(page.getByRole('link', { name: /Buy on Amazon/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: /Снежната кралица/ })).toHaveAttribute('href', url.href);
  await expect(page.getByText('(paid link)', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('/#/wishlist?' + new URL(link).hash.slice(1));
  await expect(page).toHaveURL(link);
  await expect(page.getByRole('heading', { name: 'Снежната кралица' })).toBeVisible();
  await page.goto('/wishlist#list=bad');
  await expect(page.getByText(/incomplete or invalid/)).toBeVisible();
  await expect(disclosure).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Buy on Amazon/ })).toHaveCount(0);
});

test('adds catalog covers and supports native sharing or manual copying', async ({ page }) => {
  await seedBooks(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async ({ url }: ShareData) => sessionStorage.setItem('sent', url!) });
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await page.context().route('https://covers.openlibrary.org/b/id/71-*.jpg?default=false', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"/>',
  }));
  await page.context().route('https://openlibrary.org/search.json?**', route => route.fulfill({
    json: { docs: [{ key: '/works/OL71W', title: 'The Snowfall', author_name: ['L. Frost'], cover_i: 71 }] },
  }));
  await page.goto('/bookshelf');
  await page.getByRole('button', { name: 'Add a book' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('The Snowfall');
  await dialog.getByRole('searchbox').press('Enter');
  await dialog.getByRole('button', { name: 'Select The Snowfall by L. Frost' }).click();
  await dialog.getByRole('combobox', { name: 'Save to' }).selectOption('wishlist');
  await dialog.getByRole('button', { name: 'Save to wishlist' }).click();
  await page.getByRole('button', { name: 'Share wishlist' }).click();
  const field = dialog.getByLabel('Wishlist link');
  const link = await field.inputValue();
  await dialog.getByRole('button', { name: 'Send to friends' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('sent'))).toBe(link);
  await dialog.getByRole('button', { name: 'Copy link' }).click();
  await expect(field).toBeFocused();
  await expect(dialog.getByText(/Select Copy/)).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'The Snowfall' })).toBeVisible();
  await expect(page.locator('.wish-cover img')).toHaveAttribute('data-loaded', 'true');
  await expect(page.getByRole('link', { name: /Buy on Amazon/ })).toHaveAttribute('href', /The\+Snowfall\+L\.\+Frost/);
});
