const bookCatalog = (() => {
  const searchUrl = "https://openlibrary.org/search.json";
  const fields = "key,title,author_name,author_key,first_publish_year,cover_i,subject";
  const genres = {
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
  const cache = new Map();
  let nextRequestAt = 0;

  function normalized(text) {
    return typeof text === "string" ? text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "") : "";
  }

  function genresFrom(subjects) {
    if (!Array.isArray(subjects)) return [];
    return Object.keys(genres).filter((key) => subjects.some((subject) => genres[key].match.test(subject)));
  }

  function toResult(record) {
    return {
      title: typeof record.title === "string" ? record.title.trim() : "",
      author: record.author_name?.[0] ?? "",
      catalogWork: /OL\d+W$/.exec(record.key)?.[0],
      catalogAuthor: /^OL\d+A$/.test(record.author_key?.[0]) ? record.author_key[0] : undefined,
      catalogGenres: genresFrom(record.subject),
      year: Number.isSafeInteger(record.first_publish_year) ? record.first_publish_year : null,
      cover: Number.isSafeInteger(record.cover_i) && record.cover_i > 0 ? record.cover_i : null,
    };
  }

  async function request(url, signal) {
    if (cache.has(url)) return cache.get(url);

    const now = Date.now();
    const delay = Math.max(0, nextRequestAt - now);
    nextRequestAt = now + delay + 1100;
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (signal.aborted) throw signal.reason;
    if (cache.has(url)) return cache.get(url);

    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Open Library search failed.");
    const data = await response.json();
    cache.set(url, data);
    return data;
  }

  async function lookup(parameters, signal) {
    const url = `${searchUrl}?${new URLSearchParams({ ...parameters, fields })}`;
    const data = await request(url, signal);
    return data.docs.map(toResult).filter((book) => book.title);
  }

  function search(query, signal) {
    const isbn = query.replace(/^isbn(?:-1[03])?\s*:?\s*/i, "").replace(/[\s-]/g, "");
    const q = /^(?:\d{13}|\d{9}[\dX])$/i.test(isbn) ? `isbn:${isbn.toUpperCase()}` : query;
    return lookup({ q, limit: 8 }, signal);
  }

  function authorsFrom(books) {
    const authors = new Map();
    const ordered = [...books].sort((a, b) => Number(b.shelf === "favorites") - Number(a.shelf === "favorites"));
    for (const { author, catalogAuthor } of ordered) {
      const name = normalized(author);
      if (name && !authors.has(name)) authors.set(name, { author, catalogAuthor });
    }
    return Array.from(authors.values());
  }

  async function byAuthor({ author, catalogAuthor }, page, signal) {
    const query = catalogAuthor ? { q: `author_key:${catalogAuthor}` } : { author };
    const results = await lookup({ ...query, page, limit: 12 }, signal);
    const name = normalized(author);
    return results.filter((book) => (catalogAuthor && book.catalogAuthor === catalogAuthor) || normalized(book.author) === name);
  }

  function owns(books, result) {
    const name = normalized(result.title);
    const author = normalized(result.author);
    return books.some((book) => {
      if (result.catalogWork && book.catalogWork === result.catalogWork) return true;
      const shelfAuthor = normalized(book.author);
      return normalized(book.title) === name && (!shelfAuthor || !author || shelfAuthor === author);
    });
  }

  function preferenceWeight(book) {
    return 1 + (book.shelf === "favorites" ? 2 : 0) + (readingLibrary.statusOf(book) === "read" ? 1 : 0);
  }

  function shelfGenres(books) {
    const scores = new Map();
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

  async function findBookGenres(book, signal) {
    if (/^OL\d+W$/.test(book.catalogWork)) {
      const work = await request(`https://openlibrary.org/works/${book.catalogWork}.json`, signal);
      return genresFrom(work.subjects);
    }

    const parameters = book.author ? { title: book.title, author: book.author, limit: 5 } : { title: book.title, limit: 5 };
    const results = await lookup(parameters, signal);
    const matches = results.filter((result) => normalized(result.title) === normalized(book.title)
      && (!book.author || normalized(result.author) === normalized(book.author)));
    if (!book.author && matches.length !== 1) return [];
    return matches[0]?.catalogGenres ?? [];
  }

  async function communityRating(workId, signal) {
    const data = await request(`https://openlibrary.org/works/${workId}/ratings.json`, signal);
    const { average, count } = data.summary ?? {};
    if (Number.isFinite(average) && average >= 1 && average <= 5 && Number.isSafeInteger(count) && count > 0) {
      return { average, count };
    }
    return null;
  }

  async function recommend(books, round, signal) {
    const preferences = shelfGenres(books);
    let book;
    let genre;
    let page;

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
      const label = readingLibrary.genres[genre];
      const results = await lookup({ q: `subject:"${subject}"`, page, limit: 14 }, signal);
      const authors = new Set(books.map((owned) => normalized(owned.author)));
      const matching = results.filter((result) => result.catalogGenres.includes(genre) && !owns(books, result));
      matching.sort((a, b) => Number(authors.has(normalized(a.author))) - Number(authors.has(normalized(b.author))));
      return { results: matching.slice(0, 6), reason: `${label} picks inspired by ${book.title}` };
    }

    const authorMatches = book.author ? await byAuthor(book, page, signal) : [];
    return { results: authorMatches.filter((result) => !owns(books, result)).slice(0, 6), reason: `Picks inspired by ${book.title}` };
  }

  return { search, authorsFrom, byAuthor, owns, recommend, findBookGenres, communityRating };
})();
