import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeSiteUrl, routes, snapshotPayload, snapshotUrl } from '../../src/routes.ts';

const origin = 'https://example.com';

test('normalizes static page entries, old hash routes, book queries and timer anchors', () => {
  for (const [source, expected] of [
    ['/index.html?book=a%26b&utm_source=example#reading-timer', '/?book=a%26b&utm_source=example#reading-timer'],
    ['/#/bookshelf?book=123', '/bookshelf?book=123'],
    ['/index.html?utm_source=example#/?book=a%26b#reading-timer', '/?utm_source=example&book=a%26b#reading-timer'],
    ['/bookshelf/index.html?book=123', '/bookshelf?book=123'],
    ['/bookshelf/', '/bookshelf'],
    ['/shelf/#s=1z.sample', '/shelf#s=1z.sample'],
    ['/wishlist/index.html#list=sample', '/wishlist#list=sample'],
    ['/?old=private#/wishlist?list=sample', '/wishlist#list=sample'],
    ['/#/shelf?s=1z.sample', '/shelf#s=1z.sample'],
    ['/#//other.test', '/#//other.test'],
  ]) {
    const result = normalizeSiteUrl(new URL(source, origin));
    assert.equal(result.href, origin + expected);
    assert.equal(normalizeSiteUrl(result).href, result.href);
  }
});

test('shares only the target route with the server and keeps offline previews in the same file', () => {
  const shelf = snapshotUrl(new URL('/bookshelf?book=private', origin), routes.sharedShelf, '1z.sample');
  assert.equal(shelf.href, origin + '/shelf#s=1z.sample');
  assert.equal(snapshotPayload(shelf.hash, routes.sharedShelf), '1z.sample');
  assert.equal(snapshotPayload(shelf.hash, routes.wishlist), null);
  const offline = snapshotUrl(new URL('file:///demo/Bookshelf.html'), routes.wishlist, 'abc');
  assert.equal(offline.href, 'file:///demo/Bookshelf.html#list=abc');
});
