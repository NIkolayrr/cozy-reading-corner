export const routes = { room: '/', bookshelf: '/bookshelf', wishlist: '/wishlist', sharedShelf: '/shelf' } as const;

export function bookSearch(bookId: string) {
  return `?${new URLSearchParams({ book: bookId })}`;
}

const snapshotKeys = { [routes.sharedShelf]: 's', [routes.wishlist]: 'list' } as const;

// Keep book data in the fragment so it never travels with the page request.
export function snapshotUrl(current: URL, route: keyof typeof snapshotKeys, payload: string) {
  const url = current.protocol === 'file:' ? new URL(current) : new URL(route.slice(1), current);
  url.search = '';
  url.hash = `${snapshotKeys[route]}=${payload}`;
  return url;
}

export function snapshotPayload(hash: string, route: keyof typeof snapshotKeys) {
  return new URLSearchParams(hash.slice(1)).get(snapshotKeys[route]);
}

export function normalizeSiteUrl(current: URL) {
  const url = new URL(current);
  if (url.pathname.endsWith('/index.html')) url.pathname = new URL('./', current).pathname;

  // GitHub Pages serves route directories with a trailing slash.
  const path = Object.values(routes).find(route => url.pathname === route + '/');
  if (path) url.pathname = path;

  // Old bookmarks used #/bookshelf?book=…, #/?book=…#reading-timer and #/shelf?s=….
  const legacy = url.hash.match(/^#(\/[^?#]*)(\?[^#]*)?(#.*)?$/);
  const route = Object.values(routes).find(value => value === legacy?.[1]);
  if (legacy && route) {
    const params = new URLSearchParams(legacy[2]);
    if (route === routes.wishlist || route === routes.sharedShelf) {
      return snapshotUrl(url, route, params.get(snapshotKeys[route]) ?? '');
    }
    url.pathname = route;
    for (const [key, value] of params) url.searchParams.set(key, value);
    url.hash = legacy[3] ?? '';
  }
  return url;
}
