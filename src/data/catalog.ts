import { genres as genreLabels, isCoverId, statusOf, type Book, type Genre } from './library.ts';

export interface CatalogBook {
  title: string;
  author: string;
  catalogWork?: string;
  catalogAuthor?: string;
  catalogGenres: Genre[];
  year: number | null;
  cover: number | null;
}

interface SearchRecord {
  key?: string;
  title?: string;
  author_name?: string[];
  author_key?: string[];
  first_publish_year?: number;
  cover_i?: number;
  subject?: string[];
}

interface Author { author: string; catalogAuthor?: string }
interface WorkRecord { subjects?: string[]; covers?: number[] }
export interface CommunityRating { average: number; count: number }

const searchUrl = "https://openlibrary.org/search.json";
const fields = "key,title,author_name,author_key,first_publish_year,cover_i,subject";
const genres: Record<Genre, { subject: string; match: RegExp }> = {
  romance: { subject: "romance", match: /\b(romance|romantic fiction|love stories)\b/i },
  fantasy: { subject: "fantasy", match: /\b(fantasy|magic|fairy tales)\b/i },
  science: { subject: "science fiction", match: /\b(science fiction|space opera|dystopian fiction)\b/i },
  mystery: { subject: "mystery", match: /\b(mystery|mysteries|detective fiction|thrillers?|suspense)\b/i },
  historical: { subject: "historical fiction", match: /\bhistorical fiction\b/i },
  horror: { subject: "horror", match: /\bhorror\b/i },
  literary: { subject: "literary fiction", match: /\bliterary fiction\b/i },
  biography: { subject: "biography", match: /\b(biography|biographies|autobiography|memoirs?)\b/i },
  adventure: { subject: "adventure stories", match: /\b(adventure stories|adventure fiction)\b/i },
  nature: { subject: "nature", match: /^nature$|\b(nature writing|natural history|wildlife)\b/i },
};
const cache = new Map<string, unknown>();
let nextRequestAt = 0;

function normalized(text?: string) {
  return typeof text === "string" ? text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "") : "";
}

function genresFrom(subjects?: string[]): Genre[] {
  if (!Array.isArray(subjects)) return [];
  return (Object.keys(genres) as Genre[]).filter((key) => subjects.some((subject) => genres[key].match.test(subject)));
}

function toResult(record: SearchRecord): CatalogBook {
  const authorKey = record.author_key?.[0];
  return {
    title: typeof record.title === "string" ? record.title.trim() : "",
    author: record.author_name?.[0] ?? "",
    catalogWork: /OL\d+W$/.exec(record.key ?? '')?.[0],
    catalogAuthor: authorKey && /^OL\d+A$/.test(authorKey) ? authorKey : undefined,
    catalogGenres: genresFrom(record.subject),
    year: typeof record.first_publish_year === 'number' && Number.isSafeInteger(record.first_publish_year) ? record.first_publish_year : null,
    cover: isCoverId(record.cover_i) ? record.cover_i : null,
  };
}

async function request<T>(url: string, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  if (cache.has(url)) return cache.get(url) as T;

  const now = Date.now();
  const delay = Math.max(0, nextRequestAt - now);
  nextRequestAt = now + delay + 1100;
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  signal.throwIfAborted();
  if (cache.has(url)) return cache.get(url) as T;

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Open Library search failed.");
  const data: unknown = await response.json();
  cache.set(url, data);
  return data as T;
}

async function lookup(parameters: Record<string, string | number>, signal: AbortSignal) {
  const query = new URLSearchParams({ fields });
  for (const [key, value] of Object.entries(parameters)) query.set(key, String(value));
  const data = await request<{ docs: SearchRecord[] }>(`${searchUrl}?${query}`, signal);
  return data.docs.map(toResult).filter((book) => book.title);
}

function search(query: string, signal: AbortSignal) {
  const isbn = query.replace(/^isbn(?:-1[03])?\s*:?\s*/i, "").replace(/[\s-]/g, "");
  const q = /^(?:\d{13}|\d{9}[\dX])$/i.test(isbn) ? `isbn:${isbn.toUpperCase()}` : query;
  return lookup({ q, limit: 8 }, signal);
}

function authorsFrom(books: Book[]) {
  const authors = new Map<string, Author>();
  const ordered = [...books].sort((a, b) => Number(b.shelf === "favorites") - Number(a.shelf === "favorites"));
  for (const { author, catalogAuthor } of ordered) {
    const name = normalized(author);
    if (author && name && !authors.has(name)) authors.set(name, { author, catalogAuthor });
  }
  return Array.from(authors.values());
}

