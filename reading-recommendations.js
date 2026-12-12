(() => {
  const findButton = document.querySelector("#find-recommendations");
  const feedback = document.querySelector("#recommendations-feedback");
  const results = document.querySelector("#recommended-books");
  const credit = document.querySelector("#recommendations-credit");
  let round = 0;
  let picks = [];
  let message = "";
  let loading = false;

  function render() {
    const books = readingLibrary.getBooks();
    const available = picks.filter((book) => !bookCatalog.owns(books, book));
    results.replaceChildren(...available.map((book) => createCatalogEntry(book, false, "Add", openAddDialog)));
    credit.hidden = available.length === 0;
    findButton.disabled = loading || !books.length;
    findButton.textContent = round ? "More recommendations" : "Find books";
    results.setAttribute("aria-busy", String(loading));

    if (!books.length) feedback.textContent = "Add a book to get recommendations based on your shelf.";
    else if (loading) feedback.textContent = "Finding books based on your shelf…";
    else if (picks.length && !available.length) feedback.textContent = "These books are now on your shelf. Try another round.";
    else feedback.textContent = message;
  }

  async function loadRecommendations() {
    const books = readingLibrary.getBooks();
    if (loading || !books.length) return;

    loading = true;
    picks = [];
    render();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const { results: matches, reason } = await bookCatalog.recommend(books, round, controller.signal);
      picks = matches;
      message = picks.length ? reason : "No new matches this round. Try more recommendations.";
      round += 1;
    } catch {
      message = "Recommendations are temporarily unavailable. Try again in a moment.";
    } finally {
      clearTimeout(timeout);
      loading = false;
      render();
    }
  }

  findButton.addEventListener("click", loadRecommendations);
  document.addEventListener("bookshelfchange", render);
  document.addEventListener("libraryviewchange", (event) => {
    if (event.detail === "for-you" && round === 0) loadRecommendations();
  });
  render();
})();
