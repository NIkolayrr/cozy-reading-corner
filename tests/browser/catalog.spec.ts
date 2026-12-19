import { expect, legacyBooks, seedBooks, signInWithGoogle, test } from './fixtures.ts';

const atlas = { key: '/works/OL81W', title: 'The Frost Atlas', author_name: ['Rowan Gray'], author_key: ['OL21A'], first_publish_year: 2011, subject: ['Nature'], cover_i: 810 };
const guest = { key: '/works/OL82W', title: 'The Unseen Gate', author_name: ['Phyllis Miller'], first_publish_year: 2013, subject: ['Fantasy'] };
const owned = { key: '/works/OL42W', title: 'The Lantern Room', author_name: ['Mara Wells'], first_publish_year: 2010, subject: ['Fantasy'] };
const image = {
  contentType: 'image/svg+xml',
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="teal"/></svg>',
};

test('preserves ISBN search, author suggestions, recommendations, and catalog fallback', async ({ page }) => {
  await seedBooks(page, [{ ...legacyBooks[0], catalogGenres: ['fantasy'] }, legacyBooks[1]]);
  await page.context().route('https://covers.openlibrary.org/b/id/810-*.jpg?default=false', (route) => route.fulfill(image));
  await page.context().route('https://openlibrary.org/search.json?**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const q = query.get('q');
    if (q === 'Unavailable title') return route.fulfill({ status: 503, body: '' });
    const docs = q === 'isbn:9780141439518' ? [atlas]
      : q === 'subject:"fantasy"' ? [owned, guest]
        : query.get('author') === 'Rowan Gray' ? [atlas] : [];
    return route.fulfill({ json: { docs } });
  });
  await page.goto('/#/bookshelf');
  const add = page.getByRole('dialog', { name: 'Add a book' });
  await page.getByRole('button', { name: 'Add a book', exact: true }).click();
  const query = add.getByRole('searchbox');
  await expect(query).toBeFocused();
  await query.fill('978-0-14-143951-8');
  await query.press('Enter');
  const result = add.getByRole('button', { name: 'Select The Frost Atlas by Rowan Gray' });
  await expect(result.locator('.book-cover-image')).toHaveAttribute('data-loaded', 'true');
  await result.click();
  await expect(add.getByLabel('Title', { exact: true })).toHaveValue('The Frost Atlas');
  await add.getByLabel('Total pages (optional)').fill('250');
  await add.getByRole('button', { name: 'Save book' }).click();
  await expect(add.getByRole('button', { name: 'The Frost Atlas, on your shelf' })).toBeDisabled();
  const savedLink = add.getByRole('link', { name: /Buy on Amazon, The Frost Atlas by Rowan Gray/ });
  const atlasUrl = 'https://www.amazon.com/s?i=stripbooks&k=The+Frost+Atlas+Rowan+Gray&tag=cozyreadin0af-20';
  await expect(savedLink).toHaveAttribute('href', atlasUrl);
  await expect(add.getByText(/As an Amazon Associate/)).toBeVisible();

  await query.fill('Unavailable title');
  await query.press('Enter');
  await expect(add.getByText('The catalog didn’t respond. Try again or add the book manually.')).toBeVisible();
  await expect(savedLink).toHaveCount(0);
  await add.getByRole('button', { name: 'Suggest from my shelf' }).click();
  await expect(add.getByText('No new matches by Rowan Gray. Try more suggestions.')).toBeVisible();
  await add.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('main').getByRole('link', { name: /Buy on Amazon, The Frost Atlas/ })).toHaveAttribute('href', atlasUrl);

  await page.getByRole('button', { name: 'For You', exact: true }).click();
  const results = page.getByRole('region', { name: 'For You' });
  await expect(results.getByText('Fantasy picks inspired by The Lantern Room')).toBeVisible();
  await expect(results.getByRole('button', { name: /Add The Lantern Room/ })).toHaveCount(0);
  await expect(results.getByRole('link', { name: /Buy on Amazon, The Unseen Gate/ }))
    .toHaveAttribute('href', 'https://www.amazon.com/s?i=stripbooks&k=The+Unseen+Gate+Phyllis+Miller&tag=cozyreadin0af-20');
  await expect(results.getByText(/As an Amazon Associate/)).toBeVisible();
  await results.getByRole('button', { name: 'Add The Unseen Gate by Phyllis Miller' }).click();
  await add.getByRole('button', { name: 'Save book' }).click();
  await expect(add).toBeHidden();
  await expect(results.getByText('These books are now on your shelf. Try another round.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Buy on Amazon, The Unseen Gate/ })).toBeVisible();
  await page.getByRole('button', { name: 'All books', exact: true }).click();
  await expect(page.getByRole('link', { name: /Buy on Amazon, The Unseen Gate/ })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'To be read' }).getByRole('button', { name: /The Unseen Gate/ })).toBeVisible();
  await page.reload();
  const atlasSpine = page.getByRole('button', { name: /The Frost Atlas by Rowan Gray/ });
  await atlasSpine.scrollIntoViewIfNeeded();
  await expect(atlasSpine.locator('.book-cover-image')).toHaveAttribute('data-loaded', 'true');
  await atlasSpine.click();
  await expect(page.getByRole('dialog', { name: atlas.title }).getByRole('link', { name: /Buy on Amazon/ }))
    .toHaveAttribute('href', atlasUrl);
  await expect(page.getByRole('dialog', { name: atlas.title }).locator('.book-cover-image')).toHaveAttribute('data-loaded', 'true');
});

