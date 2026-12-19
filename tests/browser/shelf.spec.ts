import { expect, legacyBooks, seedBooks, signInWithGoogle, test } from './fixtures.ts';

test('keeps the dialog contents visible during dismissal and restores focus afterward', async ({ page }) => {
  await signInWithGoogle(page);
  const opener = page.getByRole('button', { name: 'Add a book', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Add a book' });
  await expect(dialog.getByRole('searchbox')).toBeFocused();
  await expect(dialog).toHaveCSS('opacity', '1');

  const exit = await dialog.evaluate((element) => new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (element.getAttribute('data-dialog-state') !== 'closing') return;
      observer.disconnect();
      resolve({
        open: element.hasAttribute('open'),
        inert: element.hasAttribute('inert'),
        hasForm: Boolean(element.querySelector('#book-search-form')),
      });
    });
    observer.observe(element, { attributeFilter: ['data-dialog-state'] });
    element.querySelector<HTMLButtonElement>('[data-close]')?.click();
  }));
  expect(exit).toEqual({ open: true, inert: true, hasForm: true });
  await expect(page.locator('#add-book-dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(dialog.getByRole('searchbox')).toBeFocused();
});

test('preserves legacy shelves, filters, ratings, progress, and genre themes', async ({ page }) => {
  await seedBooks(page);
  await page.context().route('https://openlibrary.org/works/OL42W.json', (route) => route.fulfill({ json: { subjects: ['Fantasy'] } }));
  await page.context().route('https://openlibrary.org/works/OL42W/ratings.json', (route) => route.fulfill({ json: { summary: { average: 4.2, count: 125 } } }));
  await page.goto('/#/bookshelf');

  const current = page.getByRole('region', { name: 'Currently reading' });
  const tbr = page.getByRole('region', { name: 'To be read' });
  const read = page.getByRole('region', { name: 'Read', exact: true });
  const views = page.getByRole('group', { name: 'Bookshelf views' });
  await expect(current.getByText('Fantasy theme')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-reading-genre', 'fantasy');
  await expect(tbr.locator('.book-spine-title')).toHaveText(['Winter Atlas', 'A Quiet Orbit']);
  await expect(read.locator('.book-spine-title')).toHaveText(['Old Adventure']);

  await current.getByRole('button', { name: /The Lantern Room.*Update progress/ }).click();
  const dialog = page.getByRole('dialog', { name: 'The Lantern Room' });
  const buy = dialog.getByRole('link', { name: /Buy on Amazon, The Lantern Room by Mara Wells/ });
  await expect(buy).toHaveAttribute('href', 'https://www.amazon.com/s?i=stripbooks&k=The+Lantern+Room+Mara+Wells&tag=cozyreadin0af-20');
  await expect(dialog.getByRole('link', { name: /4\.2 out of 5 on Open Library/ })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Start reading', exact: true })).toHaveCount(0);
  const pageInput = dialog.getByLabel('Current page');
  await expect(pageInput).toBeFocused();
  await expect(pageInput).toHaveValue('47');
  await dialog.getByLabel('Genre').selectOption('mystery');
  await expect(page.locator('body')).toHaveAttribute('data-reading-genre', 'mystery');
  await dialog.getByRole('button', { name: 'Favorite', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Favorite', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('radio', { name: '5 stars', exact: true }).check();
  await pageInput.fill('81');
  await dialog.getByRole('button', { name: 'Save page' }).click();
  await expect(dialog).toBeVisible();
  await pageInput.fill('56');
  await dialog.getByRole('button', { name: 'Save page' }).click();
  await expect(dialog).toBeHidden();
  await expect(current.getByText(/Page 56 of 80/)).toBeVisible();

  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-reading-genre', 'mystery');
  await current.getByRole('button', { name: /The Lantern Room/ }).click();
  await expect(dialog.getByRole('radio', { name: '5 stars', exact: true })).toBeChecked();
  await dialog.getByRole('button', { name: 'Mark as finished' }).click();
  await expect(current).toBeHidden();
  await expect(views.getByRole('button', { name: '5 stars', exact: true })).toHaveCount(0);
  await expect(read.locator('.book-spine-title')).toHaveText(['The Lantern Room', 'Old Adventure']);
  await read.getByRole('button', { name: 'The Lantern Room by Mara Wells, your rating 5 out of 5', exact: true }).click();
  await expect(buy).toBeVisible();
  await expect(dialog.getByLabel('Current page')).toHaveValue('80');
  await dialog.getByRole('button', { name: 'Clear rating' }).click();
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(read.getByRole('button', { name: 'The Lantern Room by Mara Wells', exact: true })).toBeVisible();

  await views.getByRole('button', { name: 'Favorites', exact: true }).click();
  await expect(tbr.locator('.book-spine-title')).toHaveText(['Winter Atlas']);
  await expect(read.locator('.book-spine-title')).toHaveText(['The Lantern Room', 'Old Adventure']);
});

test('adds books manually, rearranges the shelf, and chooses unread books', async ({ page, isMobile }) => {
  await seedBooks(page, [legacyBooks[1], legacyBooks[2]]);
  await page.goto('/#/bookshelf');
  const unread = page.getByRole('region', { name: 'To be read' });
  await page.getByRole('button', { name: 'Add a book', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add a book' });
  await add.getByRole('button', { name: 'Add manually' }).click();
  await add.getByLabel('Title', { exact: true }).fill('The Paper Garden');
  await add.getByLabel('Author (optional)').fill('Avery Moss');
  await add.getByLabel('Genre').selectOption('nature');
  await add.getByRole('checkbox', { name: 'Add to Favorites' }).check();
  await add.getByRole('button', { name: 'Save book' }).click();
  await expect(add).toBeHidden();
  await expect(unread.locator('.book-spine-title')).toHaveText(['Winter Atlas', 'A Quiet Orbit', 'The Paper Garden']);
  const shopUrl = 'https://www.amazon.com/s?i=stripbooks&k=The+Paper+Garden+Avery+Moss&tag=cozyreadin0af-20';
  await expect(page.getByRole('link', { name: /Buy on Amazon, The Paper Garden/ })).toHaveAttribute('href', shopUrl);
  await unread.getByRole('button', { name: 'The Paper Garden by Avery Moss' }).click();
  const saved = page.getByRole('dialog', { name: 'The Paper Garden' });
  const purchase = saved.getByRole('link', { name: /Buy on Amazon, The Paper Garden/ });
  await expect(purchase).toBeInViewport();
  await expect(purchase).toHaveAttribute('rel', /sponsored/);
  await expect(saved.getByText(/As an Amazon Associate/)).toBeVisible();
  // Exercise the new tab locally, without generating a real affiliate click.
  await page.context().route('https://www.amazon.com/**', route => route.fulfill({ body: 'Book results' }));
  const opened = page.context().waitForEvent('page');
  await purchase.click();
  const shop = await opened;
  await expect(shop).toHaveURL(shopUrl);
  await shop.close();
  await expect(saved).toBeVisible();
  await saved.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await unread.getByRole('button', { name: 'A Quiet Orbit by Lena Alden' }).click();
  await page.getByRole('button', { name: 'Move left' }).click();
  await expect(unread.locator('.book-spine-title')).toHaveText(['A Quiet Orbit', 'Winter Atlas', 'The Paper Garden']);
  if (!isMobile) {
    await expect(async () => {
      const source = await unread.getByRole('button', { name: 'A Quiet Orbit by Lena Alden' }).boundingBox();
      const target = await unread.getByRole('button', { name: 'Winter Atlas by Rowan Gray' }).boundingBox();
      expect(source && target && target.x > source.x + source.width).toBeTruthy();
    }).toPass();
    const source = await unread.getByRole('button', { name: 'A Quiet Orbit by Lena Alden' }).boundingBox();
    const target = await unread.getByRole('button', { name: 'Winter Atlas by Rowan Gray' }).boundingBox();
    if (!source || !target) throw new Error('Book spines were not visible.');
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width * 0.8, target.y + target.height / 2, { steps: 10 });
    await page.mouse.up();
    await expect(unread.locator('.book-spine-title')).toHaveText(['Winter Atlas', 'A Quiet Orbit', 'The Paper Garden']);
  }
  await page.getByRole('button', { name: 'Done arranging' }).click();
  const picker = unread.getByRole('button', { name: 'Pick my next read' });
  await picker.click();
  const details = page.locator('#book-dialog');
  const first = await details.locator('#book-title').innerText();
  await details.getByRole('button', { name: 'Close', exact: true }).click();
  await picker.click();
  expect(await details.locator('#book-title').innerText()).not.toBe(first);
});

test('refreshes progress saved in another tab without overwriting an unsaved draft', async ({ page, context }) => {
  await seedBooks(page, [{ ...legacyBooks[0], catalogGenres: ['fantasy'] }]);
  await page.goto('/#/bookshelf?book=reading');
  const first = page.getByRole('dialog', { name: 'The Lantern Room' });
  await first.getByLabel('Current page').fill('52');

  const second = await context.newPage();
  await second.goto('/#/bookshelf?book=reading');
  const details = second.getByRole('dialog', { name: 'The Lantern Room' });
  await details.getByLabel('Current page').fill('60');
  await details.getByRole('button', { name: 'Save page' }).click();
  await expect(first.getByText('Page 60 of 80', { exact: true })).toBeVisible();
  await expect(first.getByLabel('Current page')).toHaveValue('52');
  await first.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Currently reading' }).getByText(/Page 60 of 80/)).toBeVisible();
  await second.close();
});
