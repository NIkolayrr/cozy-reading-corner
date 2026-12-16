import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { catalog } from '../data/catalog.ts';
import { genreOf, genres, pageLabel, statusOf, type Book } from '../data/library.ts';
import { useLibrary } from '../shared/useLibrary.ts';
import { AnimatedListItem } from '../shared/AnimatedListItem.tsx';
import { enterTransition } from '../shared/motion.ts';
import { withTimeout } from '../shared/requests.ts';
import { BookCover } from './BookCover.tsx';

function useShelfTheme(book: Book | undefined) {
  const { library } = useLibrary();
  const genre = book ? genreOf(book) : '';
  const attempted = useRef(new Set<string>());
  const [pendingBook, setPendingBook] = useState<string>();

  useLayoutEffect(() => {
    if (genre) document.body.dataset.readingGenre = genre;
    else delete document.body.dataset.readingGenre;
    return () => { delete document.body.dataset.readingGenre; };
  }, [genre]);

  useEffect(() => {
    if (!book || genre || Array.isArray(book.catalogGenres) || attempted.current.has(book.id)) return;
    const request = new AbortController();
    let active = true;
    setPendingBook(book.id);
    withTimeout((signal) => catalog.findBookGenres(book, signal), request)
      .then((matches) => { if (active) return library.setCatalogGenres(book.id, matches); })
      .catch(() => { if (active) attempted.current.add(book.id); })
      .finally(() => { if (active) setPendingBook(undefined); });
    return () => { active = false; request.abort(); };
  }, [book, genre, library]);

  if (genre) return `${genres[genre]} theme`;
  return book && pendingBook === book.id ? 'Finding shelf theme…' : 'Default theme';
}

export function CurrentReading({ books, onOpenBook }: { books: Book[]; onOpenBook: (book: Book) => void }) {
  const reading = books.filter((book) => statusOf(book) === 'reading')
    .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0));
  const theme = useShelfTheme(reading[0]);

  return (
    <section className="current-reading" id="current-reading" aria-labelledby="current-reading-title" hidden={reading.length === 0}>
      <div className="current-reading-heading">
        <h2 id="current-reading-title">Currently reading</h2>
        <p className="current-reading-theme" role="status">{theme}</p>
      </div>
      <ul className="current-reading-books">
        <AnimatePresence initial={false} mode="popLayout">
          {reading.map((book) => {
            const genre = genreOf(book);
            const progress = book.totalPages ? Math.max(0, Math.min(1, (book.page || 0) / book.totalPages)) : 0;
            return (
              <AnimatedListItem key={book.id} layout="position">
                <button className="current-reading-book" type="button" data-current-book-id={book.id} aria-haspopup="dialog" aria-controls="book-dialog" onClick={() => onOpenBook(book)}>
                  <BookCover className="current-reading-cover" book={book} />
                  <span className="current-reading-copy">
                    <strong className="current-reading-name">{book.title}</strong>
                    <span className="current-reading-progress">{[book.author, genre && genres[genre], pageLabel(book)].filter(Boolean).join(' · ')}</span>
                    {book.totalPages ? (
                      <span className="current-reading-meter" aria-hidden="true">
                        <motion.span className="progress-fill" initial={false} animate={{ scaleX: progress }} transition={enterTransition} />
                      </span>
                    ) : null}
                  </span>
                  <span className="current-reading-action">Update progress</span>
                </button>
              </AnimatedListItem>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
}
