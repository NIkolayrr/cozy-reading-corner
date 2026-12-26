import { libraryKey } from '../../src/data/library.ts';
import { analyticsEvents, expect, mockAnalytics, origin, signInWithGoogle, test } from './fixtures.ts';

test('guests can save pages from the timer, reload, and choose to import their shelf', async ({ page }) => {
  await mockAnalytics(page);
  const allowed = [origin, 'https://firebase.googleapis.com', 'https://firebaseinstallations.googleapis.com', 'https://www.googletagmanager.com'];
  const external: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && !allowed.includes(url.origin)) external.push(url.origin);
  });
  await page.goto('/bookshelf');
  await expect(page.getByText(/saved only in this browser/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add a book' }).click();
  const add = page.getByRole('dialog', { name: 'Add a book' });
  await add.getByRole('button', { name: 'Add manually' }).click();
  await add.getByLabel('Title', { exact: true }).fill('The Paper Garden');
  await add.getByLabel('Total pages').fill('120');
  await add.getByRole('button', { name: 'Save book' }).click();
  await page.getByRole('button', { name: 'The Paper Garden' }).click();
  await page.getByRole('link', { name: 'Start reading' }).click();
  await expect(page.getByText(/saved only in this browser/)).toBeVisible();
  await page.getByRole('button', { name: 'Start reading' }).click();
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByLabel('Current page').fill('43');
  await page.getByRole('button', { name: 'Save page' }).click();
  await expect(page.getByText('Saved page 43.')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => (await analyticsEvents(page)).map(event => event.name)).toEqual([
    'page_view', 'book_add_opened', 'book_added', 'book_opened', 'page_view',
    'reading_timer_started', 'reading_timer_ended', 'reading_progress_saved',
  ]);
  const events = await analyticsEvents(page);
  expect(events.filter(event => event.name === 'page_view').map(event => event.parameters.page_location))
    .toEqual([origin + '/bookshelf', origin + '/']);
  expect(events.every(event => event.parameters.reader_mode === 'guest')).toBe(true);
  expect(events[2].parameters).toMatchObject({ destination: 'tbr', source: 'manual' });
  expect(events.at(-1)?.parameters).toMatchObject({ source: 'timer' });
  expect(JSON.stringify(events)).not.toMatch(/Paper Garden|book=|43|120/);
  await page.reload();
  await expect(page.getByText('Page 43 of 120')).toBeVisible();
  await page.getByRole('link', { name: 'My Bookshelf' }).click();
  await expect(page.getByText(/Page 43 of 120/)).toBeVisible();
  await page.getByRole('button', { name: 'Draw a challenge' }).click();
  const challenge = await page.locator('#reading-challenge-title').innerText();
  await page.getByRole('button', { name: 'Keep challenge' }).click();
  await page.reload();
  await expect(page.locator('#kept-challenge-title')).toHaveText(challenge);
  expect(external).toEqual([]);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), libraryKey))
    .toMatchObject([{ title: 'The Paper Garden', page: 43, status: 'reading' }]);

  await signInWithGoogle(page);
  await expect(page.locator('#book-count')).toHaveText('0 books');
  await expect(page.getByText(/saved only in this browser/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Import shelf' }).click();
  await expect(page.getByText('Your browser shelf has been imported.')).toBeVisible();
  await expect(page.getByText(/Page 43 of 120/)).toBeVisible();
  await expect(page.locator('#kept-challenge-title')).toHaveText(challenge);
  expect(await page.evaluate(key => localStorage.getItem(key), libraryKey)).toBeNull();
  await expect.poll(async () => (await analyticsEvents(page)).map(event => event.name)).toContain('shelf_imported');
});

test('only successful edits count, including theme removal and deleting a wish', async ({ page }) => {
  await mockAnalytics(page);
  await page.goto('/bookshelf');
  await page.getByRole('button', { name: 'Add a book' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add manually' }).click();
  await dialog.getByLabel('Title', { exact: true }).fill('Secret title');
  await dialog.getByLabel('Author (optional)').fill('Private author');
  await page.evaluate(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = setItem;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      setItem.call(this, name, value);
    };
  }, libraryKey);
  await dialog.getByRole('button', { name: 'Save book' }).click();
  await expect(dialog.getByText(/Couldn’t save this book/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Save book' }).click();
  await page.getByRole('button', { name: /Secret title/ }).click();
  await dialog.getByLabel('Reading status').selectOption('reading');
  await dialog.getByLabel('Genre').selectOption('mystery');
  await dialog.getByLabel('Genre').selectOption('');
  await dialog.getByLabel('Reading status').selectOption('tbr');
  await dialog.getByRole('button', { name: 'Move to wishlist' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm removal' }).click();
  const edits = ['book_added', 'theme_changed', 'theme_removed', 'book_moved', 'book_removed'];
  await expect.poll(async () => (await analyticsEvents(page)).map(event => event.name).filter(name => edits.includes(name))).toEqual(edits);
  expect(JSON.stringify(await analyticsEvents(page))).not.toMatch(/Secret title|Private author|book=/);
});

test('guest wishlist changes reach other tabs and survive signing in without importing', async ({ page, context }) => {
  await page.goto('/bookshelf');
  await page.getByRole('button', { name: 'Wishlist', exact: true }).click();
  await page.getByRole('button', { name: 'Add to wishlist' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add manually' }).click();
  await dialog.getByLabel('Title', { exact: true }).fill('Winter Atlas');
  await dialog.getByRole('button', { name: 'Save to wishlist' }).click();
  const other = await context.newPage();
  await other.goto('/bookshelf');
  await expect(other.locator('#book-count')).toHaveText('0 books');
  await page.getByRole('button', { name: 'Move to TBR' }).click();
  await expect(other.getByRole('button', { name: 'Winter Atlas' })).toBeVisible();
  await other.close();
  await signInWithGoogle(page);
  await page.getByRole('button', { name: 'Maybe later' }).click();
  await expect(page.locator('#book-count')).toHaveText('0 books');
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await dialog.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Winter Atlas' })).toBeVisible();
});
