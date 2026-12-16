import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWishlist, wishlistLink, wishlistText } from '../../src/data/wishlist.ts';

const url = new URL('https://example.test/reader/?private=hidden#/bookshelf?book=private-id');

test('shares only book details and preserves international titles', () => {
  const gift = { title: '星の王子さま 🌹', author: 'Antoine de Saint-Exupéry', cover: 678 };
  const book = { ...gift, id: 'secret-id', page: 45, rating: 5, shelf: 'favorites', lastReadAt: 123 };
  const link = wishlistLink([book], url);
  assert.ok(link);
  assert.match(link, /^https:\/\/example.test\/reader\/#\/wishlist\?list=[\w-]+$/);
  const payload = link.split('list=')[1];
  assert.deepEqual(readWishlist(payload), [gift]);
  assert.deepEqual(JSON.parse(Buffer.from(payload, 'base64url').toString()), [[gift.title, gift.author, gift.cover]]);
});

test('rejects invalid snapshots and keeps long lists shareable as text', () => {
  for (const data of [[], [['', '', null]], [['test', 'author', 'url']], [['test', '', 1, 'extra']], [[null, '', null]]]) {
    assert.equal(readWishlist(Buffer.from(JSON.stringify(data)).toString('base64url')), null);
  }
  assert.equal(readWishlist('!'), null);
  assert.equal(readWishlist('a'.repeat(2001)), null);
  assert.equal(wishlistLink([], url), null);
  const books = Array.from({ length: 200 }, (_, i) => ({ title: `Book ${i}`, author: 'Author' }));
  assert.equal(wishlistLink(books, url), null);
  assert.match(wishlistText(books), /Book 199 by Author$/);
});
