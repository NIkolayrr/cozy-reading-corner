const bookshelves = document.querySelector("#bookshelves");
const shelfRows = Array.from(bookshelves.querySelectorAll("[data-shelf]"));
const bookTemplate = document.querySelector("#shelf-book-template");
const bookCount = document.querySelector("#book-count");
const libraryFeedback = document.querySelector("#library-feedback");
const currentReading = document.querySelector("#current-reading");
const currentReadingList = currentReading.querySelector("ul");
const currentReadingTheme = currentReading.querySelector(".current-reading-theme");
const currentReadingTemplate = document.querySelector("#current-reading-template");
const libraryViews = document.querySelector("#library-views");
const shelfView = document.querySelector("#shelf-view");
const recommendationsView = document.querySelector("#recommendations");
const addBookButton = document.querySelector("#add-book");
const pickNextBookButton = document.querySelector("#pick-next-book");
const shelfToolbar = document.querySelector("#shelf-toolbar");
const libraryNavigation = shelfToolbar.parentElement;
const arrangeButton = document.querySelector("#arrange-books");
const moveActions = document.querySelector("#shelf-move-actions");
const selectedBookName = document.querySelector("#selected-book-name");
const moveLeft = document.querySelector("#move-book-left");
const moveRight = document.querySelector("#move-book-right");
const addDialog = document.querySelector("#add-book-dialog");
const addForm = document.querySelector("#add-book-form");
const addFeedback = document.querySelector("#add-book-feedback");
const catalog = document.querySelector("#book-catalog");
const catalogForm = document.querySelector("#book-search-form");
const catalogFeedback = document.querySelector("#catalog-feedback");
const catalogResults = document.querySelector("#catalog-results");
const catalogCredit = document.querySelector("#catalog-credit");
const catalogTemplate = document.querySelector("#catalog-book-template");
const catalogSearch = catalogForm.querySelector('button[type="submit"]');
const suggestBooks = document.querySelector("#suggest-books");
const bookDialog = document.querySelector("#book-dialog");
const bookTitle = document.querySelector("#book-title");
const bookAuthor = document.querySelector("#book-author");
const communityRatingLink = document.querySelector("#book-community-rating");
const communityRatingLine = communityRatingLink.parentElement;
const pageSummary = document.querySelector("#book-page-summary");
const pageMeter = document.querySelector("#book-progress");
const pageForm = document.querySelector("#book-progress-form");
const pageFeedback = document.querySelector("#book-progress-feedback");
const readBookLink = document.querySelector("#read-shelf-book");
const finishBookButton = document.querySelector("#finish-book");
const favoriteBookButton = document.querySelector("#favorite-book");
const clearBookRating = document.querySelector("#clear-book-rating");
const genreLookups = new Map();
const jackets = [
  { color: "#152b43", width: 3.1, height: 91 },
  { color: "#5c2832", width: 2.85, height: 84 },
  { color: "#284434", width: 3.6, height: 96 },
  { color: "#743e2b", width: 3.25, height: 89 },
  { color: "#193849", width: 2.8, height: 81 },
  { color: "#49344c", width: 3.85, height: 93 },
];

let arranging = false;
let libraryView = "all";
let lastTbrPickId;
let selectedId;
let openBookId;
let openedFromCurrentReading = false;
let pointer;
let dropRow;
let dropBefore;
let catalogBooks = [];
let selectedCatalogBook;
let suggestionIndex = 0;
let catalogRequest;
let communityRatingRequest;

function tileFor(id) {
  return id ? bookshelves.querySelector(`[data-book-id="${CSS.escape(id)}"]`) : null;
}

function applyJacket(element, id) {
  const hash = Array.from(id).reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const index = hash % jackets.length;
  const jacket = jackets[index];
  element.style.setProperty("--jacket-color", jacket.color);
  element.style.setProperty("--jacket-x", `${(index % 3) * 50}%`);
  element.style.setProperty("--jacket-y", index < 3 ? "0%" : "100%");
  return jacket;
}

