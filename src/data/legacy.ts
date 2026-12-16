import { libraryKey, newBook, ratingOf, statusOf, type Book } from './library.ts';

const challengeKey = 'cozy-reading-corner-challenge';

export function parseLegacyBooks(raw: string | null): Book[] {
  const data = JSON.parse(raw ?? '[]');
  if (!Array.isArray(data)) throw new Error('Invalid library.');
  const ids = new Set<string>();
  return data.map((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || item.id.includes('/') || ids.has(item.id)
      || typeof item.title !== 'string' || !item.title || !['next', 'favorites'].includes(item.shelf)) {
      throw new Error('Invalid book.');
    }
    ids.add(item.id);
    const book = newBook({ ...item, totalPages: item.totalPages ?? null }, item.id);
    book.page = item.page ?? 0;
    book.status = statusOf({ ...book, status: item.status });
    if (ratingOf(item)) book.rating = item.rating;
    if (Number.isSafeInteger(item.lastReadAt)) book.lastReadAt = item.lastReadAt;
    return book;
  });
}

// Read the old keys only for an explicit, one-time import into the chosen account.
export function readLegacy() {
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
