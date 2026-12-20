import { challengeKey, parseLegacyBooks } from './legacy.ts';
import {
  finishChange, libraryKey, moveBefore, newBook, orderedBooks, pageChange, statusChange, statusOf, wishChange,
  type Book, type Library, type ShelfData,
} from './library.ts';

type ShelfStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function localLibrary(getStorage: () => ShelfStorage = () => window.localStorage): Library {
  let notify: ((data: ShelfData) => void) | undefined;

  function read(storage: ShelfStorage): ShelfData {
    return { books: parseLegacyBooks(storage.getItem(libraryKey)), challenge: storage.getItem(challengeKey) };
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
  async function edit<T>(change: (books: Book[]) => T) {
    const storage = getStorage();
    const data = read(storage);
    const result = change(data.books);
    storage.setItem(libraryKey, JSON.stringify(data.books));
    notify?.(data);
    return result;
  }

  function update<T>(id: string, change: (book: Book) => T) {
    return edit(books => {
      const book = books.find(item => item.id === id);
      if (!book) throw new Error('This book is no longer on your bookshelf.');
      return change(book);
    });
  }

  return {
    observe,
    addBook: (input, destination) => edit(books => {
      const book = newBook(input, crypto.randomUUID(), destination);
      books.push(book);
      return book;
    }),
    moveWish: (id, destination) => update(id, book => {
      Object.assign(book, wishChange(book, destination));
    }),
    removeWish: id => edit(books => {
      const index = books.findIndex(book => book.id === id && statusOf(book) === 'wishlist');
      if (index < 0) throw new Error('This book is no longer on your wishlist.');
      books.splice(index, 1);
    }),
    setPage: (id, page) => update(id, book => {
      const change = pageChange(book, page);
      Object.assign(book, change);
      return change;
    }),
    moveBook: (id, before) => edit(books => {
      const order = moveBefore(books.map(book => book.id), id, before);
      books.splice(0, books.length, ...orderedBooks(books, order));
      return order;
    }),
    async setChallenge(challenge) {
      const storage = getStorage();
      const { books } = read(storage);
      if (challenge === null) storage.removeItem(challengeKey);
      else storage.setItem(challengeKey, challenge);
      notify?.({ books, challenge });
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