function createBookTile(book) {
  const tile = bookTemplate.content.firstElementChild.cloneNode(true);
  const spine = tile.querySelector(".book-spine");
  const jacket = applyJacket(spine, book.id);
  tile.style.setProperty("--spine-width", `${jacket.width}rem`);
  spine.style.setProperty("--spine-height", `${jacket.height}%`);
  const label = book.author ? `${book.title} by ${book.author}` : book.title;
  const rating = readingLibrary.ratingOf(book);
  const accessibleName = rating ? `${label}, your rating ${rating} out of 5` : label;
  spine.setAttribute("aria-label", accessibleName);
  spine.title = accessibleName;
  if (rating) {
    const mark = spine.querySelector(".book-spine-mark");
    mark.textContent = `★ ${rating}`;
    mark.classList.add("is-rated");
  }
  spine.querySelector(".book-spine-title").textContent = book.title;
  tile.dataset.bookId = book.id;
  tile.dataset.title = book.title;
  return tile;
}

function selectBook(id) {
  selectedId = id;
  const tile = tileFor(id);
  for (const item of bookshelves.querySelectorAll("[data-book-id]")) {
    const spine = item.querySelector(".book-spine");
    if (arranging) spine.setAttribute("aria-pressed", String(item === tile));
    else spine.removeAttribute("aria-pressed");
  }
  moveActions.hidden = !arranging || !tile;
  if (!tile || !arranging) return;

  selectedBookName.textContent = tile.dataset.title;
  moveLeft.disabled = !tile.previousElementSibling;
  moveRight.disabled = !tile.nextElementSibling;
}

function renderBookshelf() {
  const allBooks = readingLibrary.getBooks();
  renderCurrentReading(allBooks);
  let books = allBooks;
  if (libraryView === "five-stars") books = allBooks.filter((book) => readingLibrary.ratingOf(book) === 5);
  else if (libraryView === "favorites") books = allBooks.filter((book) => book.shelf === "favorites");
  const firstOnShelf = books.find((book) => readingLibrary.statusOf(book) !== "reading");
  bookCount.textContent = `${allBooks.length} ${allBooks.length === 1 ? "book" : "books"}`;
  if (!firstOnShelf) arranging = false;
  shelfToolbar.hidden = libraryView !== "all";
  pickNextBookButton.hidden = libraryView !== "all";
  pickNextBookButton.disabled = !books.some((book) => readingLibrary.statusOf(book) === "tbr");
  arrangeButton.disabled = !firstOnShelf;
  arrangeButton.textContent = arranging ? "Done arranging" : "Arrange";
  arrangeButton.setAttribute("aria-pressed", String(arranging));
  bookshelves.classList.toggle("is-arranging", arranging);
  for (const row of shelfRows) {
    const shelf = books.filter((book) => readingLibrary.statusOf(book) === row.dataset.shelf);
    const empty = document.createElement("li");
    empty.className = "shelf-empty";
    if (libraryView === "five-stars") empty.textContent = "No books rated 5 stars on this shelf.";
    else if (libraryView === "favorites") empty.textContent = "No favorites on this shelf.";
    else empty.textContent = row.dataset.shelf === "tbr" ? "Books you want to read will appear here." : "Finished books will appear here.";
    row.replaceChildren(...(shelf.length ? shelf.map(createBookTile) : [empty]));
  }
  selectBook(tileFor(selectedId)?.dataset.bookId ?? firstOnShelf?.id);
  document.dispatchEvent(new Event("bookshelfchange"));
}

function pageLabel(book) {
  return book.totalPages ? `Page ${book.page} of ${book.totalPages}` : `Page ${book.page}`;
}

function readingTimerUrl(id) {
  return `index.html?${new URLSearchParams({ book: id })}#reading-timer`;
}

function readingCardFor(id) {
  return id ? currentReadingList.querySelector(`[data-current-book-id="${CSS.escape(id)}"]`) : null;
}

async function findReadingGenre(book) {
  genreLookups.set(book.id, "loading");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const genres = await bookCatalog.findBookGenres(book, controller.signal);
    readingLibrary.setCatalogGenres(book.id, genres);
  } catch {
    // Keep the default theme if the catalog or browser storage is unavailable.
  } finally {
    clearTimeout(timeout);
    genreLookups.set(book.id, "done");
    renderCurrentReading(readingLibrary.getBooks());
  }
}

