const readingLibrary = (() => {
  const key = "cozy-reading-corner-library";
  const shelves = new Set(["next", "favorites"]);
  const statuses = { tbr: "To be read", reading: "Reading", read: "Read" };
  const genres = {
    romance: "Romance",
    fantasy: "Fantasy",
    science: "Science fiction",
    mystery: "Mystery and suspense",
    historical: "Historical fiction",
    horror: "Horror",
    literary: "Literary fiction",
    biography: "Biography and memoir",
    adventure: "Adventure",
    nature: "Nature",
  };

  function getBooks() {
    try {
      const books = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (!Array.isArray(books)) return [];
      return books.filter((book) => book && typeof book.id === "string" && typeof book.title === "string" && shelves.has(book.shelf));
    } catch {
      return [];
    }
  }

  function getBook(id) {
    return getBooks().find((book) => book.id === id);
  }

  function save(books) {
    localStorage.setItem(key, JSON.stringify(books));
  }

  function addBook({ title, author, totalPages, shelf, genre, catalogWork, catalogAuthor, catalogGenres }) {
    const books = getBooks();
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const book = { id, title, author, totalPages, shelf, page: 0, status: "tbr" };
    if (genre === "" || Object.hasOwn(genres, genre)) book.genre = genre;
    if (catalogWork) book.catalogWork = catalogWork;
    if (catalogAuthor) book.catalogAuthor = catalogAuthor;
    if (catalogGenres?.length) book.catalogGenres = catalogGenres;
    books.push(book);
    save(books);
    return book;
  }

  function statusOf(book) {
    if (Object.hasOwn(statuses, book.status)) return book.status;
    if (book.totalPages && book.page >= book.totalPages) return "read";
    return book.page > 0 ? "reading" : "tbr";
  }

  function genreOf(book) {
    if (Object.hasOwn(genres, book.genre)) return book.genre;
    const catalogGenres = Array.isArray(book.catalogGenres) ? book.catalogGenres : [];
    return catalogGenres.find((genre) => Object.hasOwn(genres, genre)) ?? "";
  }

  function ratingOf(book) {
    const { rating } = book;
    return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 0;
  }

  function updateBook(id, edit) {
    const books = getBooks();
    const book = books.find((item) => item.id === id);
    if (!book) throw new Error("This book is no longer on your bookshelf.");
    edit(book);
    save(books);
    return book;
  }

  function setStatus(id, status) {
    if (!Object.hasOwn(statuses, status)) throw new Error("Choose a reading status.");
    return updateBook(id, (book) => {
      book.status = status;
      if (status === "reading") book.lastReadAt = Date.now();
    });
  }

  function setGenre(id, genre) {
    if (genre !== "" && !Object.hasOwn(genres, genre)) throw new Error("Choose a genre from the list.");
    return updateBook(id, (book) => { book.genre = genre; });
  }

  function setCatalogGenres(id, catalogGenres) {
    return updateBook(id, (book) => {
      if (!Array.isArray(book.catalogGenres)) book.catalogGenres = catalogGenres;
    });
  }

  function setRating(id, rating) {
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw new Error("Choose a rating from 1 to 5 stars.");
    return updateBook(id, (book) => {
      if (rating) book.rating = rating;
      else delete book.rating;
    });
  }

  function setFavorite(id, favorite) {
    return updateBook(id, (book) => { book.shelf = favorite ? "favorites" : "next"; });
  }

  function moveBook(id, beforeId) {
    const books = getBooks();
    const index = books.findIndex((book) => book.id === id);
    if (index < 0 || id === beforeId) return;

    const [book] = books.splice(index, 1);
    const destination = books.findIndex((item) => item.id === beforeId);
    books.splice(destination < 0 ? books.length : destination, 0, book);
    save(books);
  }

  function setPage(id, page) {
    return updateBook(id, (book) => {
      if (!Number.isSafeInteger(page) || page < 0 || (book.totalPages && page > book.totalPages)) {
        throw new Error("Enter a page number within the book’s range.");
      }

      const currentStatus = statusOf(book);
      book.page = page;
      if (book.totalPages && page === book.totalPages) book.status = "read";
      else if (page > 0 && currentStatus === "tbr") book.status = "reading";
      else book.status = currentStatus;
      if (book.status === "reading") book.lastReadAt = Date.now();
    });
  }

  function preparePageInput(input, book) {
    input.value = book.page;
    if (book.totalPages) input.max = book.totalPages;
    else input.removeAttribute("max");
  }

  return { key, statuses, genres, getBooks, getBook, addBook, moveBook, statusOf, genreOf, ratingOf, setStatus, setGenre, setCatalogGenres, setRating, setFavorite, setPage, preparePageInput };
})();
