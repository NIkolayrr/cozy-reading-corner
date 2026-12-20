import { AnimatePresence } from 'motion/react';
import { trackEvent } from '../data/analytics.ts';
import { amazonBookLink } from '../data/amazon.ts';
import { catalog, type CatalogBook } from '../data/catalog.ts';
import { genres, type Book } from '../data/library.ts';
import { AnimatedListItem } from '../shared/AnimatedListItem.tsx';
import { BookCover } from './BookCover.tsx';

export function AmazonDisclosure() {
  return <p className="library-feedback">As an Amazon Associate I earn from qualifying purchases.</p>;
}

export function AmazonBookLink({ book, standalone = false }: { book: Pick<Book, 'title' | 'author'>; standalone?: boolean }) {
  const label = `${book.title}${book.author ? ` by ${book.author}` : ''}`;
  return (
    <div className="amazon-book-link">
      <a className={standalone ? 'library-button' : undefined} href={amazonBookLink(book)}
        onClick={() => trackEvent({ name: 'amazon_link_clicked' })}
        target="_blank" rel="noopener sponsored" referrerPolicy="origin"
        aria-label={`Buy on Amazon, ${label} (paid link)`}>
        Buy on Amazon <span aria-hidden="true">↗</span>
      </a>
      {standalone ? <AmazonDisclosure /> : <small aria-hidden="true">(paid link)</small>}
    </div>
  );
}

export type BookFeedback = string | { added: Book };

export function BookFeedback({ id, feedback }: { id: string; feedback: BookFeedback }) {
  const isAdded = typeof feedback !== 'string';
  const wishlist = isAdded && feedback.added.status === 'wishlist';
  const message = isAdded ? `Added ${feedback.added.title} to ${wishlist ? 'your wishlist' : 'TBR'}.` : feedback;
  return (
    <>
      <p className="library-feedback" id={id} role="status">{message}</p>
      {isAdded && !wishlist && <AmazonBookLink book={feedback.added} standalone />}
    </>
  );
}

export function GenreOptions() {
  return <>
    <option value="">Automatic</option>
    {Object.entries(genres).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </>;
}

type CatalogResultsProps = {
  results: CatalogBook[];
  owned: Book[];
  onSelect: (book: CatalogBook) => void;
  action: 'Add' | 'Select';
  busy: boolean;
  recommendations?: boolean;
};

export function CatalogResults({ results, owned, onSelect, action, busy, recommendations = false }: CatalogResultsProps) {
  return (
    <>
      {recommendations && results.length > 0 && <AmazonDisclosure />}
      <ul className={`catalog-results${recommendations ? ' recommendations-list' : ''}`} id={recommendations ? 'recommended-books' : 'catalog-results'}
        aria-label={recommendations ? 'Recommended books' : 'Book results'} aria-busy={busy}>
        <AnimatePresence initial={false} mode="popLayout">
          {results.map((book, index) => {
            const alreadyOwned = catalog.owns(owned, book);
            const wished = alreadyOwned && catalog.owns(owned.filter(item => item.status === 'wishlist'), book);
            const label = alreadyOwned ? `${book.title}, on your ${wished ? 'wishlist' : 'shelf'}` : `${action} ${book.title}${book.author ? ` by ${book.author}` : ''}`;
            return (
              <AnimatedListItem key={book.catalogWork ?? `${book.title}-${book.author}-${index}`} layout="position">
                <button className="catalog-result" type="button" disabled={alreadyOwned} aria-label={label} onClick={() => onSelect(book)}>
                  <BookCover className="catalog-cover" book={book} size="S" />
                  <span className="catalog-result-copy">
                    <strong className="catalog-result-title">{book.title}</strong>
                    <span className="catalog-result-meta">{[book.author, book.year].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="catalog-result-action" aria-hidden="true">{wished ? 'On wishlist' : alreadyOwned ? 'On shelf' : action}</span>
                </button>
                {recommendations && <AmazonBookLink book={book} />}
              </AnimatedListItem>
            );
          })}
        </AnimatePresence>
      </ul>
      {results.length > 0 && (
        <p className="catalog-credit" id={recommendations ? 'recommendations-credit' : 'catalog-credit'}>
          Book data and covers from <a href="https://openlibrary.org/" target="_blank" rel="noopener"
            onClick={() => trackEvent({ name: 'open_library_link_clicked' })}>Open Library</a>
        </p>
      )}
    </>
  );
}
