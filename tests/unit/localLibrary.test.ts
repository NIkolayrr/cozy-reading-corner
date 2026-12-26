import assert from 'node:assert/strict';
import { test } from 'node:test';
import { challengeKey, parseShelfItems } from '../../src/data/legacy.ts';
import { libraryKey, shelfData } from '../../src/data/library.ts';
import { localLibrary } from '../../src/data/localLibrary.ts';

function browserShelf() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  return {
    storage,
    library: localLibrary(() => storage),
    items: () => parseShelfItems(storage.getItem(libraryKey)),
    books: () => shelfData(parseShelfItems(storage.getItem(libraryKey)), null).books,
  };
}

test('guest edits retain shelf order, wish status and metadata across storage reads', async () => {
  const { storage, library, books } = browserShelf();
  const first = await library.addBook({ title: 'Winter Atlas', shelf: 'next', totalPages: 80 });
  const wish = await library.addBook({ title: 'The Lantern Room', shelf: 'next', totalPages: null }, 'wishlist');
  await assert.rejects(library.setPage(wish.id, 12));
  await assert.rejects(library.removeWish(first.id));
  await library.moveWish(wish.id, 'tbr');
  await library.moveItem(wish.id, first.id);
  await library.setFavorite(first.id, true);
  await library.setRating(first.id, 5);
  await library.setGenre(first.id, 'mystery');
  await library.setCatalogGenres(first.id, []);
  await library.setCatalogCover(first.id, 45);
  await library.setChallenge('holiday');
  assert.equal(storage.getItem(challengeKey), 'holiday');
  assert.deepEqual(books(), [
    { ...wish, status: 'tbr' },
    { ...first, shelf: 'favorites', rating: 5, genre: 'mystery', catalogGenres: [], cover: 45 },
  ]);
  await library.moveWish(wish.id, 'wishlist');
  await library.removeWish(wish.id);
  await library.setRating(first.id, 0);
  await library.setChallenge(null);
  assert.equal(storage.getItem(challengeKey), null);
  assert.equal(books().length, 1);
  assert.equal(books()[0].rating, undefined);
});

test('guest progress uses the latest stored book and failures leave it intact', async () => {
  const { storage, library, books } = browserShelf();
  const secondTab = localLibrary(() => storage);
  const book = await library.addBook({ title: 'The Garden', totalPages: 80, shelf: 'next' });
  assert.equal((await secondTab.setPage(book.id, 25)).status, 'reading');
  await assert.rejects(library.moveWish(book.id, 'wishlist'));
  await assert.rejects(library.setPage(book.id, 81));
  await library.setFavorite(book.id, true);
  assert.equal(books()[0].page, 25);
  await library.finishBook(book);
  assert.equal(books()[0].page, 80);
  assert.equal(books()[0].status, 'read');
  const before = storage.getItem(libraryKey);
  const full = localLibrary(() => ({ ...storage, setItem() { throw new DOMException('Full', 'QuotaExceededError'); } }));
  await assert.rejects(full.setRating(book.id, 1), { name: 'QuotaExceededError' });
  assert.equal(storage.getItem(libraryKey), before);
  storage.setItem(libraryKey, 'damaged');
  await assert.rejects(library.addBook(book));
  assert.equal(storage.getItem(libraryKey), 'damaged');
});

test('guest ornaments keep independent positions and never become books', async () => {
  const { storage, library, books, items } = browserShelf();
  const first = await library.addBook({ title: 'The Garden', totalPages: 80, shelf: 'next' });
  const second = await library.addBook({ title: 'Winter Atlas', totalPages: null, shelf: 'next' });
  const vase = { id: `ornament/${crypto.randomUUID()}`, kind: 'vase', shelf: 'tbr' } as const;
  const copy = { ...vase, id: `ornament/${crypto.randomUUID()}` };
  await library.changeOrnament(vase, 'add');
  await library.changeOrnament(copy, 'add');
  await library.moveItem(vase.id, second.id);
  await library.setChallenge('holiday');
  assert.deepEqual(items(), [first, vase, second, copy]);
  assert.deepEqual(books(), [first, second]);

  const anotherTab = localLibrary(() => storage);
  await anotherTab.changeOrnament({ ...vase, kind: 'clock' }, 'edit');
  await library.changeOrnament(copy, 'remove');
  assert.deepEqual(items(), [first, { ...vase, kind: 'clock' }, second]);
  await assert.rejects(anotherTab.changeOrnament(copy, 'edit'));
  await assert.rejects(library.changeOrnament({ ...vase, id: first.id }, 'remove'));
  await assert.rejects(library.setPage(vase.id, 12));
  assert.deepEqual(books(), [first, second]);
  assert.throws(() => parseShelfItems(JSON.stringify([vase, vase])));
  assert.throws(() => parseShelfItems(JSON.stringify([{ ...vase, kind: 'unknown' }])));
  assert.throws(() => parseShelfItems(JSON.stringify([{ ...vase, shelf: 'wishlist' }])));
});
