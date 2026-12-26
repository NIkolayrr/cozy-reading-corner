import { parseShelfItems } from '../../src/data/legacy.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishChange, genreOf, moveBefore, newBook, orderedItems, pageChange, ratingOf, shelfData, statusOf, type Book } from '../../src/data/library.ts';

const first: Book = { id: 'legacy', title: 'The Lantern Room', author: 'Mara Wells', shelf: 'favorites', page: 47, totalPages: 80, rating: 5 };
const second: Book = { id: 'later', title: 'Winter Atlas', shelf: 'next', page: 0, totalPages: null };

test('preserves legacy fields and rejects an unsafe or damaged import before writing', () => {
  const [book, other] = shelfData(parseShelfItems(JSON.stringify([first, second])), null).books;
  assert.equal(statusOf(book), 'reading');
  assert.equal(statusOf(other), 'tbr');
  assert.equal(ratingOf(book), 5);
  assert.equal(book.shelf, 'favorites');
  assert.throws(() => parseShelfItems('invalid'));
  assert.throws(() => parseShelfItems(JSON.stringify([first, first])));
  assert.throws(() => parseShelfItems(JSON.stringify([{ ...first, id: 'a/b/c' }])));
});

test('validates progress, handles final pages and finishes books with no length', () => {
  assert.throws(() => pageChange(first, 81), /within the book’s range/);
  assert.throws(() => pageChange(first, -1), /within the book’s range/);
  assert.equal(first.page, 47);
  assert.equal(pageChange(first, 80).status, 'read');
  const reading = { ...second, ...pageChange(second, 9) };
  assert.equal(reading.status, 'reading');
  assert.deepEqual(finishChange(reading), { page: 9, status: 'read' });
});

test('keeps catalog metadata, personal preferences and order independent', () => {
  const input = { ...first, catalogGenres: ['mystery' as const] };
  assert.equal(genreOf({ ...input, genre: 'romance' }), 'romance');
  assert.equal(genreOf({ ...input, genre: '' }), 'mystery');
  const order = moveBefore([first.id, second.id], second.id, first.id);
  const added = newBook({ title: 'The Garden', totalPages: null, shelf: 'next', catalogWork: 'OL123W', catalogGenres: ['nature'] }, 'garden');
  assert.deepEqual(orderedItems([first, second, added], order), [second, first, added]);
  assert.deepEqual(moveBefore(order, second.id), [first.id, second.id]);
  assert.equal(added.catalogWork, 'OL123W');
  assert.equal(statusOf(added), 'tbr');
  assert.equal(genreOf(added), 'nature');
  assert.ok(!Object.values(added).includes(undefined));
});
