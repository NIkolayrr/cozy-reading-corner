import { routes } from '../routes.ts';
import { isCoverId, type Book } from './library.ts';

export type GiftBook = Pick<Book, 'title' | 'author' | 'cover'>;

// Keep snapshots small enough for messaging apps. Longer lists can travel as plain text.
const maxLinkLength = 2000;

export function wishlistLink(books: GiftBook[], location: URL) {
  if (!books.length) return null;
  const snapshot = books.map(({ title, author, cover }) => [title, author ?? '', cover ?? null]);
  const data = new TextEncoder().encode(JSON.stringify(snapshot));
  if (data.length > maxLinkLength) return null;
  const payload = btoa(String.fromCharCode(...data)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const url = new URL(location);
  url.search = '';
  url.hash = `${routes.wishlist}?list=${payload}`;
  return url.href.length <= maxLinkLength ? url.href : null;
}

export function readWishlist(payload: string | null): GiftBook[] | null {
  if (!payload || payload.length > maxLinkLength || !/^[\w-]+$/.test(payload)) return null;
  try {
    const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(data) || !data.length) return null;
    const books: GiftBook[] = [];
    for (const row of data) {
      if (!Array.isArray(row) || row.length !== 3) return null;
      const [title, author, cover] = row;
      if (typeof title !== 'string' || !title.trim() || title.length > 240
        || typeof author !== 'string' || author.length > 160
        || (cover !== null && !isCoverId(cover))) return null;
      books.push({ title, author, cover });
    }
    return books;
  } catch {
    return null;
  }
}

export function wishlistText(books: GiftBook[]) {
  return ['My book wishlist', ...books.map(({ title, author }) => `• ${title}${author ? ` by ${author}` : ''}`)].join('\n');
}