async function byAuthor({ author, catalogAuthor }: Author, page: number, signal: AbortSignal) {
  const query: Record<string, string> = catalogAuthor ? { q: `author_key:${catalogAuthor}` } : { author };
  const results = await lookup({ ...query, page, limit: 12 }, signal);
  const name = normalized(author);
  return results.filter((book) => (catalogAuthor && book.catalogAuthor === catalogAuthor) || normalized(book.author) === name);
}

function owns(books: Book[], result: Pick<CatalogBook, 'title' | 'author' | 'catalogWork'>) {
  const name = normalized(result.title);
  const author = normalized(result.author);
  return books.some((book) => {
    if (result.catalogWork && book.catalogWork === result.catalogWork) return true;
    const shelfAuthor = normalized(book.author);
    return normalized(book.title) === name && (!shelfAuthor || !author || shelfAuthor === author);
  });
}

function preferenceWeight(book: Book) {
  return 1 + (book.shelf === "favorites" ? 2 : 0) + (statusOf(book) === "read" ? 1 : 0);
}

function shelfGenres(books: Book[]) {
  const scores = new Map<Genre, { genre: Genre; book: Book; score: number }>();
  for (const book of books) {
    if (!Array.isArray(book.catalogGenres)) continue;
    const weight = preferenceWeight(book);
    for (const genre of book.catalogGenres) {
      if (!Object.hasOwn(genres, genre)) continue;
      const preference = scores.get(genre) ?? { genre, book, score: 0 };
      preference.score += weight;
      if (weight > preferenceWeight(preference.book)) preference.book = book;
      scores.set(genre, preference);
    }
  }
  return Array.from(scores.values()).sort((a, b) => b.score - a.score);
}

async function findBookGenres(book: Book, signal: AbortSignal) {
  if (book.catalogWork && /^OL\d+W$/.test(book.catalogWork)) {
    const work = await request<WorkRecord>(`https://openlibrary.org/works/${book.catalogWork}.json`, signal);
    return genresFrom(work.subjects);
  }

  const parameters: Record<string, string | number> = { title: book.title, limit: 5 };
  if (book.author) parameters.author = book.author;
  const results = await lookup(parameters, signal);
  const matches = results.filter((result) => normalized(result.title) === normalized(book.title)
    && (!book.author || normalized(result.author) === normalized(book.author)));
  if (!book.author && matches.length !== 1) return [];
  return matches[0]?.catalogGenres ?? [];
}

async function findBookCover(workId: string, signal: AbortSignal) {
  const work = await request<WorkRecord>(`https://openlibrary.org/works/${workId}.json`, signal);
  return Array.isArray(work.covers) ? work.covers.find(isCoverId) ?? null : null;
}

async function communityRating(workId: string, signal: AbortSignal): Promise<CommunityRating | null> {
  const data = await request<{ summary?: Partial<CommunityRating> }>(`https://openlibrary.org/works/${workId}/ratings.json`, signal);
  const { average, count } = data.summary ?? {};
  if (typeof average === 'number' && average >= 1 && average <= 5 && typeof count === 'number' && Number.isSafeInteger(count) && count > 0) {
    return { average, count };
  }
  return null;
}

async function recommend(books: Book[], round: number, signal: AbortSignal): Promise<{ results: CatalogBook[]; reason: string }> {
  if (!books.length) return { results: [], reason: '' };
  const preferences = shelfGenres(books);
  let book: Book;
  let genre: Genre | undefined;
  let page: number;

  if (preferences.length) {
    ({ book, genre } = preferences[round % preferences.length]);
    page = Math.floor(round / preferences.length) + 1;
  } else {
    const ordered = [...books].sort((a, b) => preferenceWeight(b) - preferenceWeight(a));
    book = ordered[round % ordered.length];
    [genre] = await findBookGenres(book, signal);
    page = Math.floor(round / ordered.length) + 1;
  }

  if (genre) {
    const { subject } = genres[genre];
    const label = genreLabels[genre];
    const results = await lookup({ q: `subject:"${subject}"`, page, limit: 14 }, signal);
    const authors = new Set(books.map((owned) => normalized(owned.author)));
    const matching = results.filter((result) => result.catalogGenres.includes(genre) && !owns(books, result));
    matching.sort((a, b) => Number(authors.has(normalized(a.author))) - Number(authors.has(normalized(b.author))));
    return { results: matching.slice(0, 6), reason: `${label} picks inspired by ${book.title}` };
  }

  const authorMatches = book.author ? await byAuthor({ author: book.author, catalogAuthor: book.catalogAuthor }, page, signal) : [];
  return { results: authorMatches.filter((result) => !owns(books, result)).slice(0, 6), reason: `Picks inspired by ${book.title}` };
}

export const catalog = { search, authorsFrom, byAuthor, owns, recommend, findBookGenres, findBookCover, communityRating };
