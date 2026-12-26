import { expect, test as base, type Page } from '@playwright/test';
import { libraryKey, type Book } from '../../src/data/library.ts';

export const origin = 'http://127.0.0.1:4176';

export const legacyBooks: Book[] = [
  { id: 'reading', title: 'The Lantern Room', author: 'Mara Wells', shelf: 'next', totalPages: 80, page: 47, catalogWork: 'OL42W' },
  { id: 'later', title: 'Winter Atlas', author: 'Rowan Gray', shelf: 'favorites', totalPages: null, page: 0 },
  { id: 'other', title: 'A Quiet Orbit', author: 'Lena Alden', shelf: 'next', totalPages: 180, page: 0 },
  { id: 'finished', title: 'Old Adventure', author: 'Mara Wells', shelf: 'favorites', totalPages: 100, page: 100, rating: 5 },
];

// Replace only Google's external iframe transport. The SDK still opens the
// Auth emulator popup and exchanges its simulated Google identity for a token.
async function installLocalGooglePopup(page: Page) {
  await page.addInitScript((siteOrigin) => {
    if ('gapi' in window) return;
    if (location.pathname === '/emulator/auth/iframe') {
      window.addEventListener('message', ({ data }) => {
        if (data?.eventType === 'sendAuthEvent') parent.postMessage(data.data, siteOrigin);
      });
      return;
    }
    if (window !== window.top) return;
    const context = {
      open({ url }: { url: string }) {
        const iframe = document.createElement('iframe');
        iframe.hidden = true;
        iframe.src = url;
        document.body.append(iframe);
        return {
          register(event: string, receive: (data: unknown) => void) {
            window.addEventListener('message', ({ source, data }) => {
              if (source === iframe.contentWindow && data?.[event]) receive(data);
            });
          },
          send() { /* No external storage probe in the emulator. */ },
        };
      },
    };
    Object.assign(window, { gapi: { iframes: { Iframe: {}, getContext: () => context } } });
  }, origin);
}

export async function signInWithGoogle(page: Page, existingEmail?: string) {
  // Signing back in on this page should keep the same document and analytics session.
  if (page.url() !== origin + '/bookshelf') await page.goto('/bookshelf');
  await page.getByRole('button', { name: 'Create an account' }).click();
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  const popup = await opened;
  await expect(popup).toHaveURL(/providerId=google\.com/);
  const signedIn = page.waitForResponse(response =>
    response.url().includes('accounts:signInWithIdp') && response.request().method() === 'POST');
  if (existingEmail) {
    await popup.getByText(existingEmail, { exact: true }).click();
  } else {
    await popup.getByRole('button', { name: 'Add new account' }).click();
    await popup.locator('#email-input').fill(`reader-${crypto.randomUUID()}@example.test`);
    await popup.locator('#sign-in').click();
  }
  const credentials = await (await signedIn).json();
  await expect(page.getByRole('button', { name: 'Account', exact: true })).toBeVisible();
  await expect(page.locator('#book-count')).toBeVisible({ timeout: 15000 });
  return credentials as { email: string; localId: string; idToken: string };
}

export async function mockAnalytics(page: Page) {
  await page.context().route('https://firebase.googleapis.com/**/webConfig', (route) => {
    expect(route.request().headers()['x-goog-api-key']).toBe('test-firebase-browser-key');
    const appId = new URL(route.request().url()).pathname.split('/').at(-2);
    return route.fulfill({ json: { appId, measurementId: 'G-73XZ7WLWSX' } });
  });
  await page.context().route('https://firebaseinstallations.googleapis.com/**', (route) => route.fulfill({
    json: { fid: 'c123456789012345678901', refreshToken: 'test-refresh-token', authToken: { token: 'test-token', expiresIn: '604800s' } },
  }));
  await page.context().route('https://www.googletagmanager.com/gtag/js?**', (route) => route.fulfill({ contentType: 'text/javascript', body: '/* gtag test response */' }));
}

export function analyticsEvents(page: Page) {
  return page.evaluate(() => {
    const { dataLayer } = window as Window & { dataLayer?: ArrayLike<unknown>[] };
    return (dataLayer ?? []).filter(item => item[0] === 'event').map(item => ({
      name: item[1] as string, parameters: item[2] as Record<string, unknown>,
    }));
  });
}

export async function seedBooks(page: Page, books: Book[] = legacyBooks) {
  await page.goto('/');
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), { key: libraryKey, data: books });
  const credentials = await signInWithGoogle(page);
  await page.getByRole('button', { name: 'Import shelf' }).click();
  await expect(page.getByText('Your browser shelf has been imported.')).toBeVisible();
  await expect(page.locator('#book-count')).toHaveText(`${books.length} ${books.length === 1 ? 'book' : 'books'}`);
  // The next navigation must install each test’s routes and init scripts on a fresh document.
  await page.goto('about:blank');
  return credentials;
}

export const test = base.extend<{ browserChecks: void; googlePopup: boolean }>({
  googlePopup: [true, { option: true }],
  browserChecks: [async ({ page, googlePopup }, use) => {
    if (googlePopup) await installLocalGooglePopup(page);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.context().route('**/*', (route) => [origin, 'http://127.0.0.1:9099', 'http://127.0.0.1:8085'].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export { expect };