function renderCurrentReading(books) {
  const inProgress = books.filter((book) => readingLibrary.statusOf(book) === "reading")
    .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0));
  const activeBook = inProgress[0];
  const genre = activeBook ? readingLibrary.genreOf(activeBook) : "";
  if (activeBook && !genre && !Array.isArray(activeBook.catalogGenres) && !genreLookups.has(activeBook.id)) {
    findReadingGenre(activeBook);
  }
  if (genre) document.body.dataset.readingGenre = genre;
  else delete document.body.dataset.readingGenre;

  const lookupPending = genreLookups.get(activeBook?.id) === "loading";
  let theme = "Default theme";
  if (genre) theme = `${readingLibrary.genres[genre]} theme`;
  else if (lookupPending) theme = "Finding shelf theme…";
  if (currentReadingTheme.textContent !== theme) currentReadingTheme.textContent = theme;

  const focusedBook = document.activeElement?.dataset.currentBookId;
  const entries = inProgress.map((book) => {
    const entry = currentReadingTemplate.content.firstElementChild.cloneNode(true);
    const button = entry.querySelector("button");
    button.dataset.currentBookId = book.id;
    button.addEventListener("click", () => openBook(book.id, true));
    applyJacket(entry.querySelector(".current-reading-cover"), book.id);
    entry.querySelector(".current-reading-name").textContent = book.title;
    const genreLabel = readingLibrary.genres[readingLibrary.genreOf(book)];
    entry.querySelector(".current-reading-progress").textContent = [book.author, genreLabel, pageLabel(book)].filter(Boolean).join(" · ");
    if (book.totalPages > 0) {
      const meter = entry.querySelector(".current-reading-meter");
      const percent = Math.max(0, Math.min(100, (book.page || 0) / book.totalPages * 100));
      meter.style.setProperty("--reading-progress", `${percent}%`);
      meter.hidden = false;
    }
    return entry;
  });
  currentReadingList.replaceChildren(...entries);
  currentReading.hidden = entries.length === 0;
  readingCardFor(focusedBook)?.focus({ preventScroll: true });
}

function showProgress(book, preserveDraft = false) {
  const input = pageForm.elements.page;
  const draft = preserveDraft && input.value !== input.defaultValue ? input.value : null;
  readingLibrary.preparePageInput(input, book);
  input.defaultValue = input.value;
  if (draft !== null) input.value = draft;
  const status = readingLibrary.statusOf(book);
  pageForm.elements.readingStatus.value = status;
  readBookLink.hidden = status === "reading";
  finishBookButton.hidden = status !== "reading";
  favoriteBookButton.setAttribute("aria-pressed", String(book.shelf === "favorites"));
  pageForm.elements.genre.value = book.genre ?? "";
  pageSummary.textContent = pageLabel(book);
  pageMeter.hidden = !book.totalPages;
  if (book.totalPages) {
    pageMeter.max = book.totalPages;
    pageMeter.value = book.page;
  }
}

function showPersonalRating(book) {
  const rating = readingLibrary.ratingOf(book);
  for (const input of pageForm.elements.rating) input.checked = Number(input.value) === rating;
  clearBookRating.hidden = rating === 0;
}

async function showCommunityRating(book) {
  communityRatingRequest?.abort();
  communityRatingLine.hidden = true;
  if (!/^OL\d+W$/.test(book.catalogWork)) return;

  const controller = new AbortController();
  communityRatingRequest = controller;
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const rating = await bookCatalog.communityRating(book.catalogWork, controller.signal);
    if (!rating || controller.signal.aborted) return;
    const count = rating.count.toLocaleString();
    communityRatingLink.href = `https://openlibrary.org/works/${book.catalogWork}`;
    communityRatingLink.textContent = `${rating.average.toFixed(1)} out of 5 on Open Library · ${count} ${rating.count === 1 ? "rating" : "ratings"}`;
    communityRatingLine.hidden = false;
  } catch {
    // Community ratings are optional when opening a book.
  } finally {
    clearTimeout(timeout);
  }
}

