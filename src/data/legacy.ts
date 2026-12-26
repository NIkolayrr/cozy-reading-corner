import { libraryKey, newBook, ratingOf, shelfData, statusOf, type ShelfItem } from './library.ts';
import { isOrnament } from './ornaments.ts';

export const challengeKey = 'cozy-reading-corner-challenge';

export function parseShelfItems(raw: string | null): ShelfItem[] {
  const data = JSON.parse(raw ?? '[]');
  if (!Array.isArray(data)) throw new Error('Invalid library.');
  const ids = new Set<string>();
  return data.map((item) => {
    if (isOrnament(item) && !ids.has(item.id)) {
      ids.add(item.id);
      return { id: item.id, kind: item.kind, shelf: item.shelf };
    }
    if (!item || typeof item.id !== 'string' || !item.id || item.id.includes('/') || ids.has(item.id)
      || typeof item.title !== 'string' || !item.title || !['next', 'favorites'].includes(item.shelf)
      || (item.author !== undefined && typeof item.author !== 'string')
      || (item.catalogGenres !== undefined && !Array.isArray(item.catalogGenres))) {
      throw new Error('Invalid book.');
    }
    ids.add(item.id);
    const book = newBook({ ...item, totalPages: item.totalPages ?? null }, item.id);
    if (item.display === 'horizontal' || item.display === 'cover') book.display = item.display;
    book.page = item.page ?? 0;
    book.status = statusOf({ ...book, status: item.status });
    if (!Number.isSafeInteger(book.page) || book.page < 0 || (book.status === 'wishlist' && book.page !== 0)
      || (book.totalPages !== null && (!Number.isSafeInteger(book.totalPages) || book.totalPages < 1 || book.page > book.totalPages))) {
      throw new Error('Invalid reading progress.');
    }
    // An empty list records a completed catalog lookup with no matching genres.
    if (item.catalogGenres?.length === 0) book.catalogGenres = [];
    if (ratingOf(item)) book.rating = item.rating;
    if (Number.isSafeInteger(item.lastReadAt)) book.lastReadAt = item.lastReadAt;
    return book;
  });
}

// Capture exactly what the reader is offered for import, including older browser shelves.
export function readShelfForImport() {
  try {
    const raw = localStorage.getItem(libraryKey);
    const challenge = localStorage.getItem(challengeKey);
    if (!raw && !challenge) return null;
    const items = parseShelfItems(raw);
    if (!items.length && !challenge) return null;
    return {
      ...shelfData(items, challenge),
      clear() {
        if (localStorage.getItem(libraryKey) === raw) localStorage.removeItem(libraryKey);
        if (localStorage.getItem(challengeKey) === challenge) localStorage.removeItem(challengeKey);
      },
    };
  } catch (error) {
    return error instanceof DOMException ? null : 'invalid' as const;
  }
}
