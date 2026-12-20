export const libraryKey = 'cozy-reading-corner-library';

export const statuses = { tbr: 'To be read', reading: 'Reading', read: 'Read', wishlist: 'Wishlist' };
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

export interface ShelfData {
  books: Book[];
  challenge: string | null;
}

export interface Library {
  observe(receive: (data: ShelfData) => void, fail: () => void): () => void;
  addBook(input: BookInput, destination?: 'tbr' | 'wishlist'): Promise<Book>;
  moveWish(id: string, destination: 'wishlist' | 'tbr'): Promise<void>;
  removeWish(id: string): Promise<void>;
  setPage(id: string, page: number): Promise<ReturnType<typeof pageChange>>;
  moveBook(id: string, before?: string): Promise<string[]>;
  setChallenge(challenge: string | null): Promise<void>;
  setStatus(id: string, status: ReadingStatus): Promise<void>;
  finishBook(book: Book): Promise<void>;
  setGenre(id: string, genre: Genre | ''): Promise<void>;
  setRating(id: string, rating: number): Promise<void>;
  setFavorite(id: string, favorite: boolean): Promise<void>;
  setCatalogGenres(id: string, catalogGenres: Genre[]): Promise<void>;
  setCatalogCover(id: string, cover: number | null): Promise<void>;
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

export function newBook({ title, author, totalPages, shelf, genre, catalogWork, catalogAuthor, catalogGenres, cover }: BookInput, id: string, status: 'tbr' | 'wishlist' = 'tbr'): Book {
  const book: Book = { id, title, totalPages, shelf, page: 0, status };
  if (author !== undefined) book.author = author;
  if (genre !== undefined && (genre === '' || Object.hasOwn(genres, genre))) book.genre = genre;
  if (catalogWork) book.catalogWork = catalogWork;
  if (catalogAuthor) book.catalogAuthor = catalogAuthor;
  if (catalogGenres?.length) book.catalogGenres = catalogGenres;
  if (cover === null || isCoverId(cover)) book.cover = cover;
  return book;
}

export function statusChange(status: ReadingStatus) {
  if (!Object.hasOwn(statuses, status)) throw new Error('Choose a reading status.');
  return status === 'reading' ? { status, lastReadAt: Date.now() } : { status };
}

export function pageChange(book: Book, page: number) {
  if (!Number.isSafeInteger(page) || page < 0 || (book.totalPages && page > book.totalPages)) {
    throw new Error('Enter a page number within the book’s range.');
  }
  let status = statusOf(book);
  if (status === 'wishlist') throw new Error('Move this book to your shelf first.');
  if (book.totalPages && page === book.totalPages) status = 'read';
  else if (page > 0 && status === 'tbr') status = 'reading';
  return { page, ...statusChange(status) };
}

export function finishChange(book: Book) {
  return { page: book.totalPages ?? book.page, status: 'read' as const };
}

export function wishChange(book: Book | undefined, destination: 'wishlist' | 'tbr') {
  const expected = destination === 'wishlist' ? 'tbr' : 'wishlist';
  if (!book || statusOf(book) !== expected || book.page !== 0) {
    throw new Error('This book has changed since you opened it.');
  }
  return { status: destination };
}

export function moveBefore(order: string[], id: string, before?: string) {
  if (id === before || !order.includes(id)) return order;
  const next = order.filter((entry) => entry !== id);
  const index = before ? next.indexOf(before) : -1;
  next.splice(index < 0 ? next.length : index, 0, id);
  return next;
}

export function orderedBooks(books: Book[], order: string[]) {
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...books].sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity));
}