function openBook(id, fromCurrentReading = false) {
  const book = readingLibrary.getBook(id);
  if (!book) return;

  openBookId = book.id;
  openedFromCurrentReading = fromCurrentReading;
  bookTitle.textContent = book.title;
  bookAuthor.textContent = book.author;
  pageFeedback.textContent = "";
  readBookLink.href = readingTimerUrl(book.id);
  showProgress(book);
  showPersonalRating(book);
  showCommunityRating(book);
  bookDialog.showModal();
  if (fromCurrentReading) pageForm.elements.page.focus({ preventScroll: true });
}

function moveBook(id, beforeId) {
  try {
    readingLibrary.moveBook(id, beforeId);
    selectedId = id;
    renderBookshelf();
    const tile = tileFor(id);
    const position = Array.from(tile.parentElement.children).indexOf(tile) + 1;
    libraryFeedback.textContent = `${tile.dataset.title} moved to position ${position}.`;
  } catch {
    libraryFeedback.textContent = "Couldn’t save the new shelf order in this browser.";
  }
}

function createCatalogEntry(book, owned, action, onSelect) {
  const entry = catalogTemplate.content.firstElementChild.cloneNode(true);
  const button = entry.querySelector("button");
  button.disabled = owned;
  button.setAttribute("aria-label", owned ? `${book.title}, on your shelf` : `${action} ${book.title}${book.author ? ` by ${book.author}` : ""}`);
  entry.querySelector(".catalog-result-title").textContent = book.title;
  entry.querySelector(".catalog-result-meta").textContent = [book.author, book.year].filter(Boolean).join(" · ");
  entry.querySelector(".catalog-result-action").textContent = owned ? "On shelf" : action;

  if (book.cover) {
    const cover = entry.querySelector("img");
    cover.addEventListener("error", () => { cover.hidden = true; }, { once: true });
    cover.hidden = false;
    cover.src = `https://covers.openlibrary.org/b/id/${book.cover}-S.jpg?default=false`;
  }
  button.addEventListener("click", () => onSelect(book));
  return entry;
}

function renderCatalogResults() {
  const books = readingLibrary.getBooks();
  const entries = catalogBooks.map((book) => createCatalogEntry(book, bookCatalog.owns(books, book), "Select", showBookForm));
  catalogResults.replaceChildren(...entries);
  catalogCredit.hidden = entries.length === 0;
}

function setCatalogBusy(busy) {
  catalogSearch.disabled = busy;
  suggestBooks.disabled = busy;
  catalogResults.setAttribute("aria-busy", String(busy));
}

function cancelCatalogRequest() {
  catalogRequest?.abort();
  catalogRequest = null;
  setCatalogBusy(false);
}

async function loadCatalog(load, pending, resultMessage) {
  if (catalogRequest) return false;

  const request = new AbortController();
  catalogRequest = request;
  const timeout = setTimeout(() => request.abort(), 9000);
  setCatalogBusy(true);
  catalogFeedback.textContent = pending;
  catalogBooks = [];
  renderCatalogResults();

  try {
    const results = await load(request.signal);
    if (catalogRequest !== request) return false;
    catalogBooks = results;
    renderCatalogResults();
    catalogFeedback.textContent = resultMessage(results);
    return true;
  } catch {
    if (catalogRequest === request) catalogFeedback.textContent = "The catalog didn’t respond. Try again or add the book manually.";
    return false;
  } finally {
    clearTimeout(timeout);
    if (catalogRequest === request) {
      catalogRequest = null;
      setCatalogBusy(false);
    }
  }
}

function showCatalog() {
  addForm.hidden = true;
  catalog.hidden = false;
  catalogForm.elements.query.focus();
}

function showBookForm(book) {
  cancelCatalogRequest();
  selectedCatalogBook = book;
  addForm.reset();
  addFeedback.textContent = "";
  addForm.elements.title.value = book?.title ?? "";
  addForm.elements.author.value = book?.author ?? "";
  catalog.hidden = true;
  addForm.hidden = false;
  const initialControl = book ? addForm.querySelector('button[type="submit"]') : addForm.elements.title;
  initialControl.focus();
}

