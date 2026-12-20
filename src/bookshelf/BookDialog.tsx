import { startTransition, useEffect, useOptimistic, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { trackEvent, type UsageEvent } from '../data/analytics.ts';
import { catalog, type CommunityRating } from '../data/catalog.ts';
import { pageLabel, ratingOf, statuses, statusOf, type Book, type Genre, type ReadingStatus } from '../data/library.ts';
import { useLibrary } from '../shared/useLibrary.ts';
import { bookSearch, routes } from '../routes.ts';
import { Dialog } from '../shared/Dialog.tsx';
import { numberField } from '../shared/forms.ts';
import { withTimeout } from '../shared/requests.ts';
import { BookCover } from './BookCover.tsx';
import { AmazonBookLink, GenreOptions } from './BookPresentation.tsx';

type Props = {
  book?: Book;
  fromCurrentReading: boolean;
  onWish: () => void;
  onDismiss: () => void;
  onSaved: (message: string) => void;
  returnFocus: () => HTMLElement | null;
};

function PublicRating({ workId }: { workId?: string }) {
  const [rating, setRating] = useState<CommunityRating | null>(null);

  useEffect(() => {
    if (!workId || !/^OL\d+W$/.test(workId)) return;
    const request = new AbortController();
    withTimeout((signal) => catalog.communityRating(workId, signal), request)
      .then((result) => { if (!request.signal.aborted) setRating(result); })
      .catch(() => { /* Catalog ratings are optional. */ });
    return () => request.abort();
  }, [workId]);

  if (!rating) return null;
  return (
    <p className="book-community-rating">
      <a id="book-community-rating" href={`https://openlibrary.org/works/${workId}`} target="_blank" rel="noopener"
        onClick={() => trackEvent({ name: 'open_library_link_clicked' })}>
        {rating.average.toFixed(1)} out of 5 on Open Library · {rating.count.toLocaleString()} {rating.count === 1 ? 'rating' : 'ratings'}
      </a>
    </p>
  );
}

function BookDetails({ book, onDismiss, onSaved, onWish }: Pick<Props, 'onDismiss' | 'onSaved' | 'onWish'> & { book: Book }) {
  const { library } = useLibrary();
  const [saving, setSaving] = useState(false);
  const [draftPage, setDraftPage] = useState<string>();
  const [feedback, setFeedback] = useState('');
  const firstStar = useRef<HTMLInputElement>(null);
  const status = statusOf(book);
  const [rating, showRating] = useOptimistic(ratingOf(book));
  const favorite = book.shelf === 'favorites';

  async function savePage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const saved = await library.setPage(book.id, numberField(event.currentTarget, 'page'));
      const finished = saved.status === 'read' && status !== 'read';
      trackEvent({ name: 'reading_progress_saved', source: 'shelf' });
      if (finished) trackEvent({ name: 'book_finished' });
      onSaved(finished
        ? `Saved page ${saved.page}. Moved ${book.title} to Read.`
        : `Saved page ${saved.page} for ${book.title}.`);
      onDismiss();
    } catch (error) {
      setFeedback(error instanceof Error && error.name === 'Error' ? error.message : 'Couldn’t save your progress. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function finish() {
    if (saving) return;
    setSaving(true);
    try {
      await library.finishBook(book);
      trackEvent({ name: 'book_finished' });
      onSaved(`Moved ${book.title} to Read.`);
      onDismiss();
    } catch {
      setFeedback('Couldn’t mark this book as finished. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function saveDetail(update: () => unknown, event: UsageEvent, message: string, error: string) {
    try {
      await update();
      trackEvent(event);
      if (event.name === 'reading_status_changed' && event.status === 'read') trackEvent({ name: 'book_finished' });
      setFeedback(message);
    } catch {
      setFeedback(error);
    }
  }

  function saveRating(value: number) {
    startTransition(async () => {
      showRating(value);
      await saveDetail(
        () => library.setRating(book.id, value),
        { name: value ? 'rating_set' : 'rating_cleared' },
        value ? `Saved your rating of ${value} out of 5.` : 'Cleared your rating.',
        'Couldn’t save your rating. Try again.',
      );
    });
    if (!value) firstStar.current?.focus();
  }

  return (
    <>
      <div className="library-dialog-heading">
        <div className="book-heading">
          <BookCover className="book-detail-cover" book={book} />
          <div><h2 id="book-title">{book.title}</h2><p className="book-author" id="book-author">{book.author}</p></div>
        </div>
        <button className="library-button" type="button" data-close onClick={onDismiss}>Close</button>
      </div>
      <PublicRating workId={book.catalogWork} />
      <AmazonBookLink book={book} standalone />
      <p id="book-page-summary" className="book-page-summary">{pageLabel(book)}</p>
      {book.totalPages ? <progress className="book-progress" id="book-progress" aria-label="Pages read" max={book.totalPages} value={book.page} /> : null}
      <form className="library-form" id="book-progress-form" onSubmit={savePage}>
        <div className="library-form-row">
          <label>Current page<input name="page" type="number" min="0" max={book.totalPages || undefined} step="1" value={draftPage ?? String(book.page)} onChange={(event) => setDraftPage(event.target.value)} required /></label>
          <label>Reading status
            <select name="readingStatus" value={status} onChange={(event) => {
              const next = event.target.value as ReadingStatus;
              saveDetail(() => library.setStatus(book.id, next), { name: 'reading_status_changed', status: next },
                `Moved to ${statuses[next]}.`, 'Couldn’t save your reading status. Try again.');
            }}>
              {Object.entries(statuses).filter(([id]) => id !== 'wishlist').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <label>Genre
          <select name="genre" value={book.genre ?? ''} onChange={(event) => {
            const value = event.target.value as Genre | '';
            saveDetail(() => library.setGenre(book.id, value), { name: 'genre_changed', genre: value || 'automatic' },
              'Saved genre.', 'Couldn’t save the genre. Try again.');
          }}><GenreOptions /></select>
        </label>
        <fieldset className="book-rating">
          <legend>Your rating</legend>
          <div className="book-rating-actions">
            <div className="book-rating-stars">
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value}>
                  <input type="radio" name="rating" value={value} aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                    checked={rating === value} onChange={() => saveRating(value)} ref={value === 1 ? firstStar : undefined} />
                  <span aria-hidden="true">★</span>
                </label>
              ))}
            </div>
            {rating > 0 && <button className="library-button" id="clear-book-rating" type="button" onClick={() => saveRating(0)}>Clear rating</button>}
          </div>
        </fieldset>
        <p className="library-feedback" id="book-progress-feedback" role="status">{feedback}</p>
        <div className="library-form-actions">
          <button className="library-button library-button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save page'}</button>
          {status === 'reading' ? (
            <button className="library-button" id="finish-book" type="button" disabled={saving} onClick={finish}>Mark as finished</button>
          ) : (
            <Link className="library-button" id="read-shelf-book" to={{ pathname: routes.room, search: bookSearch(book.id), hash: '#reading-timer' }}>Start reading</Link>
          )}
          {status === 'tbr' && book.page === 0 && (
            <button type="button" className="library-button" disabled={saving} onClick={async () => {
              setSaving(true);
              try {
                await library.moveWish(book.id, 'wishlist');
                trackEvent({ name: 'book_moved', destination: 'wishlist' });
                onSaved(`Moved ${book.title} to your wishlist.`);
                onWish();
                onDismiss();
              } catch {
                setSaving(false);
                setFeedback('Couldn’t move this book. Try again.');
              }
            }}>Move to wishlist</button>
          )}
          <button className="library-button" id="favorite-book" type="button" aria-pressed={favorite} onClick={() => saveDetail(
            () => library.setFavorite(book.id, !favorite),
            { name: favorite ? 'favorite_removed' : 'favorite_added' },
            favorite ? 'Removed from Favorites.' : 'Added to Favorites.',
            'Couldn’t save your favorite. Try again.',
          )}>Favorite</button>
        </div>
      </form>
    </>
  );
}

export function BookDialog({ book, fromCurrentReading, onDismiss, onSaved, onWish, returnFocus }: Props) {
  return (
    <Dialog className="library-dialog" id="book-dialog" aria-labelledby="book-title" open={Boolean(book)} onDismiss={onDismiss}
      focusOnOpen={fromCurrentReading ? 'input[name="page"]' : undefined} returnFocus={returnFocus}>
      {book && <BookDetails key={book.id} book={book} onDismiss={onDismiss} onSaved={onSaved} onWish={onWish} />}
    </Dialog>
  );
}
