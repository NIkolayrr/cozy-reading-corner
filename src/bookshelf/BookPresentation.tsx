import { AnimatePresence } from 'motion/react';
import { catalog, type CatalogBook } from '../data/catalog.ts';
import { genres, type Book } from '../data/library.ts';
import { AnimatedListItem } from '../shared/AnimatedListItem.tsx';
import { BookCover } from './BookCover.tsx';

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
              </AnimatedListItem>
            );
          })}
        </AnimatePresence>
      </ul>
      {results.length > 0 && (
        <p className="catalog-credit" id={recommendations ? 'recommendations-credit' : 'catalog-credit'}>
          Book data and covers from <a href="https://openlibrary.org/" target="_blank" rel="noopener">Open Library</a>
        </p>
      )}
    </>
  );
}
