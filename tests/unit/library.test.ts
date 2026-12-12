import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLibraryStore, genreOf, libraryKey, ratingOf, statusOf, type Book } from '../../src/data/library.ts';

const first: Book = { id: 'legacy', title: 'The Lantern Room', author: 'Mara Wells', shelf: 'favorites', page: 47, totalPages: 80, rating: 5 };
const second: Book = { id: 'later', title: 'Winter Atlas', shelf: 'next', page: 0, totalPages: null };

function fixture(initial: Book[] = [first, second]) {
  const entries = new Map([[libraryKey, JSON.stringify(initial)]]);
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
  return { entries, library: createLibraryStore(() => storage) };
}

test('reads legacy books and keeps stable snapshots between updates', () => {
  const { entries, library } = fixture();
  const old = library.getSnapshot();
  assert.equal(library.getSnapshot(), old);
  assert.equal(statusOf(old[0]), 'reading');
  assert.equal(statusOf(old[1]), 'tbr');
  assert.equal(ratingOf(old[0]), 5);
  assert.equal(old[0].shelf, 'favorites');
  let notifications = 0;
  const unsubscribe = library.subscribe(() => notifications++);
  library.setPage('legacy', 55);
  assert.equal(notifications, 1);
  assert.equal(old[0].page, 47);
  assert.equal(library.getSnapshot()[0].page, 55);
  unsubscribe();
  entries.set(libraryKey, JSON.stringify([{ ...first, page: 60 }]));
  assert.equal(library.getSnapshot()[0].page, 60);
  assert.equal(notifications, 1);
});

test('validates progress, handles final pages and finishes books with no length', () => {
  const { library } = fixture();
  assert.throws(() => library.setPage('legacy', 81), /within the book’s range/);
  assert.throws(() => library.setPage('legacy', -1), /within the book’s range/);
  assert.equal(library.getSnapshot()[0].page, 47);
  assert.equal(statusOf(library.setPage('legacy', 80)), 'read');
  assert.equal(statusOf(library.setPage('later', 9)), 'reading');
  assert.deepEqual(library.finishBook('later'), { ...second, page: 9, status: 'read', lastReadAt: library.getSnapshot()[1].lastReadAt });
});

test('keeps catalog metadata, personal preferences and order independent', () => {
  const { library } = fixture([{ ...first, page: 0 }, second]);
  library.setCatalogGenres('legacy', ['mystery']);
  assert.equal(genreOf(library.setGenre('legacy', 'romance')), 'romance');
  assert.equal(genreOf(library.setGenre('legacy', '')), 'mystery');
  library.setRating('legacy', 0);
  library.setFavorite('later', true);
  library.moveBook('later', 'legacy');
  const [a, b] = library.getSnapshot();
  assert.equal(a.id, 'later');
  assert.equal(a.shelf, 'favorites');
  assert.equal(ratingOf(b), 0);
  assert.equal(b.shelf, 'favorites');
  const c = library.addBook({ title: 'The Garden', totalPages: null, shelf: 'next', catalogWork: 'OL123W', catalogGenres: ['nature'] });
  assert.equal(c.catalogWork, 'OL123W');
  assert.equal(statusOf(c), 'tbr');
  assert.equal(genreOf(c), 'nature');
});
