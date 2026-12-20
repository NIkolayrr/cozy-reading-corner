import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { trackEvent } from '../data/analytics.ts';
import { catalog, type CatalogBook } from '../data/catalog.ts';
import type { Book, Genre } from '../data/library.ts';
import { useLibrary } from '../shared/useLibrary.ts';
import { Dialog } from '../shared/Dialog.tsx';
import { withTimeout } from '../shared/requests.ts';
import { BookFeedback, CatalogResults, GenreOptions } from './BookPresentation.tsx';

export type AddSession = { recommended?: CatalogBook; wishlist?: boolean };
type Props = {
  session: AddSession | null;
  books: Book[];
  onDismiss: () => void;
  onSaved: (book: Book) => void;
};

function AddBookContents({ recommended: initialBook, wishlist, books, onDismiss, onSaved }: Omit<Props, 'session'> & AddSession) {
  const { library } = useLibrary();
  const [destination, setDestination] = useState<'wishlist' | 'tbr'>(wishlist ? 'wishlist' : 'tbr');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<CatalogBook | null | undefined>(initialBook);
  const [results, setResults] = useState<CatalogBook[]>([]);
  const [catalogFeedback, setCatalogFeedback] = useState<BookFeedback>('');
  const [addFeedback, setAddFeedback] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const queryInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    if (selected === undefined) queryInput.current?.focus();
    else if (selected === null) titleInput.current?.focus();
    else saveButton.current?.focus();
  }, [selected]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  async function loadCatalog(load: (signal: AbortSignal) => Promise<CatalogBook[]>, pending: string, message: (matches: CatalogBook[]) => string) {
    if (request.current) return false;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setResults([]);
    setCatalogFeedback(pending);
    try {
      const matches = await withTimeout(load, controller, 9000);
      if (request.current !== controller) return false;
      setResults(matches);
      setCatalogFeedback(message(matches));
      return true;
    } catch {
      if (request.current === controller) {
        trackEvent({ name: 'catalog_failed' });
        setCatalogFeedback('The catalog didn’t respond. Try again or add the book manually.');
      }
      return false;
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = queryInput.current?.value.trim();
    if (!query) { setCatalogFeedback('Enter a title, author, or ISBN.'); return; }
    trackEvent({ name: 'catalog_searched' });
    void loadCatalog((signal) => catalog.search(query, signal), 'Searching Open Library…', (matches) => matches.length
      ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : 'No matches. Try a different search or add the book manually.');
  }

  async function suggest() {
    const authors = catalog.authorsFrom(books);
    if (!authors.length) { setCatalogFeedback('Add a book with an author to get suggestions from your shelf.'); return; }
    trackEvent({ name: 'author_suggestions_requested' });
    const author = authors[suggestionIndex % authors.length];
    const page = Math.floor(suggestionIndex / authors.length) + 1;
    const loaded = await loadCatalog(async (signal) => {
      const matches = await catalog.byAuthor(author, page, signal);
      return matches.filter((result) => !catalog.owns(books, result)).slice(0, 6);
    }, `Finding more by ${author.author}…`, (matches) => matches.length ? `More by ${author.author}` : `No new matches by ${author.author}. Try more suggestions.`);
    if (loaded) setSuggestionIndex((index) => index + 1);
  }

  function edit(book: CatalogBook | null | undefined) {
    request.current?.abort();
    request.current = null;
    setLoading(false);
    setAddFeedback('');
    setSelected(book);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const author = String(form.get('author') ?? '').trim();
    const rawPages = form.get('totalPages');
    const totalPages = rawPages ? Number(rawPages) : null;
    if (!title) { setAddFeedback('Enter a book title.'); titleInput.current?.focus(); return; }
    if (totalPages !== null && (!Number.isSafeInteger(totalPages) || totalPages < 1)) {
      setAddFeedback('Enter a whole number for total pages.');
      return;
    }

    if (saving) return;
    setSaving(true);
    try {
      const metadata = selected?.title === title && selected.author === author ? selected : undefined;
      if (destination === 'wishlist' && catalog.owns(books, { ...metadata, title, author })) {
        setAddFeedback('This book is already on your shelf or wishlist.');
        return;
      }
      const book = await library.addBook({ ...metadata, title, author, totalPages,
        shelf: form.has('favorite') ? 'favorites' : 'next', genre: form.get('genre') as Genre | '' }, destination);
      trackEvent({ name: 'book_added', destination, source: !metadata ? 'manual' : metadata === initialBook ? 'recommendation' : 'catalog' });
      if (book.shelf === 'favorites') trackEvent({ name: 'favorite_added' });
      onSaved(book);
      if (destination === 'tbr' && selected && results.includes(selected)) {
        setCatalogFeedback({ added: book });
        edit(undefined);
      } else {
        onDismiss();
      }
    } catch {
      setAddFeedback('Couldn’t save this book. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="library-dialog-heading">
        <h2 id="add-book-heading">{wishlist ? 'Add to wishlist' : 'Add a book'}</h2>
        <button className="library-button" type="button" data-close onClick={onDismiss}>Close</button>
      </div>
      <div id="book-catalog" hidden={selected !== undefined}>
        <form className="library-form catalog-search" id="book-search-form" onSubmit={search}>
          <label>Title, author, or ISBN<input ref={queryInput} name="query" type="search" maxLength={180} required /></label>
          <button className="library-button library-button-primary" type="submit" disabled={loading}>Search</button>
        </form>
        <div className="library-form-actions catalog-actions">
          <button className="library-button" id="suggest-books" type="button" disabled={loading} onClick={suggest}>{suggestionIndex ? 'More suggestions' : 'Suggest from my shelf'}</button>
          <button className="library-button" id="add-book-manually" type="button" onClick={() => edit(null)}>Add manually</button>
        </div>
        <BookFeedback id="catalog-feedback" feedback={catalogFeedback} />
        <CatalogResults results={results} owned={books} onSelect={edit} action="Select" busy={loading} />
      </div>
      {selected !== undefined && (
        <form className="library-form" id="add-book-form" onSubmit={save}>
          <label>Title<input ref={titleInput} name="title" type="text" maxLength={240} required defaultValue={selected?.title} /></label>
          <label>Author <span>(optional)</span><input name="author" type="text" maxLength={160} defaultValue={selected?.author} /></label>
          <label>Save to
            <select value={destination} onChange={(event) => { setDestination(event.target.value === 'wishlist' ? 'wishlist' : 'tbr'); setAddFeedback(''); }}>
              <option value="tbr">To be read</option>
              <option value="wishlist">Wishlist</option>
            </select>
          </label>
          <div className="library-form-row">
            <label>Total pages <span>(optional)</span><input name="totalPages" type="number" min="1" step="1" /></label>
            <label>Genre<select name="genre"><GenreOptions /></select></label>
          </div>
          {destination === 'tbr' && <label className="library-checkbox"><input name="favorite" type="checkbox" /> Add to Favorites</label>}
          <p className="library-feedback" id="add-book-feedback" role="alert">{addFeedback}</p>
          <div className="library-form-actions">
            <button className="library-button" id="back-to-catalog" disabled={saving} type="button" onClick={() => edit(undefined)}>Back to search</button>
            <button className="library-button library-button-primary" ref={saveButton} disabled={saving} type="submit">{saving ? 'Saving…' : destination === 'wishlist' ? 'Save to wishlist' : 'Save book'}</button>
          </div>
        </form>
      )}
    </>
  );
}

export function AddBookDialog({ session, books, onDismiss, onSaved }: Props) {
  return (
    <Dialog className="library-dialog" id="add-book-dialog" aria-labelledby="add-book-heading" open={session !== null} onDismiss={onDismiss}
      focusOnOpen={session?.recommended ? '#add-book-form button[type="submit"]' : 'input[name="query"]'}>
      {session && <AddBookContents {...session} books={books} onDismiss={onDismiss} onSaved={onSaved} />}
    </Dialog>
  );
}
