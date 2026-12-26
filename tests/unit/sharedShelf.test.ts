import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import type { Book } from '../../src/data/library.ts';
import { jacketIndex } from '../../src/data/jackets.ts';
import { readShelfLink, shelfLink, shelfSnapshot } from '../../src/data/sharedShelf.ts';

const location = new URL('https://example.test/books/?private=hidden#/bookshelf?book=private-id');
const book: Book = {
  id: 'private-id', title: '星の王子さま 🌹', author: 'Antoine de Saint-Exupéry', shelf: 'favorites',
  rating: 5, totalPages: 124, page: 46, cover: 678, catalogWork: 'OL89W', lastReadAt: 1234567,
};

test('links contain only public shelf fields and preserve art, order and positions', async () => {
  const snapshot = shelfSnapshot([
    book, { ...book, id: 'private-wish', title: 'Secret wish', status: 'wishlist', page: 0 },
    { ...book, id: 'b', status: 'tbr', display: 'horizontal' },
    { id: 'ornament/private', kind: 'cat', shelf: 'tbr' },
    { ...book, id: 'c', page: 124, display: 'cover' },
  ]);
  const link = await shelfLink(snapshot, location);
  assert.ok(link);
  assert.match(link, /^https:\/\/example.test\/books\/shelf#s=1z\.[\w-]+$/);
  const payload = link.split('s=')[1];
  const rows = JSON.parse(inflateSync(Buffer.from(payload.slice(3), 'base64url')).toString());
  assert.deepEqual(rows, [
    ['reading', book.title, book.author, 678, null, jacketIndex(book.id)],
    ['tbr', book.title, book.author, 678, 'horizontal', jacketIndex('b')],
    ['tbr', 'cat'],
    ['read', book.title, book.author, 678, 'cover', jacketIndex('c')],
  ]);
  assert.deepEqual(await readShelfLink(payload), snapshot);
  assert.equal(await shelfLink(shelfSnapshot([{ ...book, status: 'wishlist' }]), location), null);
  const reading = shelfSnapshot([book, { ...book, id: 'later', title: 'Most recent', lastReadAt: 1234568 }]);
  assert.equal('title' in reading[0] && reading[0].title, 'Most recent');
});

test('validates plain, compressed, malformed and oversized bookshelf snapshots', async () => {
  const plain = (data: unknown) => '1.' + Buffer.from(JSON.stringify(data)).toString('base64url');
  assert.deepEqual(await readShelfLink(plain([['read', 'vase']])), [{ id: '0', shelf: 'read', kind: 'vase' }]);
  for (const row of [
    ['reading', 'plant'], ['read', '__proto__'], ['tbr', 'unknown'], ['read', 'orb', 'extra'],
    ['read', 'Title', '', 'url', null, 0], ['read', 'Title', '', null, 'left', 0],
    ['read', 'Title', '', null, null, 6], ['tbr', ' ', '', null, null, 1],
    ['wishlist', 'Title', '', null, null, 0], ['read', 'Title', '', null, null, 1, 'extra'],
  ]) assert.equal(await readShelfLink(plain([row])), null);
  const padded = ' '.repeat(300000) + '[["read","cat"]]';
  for (const payload of [null, '1.', '1z.abc', '1.!', plain([]), '1.' + 'x'.repeat(8000),
    '1z.' + deflateSync(padded).toString('base64url')]) {
    assert.equal(await readShelfLink(payload), null);
  }
  assert.equal(await shelfLink(shelfSnapshot(Array(501).fill(book)), location), null);
});