function openAddDialog(book) {
  catalogForm.reset();
  catalogFeedback.textContent = "";
  catalogBooks = [];
  suggestionIndex = 0;
  suggestBooks.textContent = "Suggest from my shelf";
  renderCatalogResults();
  showCatalog();
  addDialog.showModal();
  if (book) showBookForm(book);
}

addBookButton.addEventListener("click", () => openAddDialog());

catalogForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = catalogForm.elements.query.value.trim();
  if (!query) {
    catalogFeedback.textContent = "Enter a title, author, or ISBN.";
    return;
  }
  loadCatalog(
    (signal) => bookCatalog.search(query, signal),
    "Searching Open Library…",
    (books) => books.length ? `${books.length} ${books.length === 1 ? "match" : "matches"}` : "No matches. Try a different search or add the book manually.",
  );
});

suggestBooks.addEventListener("click", async () => {
  const authors = bookCatalog.authorsFrom(readingLibrary.getBooks());
  if (!authors.length) {
    catalogFeedback.textContent = "Add a book with an author to get suggestions from your shelf.";
    return;
  }

  const author = authors[suggestionIndex % authors.length];
  const page = Math.floor(suggestionIndex / authors.length) + 1;
  const loaded = await loadCatalog(async (signal) => {
    const suggestions = await bookCatalog.byAuthor(author, page, signal);
    const owned = readingLibrary.getBooks();
    return suggestions.filter((book) => !bookCatalog.owns(owned, book)).slice(0, 6);
  }, `Finding more by ${author.author}…`, (books) => books.length
    ? `More by ${author.author}`
    : `No new matches by ${author.author}. Try more suggestions.`);

  if (loaded) {
    suggestionIndex += 1;
    suggestBooks.textContent = "More suggestions";
  }
});

document.querySelector("#add-book-manually").addEventListener("click", () => showBookForm());
document.querySelector("#back-to-catalog").addEventListener("click", showCatalog);
addDialog.addEventListener("close", cancelCatalogRequest);

addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = addForm.elements;
  const title = fields.title.value.trim();
  const author = fields.author.value.trim();
  const totalPages = fields.totalPages.valueAsNumber;
  if (!title) {
    addFeedback.textContent = "Enter a book title.";
    fields.title.focus();
    return;
  }
  if (fields.totalPages.value && !Number.isSafeInteger(totalPages)) {
    addFeedback.textContent = "Enter a whole number for total pages.";
    return;
  }

  try {
    const metadata = selectedCatalogBook?.title === title && selectedCatalogBook?.author === author ? selectedCatalogBook : {};
    const book = readingLibrary.addBook({
      ...metadata,
      title,
      author,
      totalPages: totalPages || null,
      shelf: fields.favorite.checked ? "favorites" : "next",
      genre: fields.genre.value,
    });
    selectedId = book.id;
    renderBookshelf();
    if (catalogBooks.includes(selectedCatalogBook)) {
      renderCatalogResults();
      catalogFeedback.textContent = `Added ${book.title}.`;
      showCatalog();
    } else {
      addDialog.close();
      libraryFeedback.textContent = `Added ${book.title} to TBR.`;
      if (shelfView.hidden && selectedCatalogBook) recommendationsView.querySelector("#find-recommendations").focus();
    }
  } catch {
    addFeedback.textContent = "Couldn’t save this book in this browser.";
  }
});

pageForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const wasRead = pageForm.elements.readingStatus.value === "read";
  try {
    const book = readingLibrary.setPage(openBookId, pageForm.elements.page.valueAsNumber);
    renderBookshelf();
    libraryFeedback.textContent = book.status === "read" && !wasRead
      ? `Saved page ${book.page}. Moved ${book.title} to Read.`
      : `Saved page ${book.page} for ${book.title}.`;
    bookDialog.close();
  } catch (error) {
    pageFeedback.textContent = error.name === "Error" ? error.message : "Couldn’t save your progress in this browser.";
  }
});

finishBookButton.addEventListener("click", () => {
  try {
    const book = readingLibrary.getBook(openBookId);
    if (!book) throw new Error("This book is no longer on your bookshelf.");
    if (book.totalPages) readingLibrary.setPage(book.id, book.totalPages);
    else readingLibrary.setStatus(book.id, "read");
    renderBookshelf();
    libraryFeedback.textContent = `Moved ${book.title} to Read.`;
    bookDialog.close();
  } catch (error) {
    pageFeedback.textContent = error.name === "Error" ? error.message : "Couldn’t mark this book as finished in this browser.";
  }
});

