export const libraryKey = 'cozy-reading-corner-library';

export const statuses = { tbr: 'To be read', reading: 'Reading', read: 'Read' };
export const genres = {
  romance: 'Romance', fantasy: 'Fantasy', science: 'Science fiction', mystery: 'Mystery and suspense',
  historical: 'Historical fiction', horror: 'Horror', literary: 'Literary fiction',
  biography: 'Biography and memoir', adventure: 'Adventure', nature: 'Nature',
};

export type ReadingStatus = keyof typeof statuses;
export type Genre = keyof typeof genres;

export interface BookInput {
  title: string;
  author?: string;
  totalPages: number | null;
  shelf: 'next' | 'favorites';
  genre?: Genre | '';
  catalogWork?: string;
  catalogAuthor?: string;
  catalogGenres?: Genre[];
  cover?: number | null;
}

export interface Book extends BookInput {
  id: string;
  page: number;
  status?: ReadingStatus;
  rating?: number;
  lastReadAt?: number;
}

export function statusOf(book: Book): ReadingStatus {
  if (book.status && Object.hasOwn(statuses, book.status)) return book.status;
  if (book.totalPages && book.page >= book.totalPages) return 'read';
  return book.page > 0 ? 'reading' : 'tbr';
}

export function genreOf(book: Book): Genre | '' {
  if (book.genre && Object.hasOwn(genres, book.genre)) return book.genre;
  const catalogGenres = Array.isArray(book.catalogGenres) ? book.catalogGenres : [];
  return catalogGenres.find((genre) => Object.hasOwn(genres, genre)) ?? '';
}

export function ratingOf({ rating }: Book) {
  return typeof rating === 'number' && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 0;
}

export function pageLabel({ page, totalPages }: Book) {
  return totalPages ? `Page ${page} of ${totalPages}` : `Page ${page}`;
}

export function isCoverId(cover: unknown): cover is number {
  return typeof cover === 'number' && Number.isSafeInteger(cover) && cover > 0;
}

function parseBooks(raw: string | null): Book[] {
  try {
    const data = JSON.parse(raw ?? '[]');
    if (Array.isArray(data)) {
      return data.filter((book) => book && typeof book.id === 'string' && typeof book.title === 'string'
        && (book.shelf === 'next' || book.shelf === 'favorites'));
    }
  } catch {
    // An invalid saved value is treated as an empty shelf.
  }
  return [];
}

export function createLibraryStore(getStorage: () => Pick<Storage, 'getItem' | 'setItem'> = () => window.localStorage) {
  const listeners = new Set<() => void>();
  let serialized: string | null | undefined;
  let books: Book[] = [];

  function getSnapshot() {
    let raw: string | null = null;
    try { raw = getStorage().getItem(libraryKey); } catch { /* Storage is optional when reading the shelf. */ }
    if (raw !== serialized) {
      serialized = raw;
      books = parseBooks(raw);
    }
    return books;
  }

  function save(next: Book[]) {
    const raw = JSON.stringify(next);
    getStorage().setItem(libraryKey, raw);
    serialized = raw;
    books = next;
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  function update(id: string, edit: (book: Book) => void) {
    const next = [...getSnapshot()];
    const index = next.findIndex((book) => book.id === id);
    if (index < 0) throw new Error('This book is no longer on your bookshelf.');
    const book = { ...next[index] };
    edit(book);
    next[index] = book;
    save(next);
    return book;
  }

  function addBook({ title, author, totalPages, shelf, genre, catalogWork, catalogAuthor, catalogGenres, cover }: BookInput) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const book: Book = { id, title, author, totalPages, shelf, page: 0, status: 'tbr' };
    if (genre !== undefined && (genre === '' || Object.hasOwn(genres, genre))) book.genre = genre;
    if (catalogWork) book.catalogWork = catalogWork;
    if (catalogAuthor) book.catalogAuthor = catalogAuthor;
    if (catalogGenres?.length) book.catalogGenres = catalogGenres;
    if (cover === null || isCoverId(cover)) book.cover = cover;
    save([...getSnapshot(), book]);
    return book;
  }

  function setStatus(id: string, status: ReadingStatus) {
    if (!Object.hasOwn(statuses, status)) throw new Error('Choose a reading status.');
    return update(id, (book) => {
      book.status = status;
      if (status === 'reading') book.lastReadAt = Date.now();
    });
  }

  function setPage(id: string, page: number) {
    return update(id, (book) => {
      if (!Number.isSafeInteger(page) || page < 0 || (book.totalPages && page > book.totalPages)) {
        throw new Error('Enter a page number within the book’s range.');
      }
      const currentStatus = statusOf(book);
      book.page = page;
      if (book.totalPages && page === book.totalPages) book.status = 'read';
      else if (page > 0 && currentStatus === 'tbr') book.status = 'reading';
      else book.status = currentStatus;
      if (book.status === 'reading') book.lastReadAt = Date.now();
    });
  }

  function finishBook(id: string) {
    return update(id, (book) => {
      if (book.totalPages) book.page = book.totalPages;
      book.status = 'read';
    });
  }

  function setGenre(id: string, genre: Genre | '') {
    if (genre !== '' && !Object.hasOwn(genres, genre)) throw new Error('Choose a genre from the list.');
    return update(id, (book) => { book.genre = genre; });
  }

  function setCatalogGenres(id: string, catalogGenres: Genre[]) {
    return update(id, (book) => {
      if (!Array.isArray(book.catalogGenres)) book.catalogGenres = catalogGenres;
    });
  }

  function setCatalogCover(id: string, workId: string, cover: number | null) {
    const book = getSnapshot().find((item) => item.id === id);
    if (book?.catalogWork !== workId || book.cover !== undefined) return;
    return update(id, (book) => { book.cover = cover; });
  }

  function setRating(id: string, rating: number) {
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw new Error('Choose a rating from 1 to 5 stars.');
    return update(id, (book) => {
      if (rating) book.rating = rating;
      else delete book.rating;
    });
  }

  function setFavorite(id: string, favorite: boolean) {
    return update(id, (book) => { book.shelf = favorite ? 'favorites' : 'next'; });
  }

  function moveBook(id: string, beforeId?: string) {
    const next = [...getSnapshot()];
    const index = next.findIndex((book) => book.id === id);
    if (index < 0 || id === beforeId) return;
    const [book] = next.splice(index, 1);
    const destination = next.findIndex((item) => item.id === beforeId && statusOf(item) === statusOf(book));
    next.splice(destination < 0 ? next.length : destination, 0, book);
    save(next);
  }

  return { getSnapshot, subscribe, addBook, setStatus, setPage, finishBook, setGenre, setCatalogGenres, setCatalogCover, setRating, setFavorite, moveBook };
}

export const library = createLibraryStore();
