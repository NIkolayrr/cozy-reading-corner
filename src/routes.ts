export const routes = { room: '/', bookshelf: '/bookshelf', wishlist: '/wishlist' } as const;

export function bookSearch(bookId: string) {
  return `?${new URLSearchParams({ book: bookId })}`;
}

export function normalizeReadingRoomUrl(current: URL) {
  const url = new URL(current);
  if (url.pathname.endsWith('/index.html')) url.pathname = new URL('./', current).pathname;

  const bookId = url.searchParams.get('book');
  const timerAnchor = url.hash === '#reading-timer' ? url.hash : '';
  if (!url.hash.startsWith('#/') && (bookId !== null || timerAnchor)) {
    url.searchParams.delete('book');
    url.hash = `${routes.room}${bookId === null ? '' : bookSearch(bookId)}${timerAnchor}`;
  }
  return url;
}
