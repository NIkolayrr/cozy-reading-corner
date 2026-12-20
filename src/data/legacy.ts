import { libraryKey, newBook, ratingOf, statusOf, type Book } from './library.ts';

export const challengeKey = 'cozy-reading-corner-challenge';

export function parseLegacyBooks(raw: string | null): Book[] {
  const data = JSON.parse(raw ?? '[]');
  if (!Array.isArray(data)) throw new Error('Invalid library.');
  const ids = new Set<string>();
  return data.map((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || item.id.includes('/') || ids.has(item.id)
      || typeof item.title !== 'string' || !item.title || !['next', 'favorites'].includes(item.shelf)
      || (item.author !== undefined && typeof item.author !== 'string')
      || (item.catalogGenres !== undefined && !Array.isArray(item.catalogGenres))) {
      throw new Error('Invalid book.');
    }
    ids.add(item.id);
    const book = newBook({ ...item, totalPages: item.totalPages ?? null }, item.id);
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
    const books = parseLegacyBooks(raw);
    if (!books.length && !challenge) return null;
    return {
      books, challenge,
      clear() {
        if (localStorage.getItem(libraryKey) === raw) localStorage.removeItem(libraryKey);
        if (localStorage.getItem(challengeKey) === challenge) localStorage.removeItem(challengeKey);
      },
    };
  } catch (error) {
    return error instanceof DOMException ? null : 'invalid' as const;
  }
}
