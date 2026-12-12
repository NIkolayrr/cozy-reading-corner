import { expect, test as base, type Page } from '@playwright/test';
import { libraryKey, type Book } from '../../src/data/library.ts';

export const origin = 'http://127.0.0.1:4176';

export const legacyBooks: Book[] = [
  { id: 'reading', title: 'The Lantern Room', author: 'Mara Wells', shelf: 'next', totalPages: 80, page: 47, catalogWork: 'OL42W' },
  { id: 'later', title: 'Winter Atlas', author: 'Rowan Gray', shelf: 'favorites', totalPages: null, page: 0 },
  { id: 'other', title: 'A Quiet Orbit', author: 'Lena Alden', shelf: 'next', totalPages: 180, page: 0 },
  { id: 'finished', title: 'Old Adventure', author: 'Mara Wells', shelf: 'favorites', totalPages: 100, page: 100, rating: 5 },
];

export async function seedBooks(page: Page, books: Book[] = legacyBooks) {
  await page.context().addInitScript(({ key, data }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
  }, { key: libraryKey, data: books });
}

export const test = base.extend<{ browserChecks: void }>({
  browserChecks: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.context().route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export { expect };