favoriteBookButton.addEventListener("click", () => {
  try {
    const favorite = favoriteBookButton.getAttribute("aria-pressed") !== "true";
    const book = readingLibrary.setFavorite(openBookId, favorite);
    showProgress(book, true);
    renderBookshelf();
    pageFeedback.textContent = favorite ? "Added to Favorites." : "Removed from Favorites.";
  } catch {
    pageFeedback.textContent = "Couldn’t save your favorite in this browser.";
  }
});

pageForm.elements.readingStatus.addEventListener("change", (event) => {
  try {
    const book = readingLibrary.setStatus(openBookId, event.target.value);
    showProgress(book, true);
    renderBookshelf();
    pageFeedback.textContent = `Moved to ${readingLibrary.statuses[book.status]}.`;
  } catch {
    const book = readingLibrary.getBook(openBookId);
    if (book) event.target.value = readingLibrary.statusOf(book);
    pageFeedback.textContent = "Couldn’t save your reading status in this browser.";
  }
});

pageForm.elements.genre.addEventListener("change", (event) => {
  const select = event.target;
  try {
    readingLibrary.setGenre(openBookId, select.value);
    renderCurrentReading(readingLibrary.getBooks());
    pageFeedback.textContent = "Saved genre.";
  } catch {
    const book = readingLibrary.getBook(openBookId);
    if (book) select.value = book.genre ?? "";
    pageFeedback.textContent = "Couldn’t save the genre in this browser.";
  }
});

function savePersonalRating(rating) {
  try {
    const book = readingLibrary.setRating(openBookId, rating);
    showPersonalRating(book);
    renderBookshelf();
    pageFeedback.textContent = rating ? `Saved your rating of ${rating} out of 5.` : "Cleared your rating.";
  } catch {
    const book = readingLibrary.getBook(openBookId);
    if (book) showPersonalRating(book);
    pageFeedback.textContent = "Couldn’t save your rating in this browser.";
  }
}

pageForm.querySelector(".book-rating-stars").addEventListener("change", (event) => {
  savePersonalRating(Number(event.target.value));
});

clearBookRating.addEventListener("click", () => {
  savePersonalRating(0);
  if (clearBookRating.hidden) pageForm.elements.rating[0].focus();
});

for (const dialog of [addDialog, bookDialog]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
}

bookDialog.addEventListener("close", () => {
  communityRatingRequest?.abort();
  if (document.activeElement === pickNextBookButton) return;
  const card = openedFromCurrentReading ? readingCardFor(openBookId) : null;
  const spine = shelfView.hidden ? null : tileFor(openBookId)?.querySelector(".book-spine");
  const target = card ?? spine ?? libraryViews.querySelector('[aria-pressed="true"]');
  target.focus({ preventScroll: true });
});

libraryViews.addEventListener("click", (event) => {
  const button = event.target.closest("[data-library-view]");
  if (!button || button.dataset.libraryView === libraryView) return;
  libraryView = button.dataset.libraryView;
  arranging = false;
  for (const view of libraryViews.querySelectorAll("button")) {
    view.setAttribute("aria-pressed", String(view === button));
  }
  shelfView.hidden = libraryView === "for-you";
  recommendationsView.hidden = !shelfView.hidden;
  libraryFeedback.textContent = "";
  renderBookshelf();
  document.dispatchEvent(new CustomEvent("libraryviewchange", { detail: libraryView }));
});

pickNextBookButton.addEventListener("click", () => {
  const books = readingLibrary.getBooks().filter((book) => readingLibrary.statusOf(book) === "tbr");
  if (!books.length) return;
  const choices = books.length > 1 ? books.filter((book) => book.id !== lastTbrPickId) : books;
  const book = choices[Math.floor(Math.random() * choices.length)];
  lastTbrPickId = book.id;
  pickNextBookButton.focus({ preventScroll: true });
  openBook(book.id);
});

