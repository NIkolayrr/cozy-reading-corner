import { libraryKey } from '../../src/data/library.ts';
import { analyticsEvents, expect, legacyBooks, mockAnalytics, seedBooks, signInWithGoogle, test } from './fixtures.ts';

test('imports only on request, preserves cloud progress on retries and isolates accounts', async ({ page }) => {
  await mockAnalytics(page);
  const challengeKey = 'cozy-reading-corner-challenge';
  await page.goto('/');
  await page.evaluate(({ key, challenge, book }) => {
    localStorage.setItem(key, JSON.stringify([book]));
    localStorage.setItem(challenge, 'holiday');
  }, { key: libraryKey, challenge: challengeKey, book: legacyBooks[0] });
  const { email } = await signInWithGoogle(page);
  const accountEvents = async () => (await analyticsEvents(page)).filter(event => ['sign_up', 'login', 'logout'].includes(event.name));
  await expect.poll(async () => (await accountEvents()).map(event => event.name)).toEqual(['sign_up']);
  await expect(page.locator('#book-count')).toHaveText('0 books');
  await page.getByRole('button', { name: 'Maybe later' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Import shelf' }).click();
  await expect(page.getByText('Your browser shelf has been imported.')).toBeVisible();
  await expect(page.getByText('Holiday read')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), challengeKey)).toBeNull();
  expect(await page.evaluate((key) => localStorage.getItem(key), libraryKey)).toBeNull();
  await page.evaluate(({ key, book }) => localStorage.setItem(key, JSON.stringify([{ ...book, page: 1 }])),
    { key: libraryKey, book: legacyBooks[0] });
  await page.reload();
  await page.getByRole('button', { name: 'Import shelf' }).click();
  await expect(page.getByText('Your browser shelf has been imported.')).toBeVisible();
  await expect(page.locator('#book-count')).toHaveText('1 book');
  await expect(page.getByText(/Page 47 of 80/)).toBeVisible();

  async function logout() {
    await page.getByRole('button', { name: 'Account', exact: true }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Create an account' })).toBeVisible();
    await expect(page.getByText('The Lantern Room')).toHaveCount(0);
  }
  await logout();
  await signInWithGoogle(page);
  await expect(page.locator('#book-count')).toHaveText('0 books');
  await expect(page.getByText('Holiday read')).toHaveCount(0);
  await logout();
  await signInWithGoogle(page, email);
  await expect.poll(async () => (await accountEvents()).map(event => event.name)).toEqual(['logout', 'sign_up', 'logout', 'login']);
  expect(JSON.stringify(await accountEvents())).not.toContain(email);
  await expect(page.getByText(/Page 47 of 80/)).toBeVisible();
  await expect(page.getByText('Holiday read')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Firestore denies unauthenticated, cross-account and malformed writes', async ({ page, request }) => {
  const { localId, idToken } = await seedBooks(page, [legacyBooks[1]]);
  const accounts = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
  const other = await request.post(accounts + 'signInWithIdp?key=test', {
    data: {
      requestUri: 'http://localhost',
      postBody: new URLSearchParams({ providerId: 'google.com', id_token: JSON.stringify({ sub: crypto.randomUUID() }) }).toString(),
      returnSecureToken: true,
    },
  });
  const otherToken = (await other.json()).idToken;
  expect(otherToken).toBeTruthy();
  const path = `http://127.0.0.1:8085/v1/projects/demo-cozy-reading-corner/databases/(default)/documents/users/${localId}`;
  const headers = { Authorization: `Bearer ${idToken}` };
  for (const resource of ['/books/later', '/settings/reading']) {
    const url = path + resource;
    const valid = await request.get(url, { headers });
    expect(valid.status()).toBe(200);
    const data = { fields: (await valid.json()).fields };
    for (const token of ['', otherToken]) {
      const options = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
      expect((await request.get(url, options)).status()).toBe(403);
      expect((await request.patch(url, { ...options, data })).status()).toBe(403);
    }
    expect((await request.delete(url, { headers })).status()).toBe(403);
    if (resource === '/books/later') {
      const wish = { fields: { ...data.fields, status: { stringValue: 'wishlist' } } };
      expect((await request.patch(url, { headers, data: wish })).status()).toBe(200);
      for (const token of ['', otherToken]) {
        const options = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
        expect((await request.get(url, options)).status()).toBe(403);
        expect((await request.delete(url, options)).status()).toBe(403);
      }
    }
    data.fields.unexpected = { stringValue: 'forbidden' };
    expect((await request.patch(url, { headers, data })).status()).toBe(403);
  }
});

test('Firestore rejects non-Google sessions even for their own shelves', async ({ request }) => {
  const signup = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=test';
  for (const credentials of [{}, { email: `legacy-${crypto.randomUUID()}@example.test`, password: 'test-password' }]) {
    const response = await request.post(signup, { data: { ...credentials, returnSecureToken: true } });
    const { localId, idToken } = await response.json();
    expect(idToken).toBeTruthy();
    const headers = { Authorization: `Bearer ${idToken}` };
    const path = `http://127.0.0.1:8085/v1/projects/demo-cozy-reading-corner/databases/(default)/documents/users/${localId}`;
    const documents = {
      '/books/later': {
        id: { stringValue: 'later' }, title: { stringValue: 'Winter Atlas' },
        shelf: { stringValue: 'next' }, page: { integerValue: '0' }, totalPages: { nullValue: null },
      },
      '/settings/reading': { challenge: { stringValue: 'holiday' } },
    };
    for (const [resource, fields] of Object.entries(documents)) {
      const url = path + resource;
      expect((await request.get(url, { headers })).status()).toBe(403);
      expect((await request.patch(url, { headers, data: { fields } })).status()).toBe(403);
    }
  }
});

test('offers only Google sign-in and keeps the timer public', async ({ page }) => {
  await page.goto('/#/bookshelf');
  await page.getByRole('button', { name: 'Create an account' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(dialog.locator('input, form')).toHaveCount(0);
  await expect(dialog.getByRole('button')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('link', { name: 'Reading Room' }).click();
  await page.getByRole('button', { name: 'Start reading' }).click();
  await expect(page.getByRole('dialog', { name: 'Reading timer' })).toBeVisible();
});

test.describe('when the Google popup script is blocked', () => {
  test.use({ googlePopup: false });

  test('allows retry', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const google = dialog.getByRole('button', { name: 'Continue with Google' });
    await google.click();
    await expect(dialog.getByRole('status')).toContainText('Couldn’t reach your account');
    await expect(google).toBeEnabled();
    await expect(dialog.locator('input, form')).toHaveCount(0);
  });
});
