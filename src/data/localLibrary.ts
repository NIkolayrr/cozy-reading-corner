import { challengeKey, parseShelfItems } from './legacy.ts';
import { changeOrnament } from './ornaments.ts';
import {
  finishChange, itemId, libraryKey, moveBefore, newBook, pageChange, shelfData, statusChange, statusOf, wishChange,
  type Book, type Library, type ShelfData, type ShelfItem,
} from './library.ts';

type ShelfStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function localLibrary(getStorage: () => ShelfStorage = () => window.localStorage): Library {
  let notify: ((data: ShelfData) => void) | undefined;

  function read(storage: ShelfStorage): ShelfData {
    return shelfData(parseShelfItems(storage.getItem(libraryKey)), storage.getItem(challengeKey));
  }

  function observe(receive: (data: ShelfData) => void, fail: () => void) {
    function refresh() {
      try { receive(read(getStorage())); } catch { fail(); }
    }
    function onStorage(event: StorageEvent) {
      if (event.key === libraryKey || event.key === challengeKey || event.key === null) refresh();
    }
    notify = receive;
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', refresh);
    refresh();
    return () => {
      notify = undefined;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', refresh);
    };
  }

  // Read a fresh copy for each edit. Publish it only after the browser accepts the write.
  async function edit<T>(change: (items: ShelfItem[]) => T) {
    const storage = getStorage();
    const items = parseShelfItems(storage.getItem(libraryKey));
    const result = change(items);
    const challenge = storage.getItem(challengeKey);
    storage.setItem(libraryKey, JSON.stringify(items));
    notify?.(shelfData(items, challenge));
    return result;
  }

  function update<T>(id: string, change: (book: Book) => T) {
    return edit(items => {
      const book = items.find(item => item.id === id);
      if (!book || !('title' in book)) throw new Error('This book is no longer on your bookshelf.');
      return change(book);
    });
  }

  return {
    observe,
    addBook: (input, destination) => edit(items => {
      const book = newBook(input, crypto.randomUUID(), destination);
      items.push(book);
      return book;
    }),
    moveWish: (id, destination) => update(id, book => {
      Object.assign(book, wishChange(book, destination));
    }),
    removeWish: id => edit(items => {
      const index = items.findIndex(book => book.id === id && 'title' in book && statusOf(book) === 'wishlist');
      if (index < 0) throw new Error('This book is no longer on your wishlist.');
      items.splice(index, 1);
    }),
    setPage: (id, page) => update(id, book => {
      const change = pageChange(book, page);
      Object.assign(book, change);
      return change;
    }),
    moveItem: (id, before) => edit(items => moveBefore(items, id, before).map(itemId)),
    setBookDisplay: (id, display) => update(id, book => {
      if (display === 'vertical') delete book.display;
      else book.display = display;
    }),
    changeOrnament: (ornament, action) => edit(items => changeOrnament(items, ornament, action)),
    async setChallenge(challenge) {
      const storage = getStorage();
      const { items } = read(storage);
      if (challenge === null) storage.removeItem(challengeKey);
      else storage.setItem(challengeKey, challenge);
      notify?.(shelfData(items, challenge));
    },
    setStatus: (id, status) => update(id, book => { Object.assign(book, statusChange(status)); }),
    finishBook: ({ id }) => update(id, book => { Object.assign(book, finishChange(book)); }),
    setGenre: (id, genre) => update(id, book => { book.genre = genre; }),
    setRating: (id, rating) => update(id, book => {
      if (rating) book.rating = rating;
      else delete book.rating;
    }),
    setFavorite: (id, favorite) => update(id, book => { book.shelf = favorite ? 'favorites' : 'next'; }),
    setCatalogGenres: (id, genres) => update(id, book => { book.catalogGenres = genres; }),
    setCatalogCover: (id, cover) => update(id, book => { book.cover = cover; }),
  };
}