arrangeButton.addEventListener("click", () => {
  arranging = !arranging;
  libraryFeedback.textContent = "";
  renderBookshelf();
  if (arranging && bookshelves.getBoundingClientRect().top > window.innerHeight / 3) {
    libraryNavigation.scrollIntoView({ block: "start" });
  }
});

bookshelves.addEventListener("click", (event) => {
  const tile = event.target.closest("[data-book-id]");
  if (!tile) return;
  if (arranging) selectBook(tile.dataset.bookId);
  else openBook(tile.dataset.bookId);
});

moveLeft.addEventListener("click", () => {
  const tile = tileFor(selectedId);
  if (!tile?.previousElementSibling) return;
  moveBook(selectedId, tile.previousElementSibling.dataset.bookId);
  if (moveLeft.disabled) tileFor(selectedId)?.querySelector(".book-spine").focus();
});

moveRight.addEventListener("click", () => {
  const tile = tileFor(selectedId);
  if (!tile?.nextElementSibling) return;
  moveBook(selectedId, tile.nextElementSibling.nextElementSibling?.dataset.bookId);
  if (moveRight.disabled) tileFor(selectedId)?.querySelector(".book-spine").focus();
});

function clearDrag() {
  pointer?.tile.classList.remove("is-dragging");
  dropRow?.classList.remove("is-drop-target");
  dropBefore?.classList.remove("is-drop-before");
  pointer = null;
  dropRow = null;
  dropBefore = null;
}

function getDropPosition(event) {
  const hit = document.elementFromPoint(event.clientX, event.clientY);
  const row = hit?.closest("[data-shelf]");
  const target = hit?.closest("[data-book-id]");
  if (row !== pointer.tile.parentElement || target === pointer.tile) return {};

  const before = Array.from(row.querySelectorAll("[data-book-id]")).find((tile) => {
    const bounds = tile.getBoundingClientRect();
    return event.clientY < bounds.top || (event.clientY < bounds.bottom && event.clientX < bounds.left + bounds.width / 2);
  });
  return { row, before };
}

bookshelves.addEventListener("pointerdown", (event) => {
  const tile = event.target.closest("[data-book-id]");
  if (!arranging || !tile || event.pointerType === "touch" || event.button !== 0) return;
  pointer = { id: event.pointerId, tile, x: event.clientX, y: event.clientY, dragging: false };
  tile.setPointerCapture(event.pointerId);
});

bookshelves.addEventListener("pointermove", (event) => {
  if (pointer?.id !== event.pointerId) return;
  if (!pointer.dragging) {
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
    pointer.dragging = true;
    pointer.tile.classList.add("is-dragging");
    selectBook(pointer.tile.dataset.bookId);
  }
  const { row, before } = getDropPosition(event);
  if (dropRow !== row) dropRow?.classList.remove("is-drop-target");
  if (dropBefore !== before) dropBefore?.classList.remove("is-drop-before");
  dropRow = row;
  dropBefore = before;
  dropRow?.classList.add("is-drop-target");
  dropBefore?.classList.add("is-drop-before");
});

bookshelves.addEventListener("pointerup", (event) => {
  if (pointer?.id !== event.pointerId) return;
  const source = pointer;
  const { row, before } = source.dragging ? getDropPosition(event) : {};
  clearDrag();
  if (!row || before === source.tile) return;
  moveBook(source.tile.dataset.bookId, before?.dataset.bookId);
});

bookshelves.addEventListener("pointercancel", clearDrag);

function refreshSavedProgress() {
  renderBookshelf();
  if (!bookDialog.open) return;
  const book = readingLibrary.getBook(openBookId);
  if (book) {
    showProgress(book, true);
    showPersonalRating(book);
  }
  else bookDialog.close();
}

window.addEventListener("storage", (event) => {
  if (event.key === readingLibrary.key || event.key === null) refreshSavedProgress();
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) refreshSavedProgress();
});

for (const form of [addForm, pageForm]) {
  for (const [value, label] of Object.entries(readingLibrary.genres)) {
    form.elements.genre.add(new Option(label, value));
  }
}

renderBookshelf();
openBook(new URLSearchParams(location.search).get("book"));