test('recovers covers for older catalog entries and falls back when an image is unavailable', async ({ page }) => {
  await seedBooks(page, [
    { ...legacyBooks[0], catalogGenres: ['fantasy'] },
    { ...legacyBooks[1], cover: 811 },
    legacyBooks[2],
  ]);
  await page.context().route('https://openlibrary.org/works/OL42W.json', (route) => route.fulfill({ json: { covers: [-1, 420] } }));
  await page.context().route('https://covers.openlibrary.org/b/id/420-M.jpg?default=false', (route) => route.fulfill(image));
  await page.context().route('https://covers.openlibrary.org/b/id/811-M.jpg?default=false', (route) => route.fulfill({ status: 404, body: '' }));

  const failedCover = page.waitForResponse('https://covers.openlibrary.org/b/id/811-M.jpg?default=false');
  await page.goto('/#/bookshelf');
  const current = page.getByRole('region', { name: 'Currently reading' });
  await current.scrollIntoViewIfNeeded();
  await expect(current.locator('.book-cover-image')).toHaveAttribute('data-loaded', 'true');
  const tbr = page.getByRole('region', { name: 'To be read' });
  await tbr.scrollIntoViewIfNeeded();
  expect((await failedCover).status()).toBe(404);
  for (const title of ['Winter Atlas', 'A Quiet Orbit']) {
    const spine = tbr.getByRole('button', { name: new RegExp(title) });
    await expect(spine.locator('.book-cover-image')).toHaveCount(0);
    await expect(spine.locator('.book-jacket-art')).toHaveCSS('background-image', /book-jackets/);
  }
});

test('draws, keeps, and clears reading challenges across reloads', async ({ page }) => {
  await signInWithGoogle(page);
  await page.getByRole('button', { name: 'Draw a challenge' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your next read' });
  const title = dialog.locator('#reading-challenge-title');
  const first = await title.innerText();
  await dialog.getByRole('button', { name: 'Draw again' }).click();
  await expect(title).not.toHaveText(first);
  const chosen = await title.innerText();
  await dialog.getByRole('button', { name: 'Keep challenge' }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const kept = page.getByRole('complementary', { name: 'Current reading challenge' });
  await expect(kept.getByRole('heading', { name: chosen })).toBeVisible();
  await kept.getByRole('button', { name: 'Clear reading challenge' }).click();
  await expect(kept).toBeHidden();
});
