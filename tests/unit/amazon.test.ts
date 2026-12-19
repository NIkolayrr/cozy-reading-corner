import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amazonBookLink } from '../../src/data/amazon.ts';
import { readWishlist, wishlistLink } from '../../src/data/wishlist.ts';

test('uses the Amazon-verified book search format for titles with or without an author', () => {
  assert.equal(amazonBookLink({ title: 'Dune', author: 'Frank Herbert' }),
    'https://www.amazon.com/s?i=stripbooks&k=Dune+Frank+Herbert&tag=cozyreadin0af-20');
  assert.equal(amazonBookLink({ title: '  Dune ', author: ' ' }), amazonBookLink({ title: 'Dune' }));
});

test('wishlist snapshots share only book details and cannot override the tracking ID', () => {
  const book = { title: 'Сняг &tag=other-21', author: 'A. B. #1', id: 'secret-id', page: 45 };
  const shared = wishlistLink([book], new URL('https://example.test/?tag=other-21#/bookshelf'));
  assert.ok(shared);
  const [snapshot] = readWishlist(shared.split('list=')[1])!;
  assert.deepEqual(Object.keys(snapshot).sort(), ['author', 'cover', 'title']);
  assert.equal(amazonBookLink(snapshot), amazonBookLink(book));
  const url = new URL(amazonBookLink(snapshot));
  assert.equal(url.origin, 'https://www.amazon.com');
  assert.deepEqual([...url.searchParams], [
    ['i', 'stripbooks'], ['k', 'Сняг &tag=other-21 A. B. #1'], ['tag', 'cozyreadin0af-20'],
  ]);
});
