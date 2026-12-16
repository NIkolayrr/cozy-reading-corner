import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { CatalogBook } from '../data/catalog.ts';
import type { Book } from '../data/library.ts';
import { ImportShelf, ShelfAccess } from './ShelfAccess.tsx';
import { useAccount, useLibrary } from '../shared/useLibrary.ts';
import { AddBookDialog } from './AddBookDialog.tsx';
import { BookDialog } from './BookDialog.tsx';
import { CurrentReading } from './CurrentReading.tsx';
import { ReadingChallenge, useChallengeDeck } from './ReadingChallenge.tsx';
import { Recommendations } from './Recommendations.tsx';
import { ShelfCabinet, type ShelfView } from './ShelfCabinet.tsx';

export function Bookshelf() {
  const { account } = useAccount();
  return account.state === 'ready' ? <PrivateShelf key={account.user.uid} /> : <ShelfAccess />;
}

function PrivateShelf() {
  const { books } = useLibrary();
  const [view, setView] = useState<ShelfView>('all');
  const [feedback, setFeedback] = useState('');
  const [addSession, setAddSession] = useState<{ recommended?: CatalogBook } | null>(null);
  const [search, setSearch] = useSearchParams();
  const [fromCurrentReading, setFromCurrentReading] = useState(false);
  const detailsOpener = useRef<HTMLElement | null>(null);
  const challenge = useChallengeDeck();
  const book = books.find((item) => item.id === search.get('book'));

  function setBookId(id: string | null) {
    setSearch((previous) => {
      const next = new URLSearchParams(previous);
      if (id === null) next.delete('book');
      else next.set('book', id);
      return next;
    }, { replace: true });
  }

  function openBook(item: Book, fromReading = false) {
    detailsOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setFromCurrentReading(fromReading);
    setBookId(item.id);
  }

  function returnFocus() {
    const opener = detailsOpener.current;
    return opener?.isConnected && !opener.closest('[inert], [hidden]')
      ? opener
      : document.querySelector<HTMLElement>('#library-views [aria-pressed="true"]');
  }

  return (
    <>
      <main className="shell library">
        <div className="library-heading">
          <div className="library-heading-art" aria-hidden="true" />
          <div>
            <h1>My <em>bookshelf</em></h1>
            <p id="book-count" className="library-count">{books.length} {books.length === 1 ? 'book' : 'books'}</p>
            <div className="library-form-actions library-heading-actions">
              <button className="library-button library-button-primary" id="add-book" type="button" aria-haspopup="dialog" onClick={() => setAddSession({})}>Add a book</button>
              <button className="library-button" id="draw-reading-challenge" type="button" aria-haspopup="dialog" onClick={challenge.openDeck}>Draw a challenge</button>
            </div>
          </div>
        </div>
        <ImportShelf />
        <ReadingChallenge deck={challenge} />
        <CurrentReading books={books} onOpenBook={(item) => openBook(item, true)} />
        <ShelfCabinet books={books} view={view} onView={setView} feedback={feedback} onFeedback={setFeedback} onOpenBook={openBook} />
        <Recommendations active={view === 'for-you'} books={books} onAdd={(recommended) => setAddSession({ recommended })} />
      </main>
      <AddBookDialog session={addSession} books={books} onDismiss={() => setAddSession(null)} onSaved={(saved) => setFeedback(`Added ${saved.title} to TBR.`)} />
      <BookDialog book={book} fromCurrentReading={fromCurrentReading} onDismiss={() => setBookId(null)} onSaved={setFeedback} returnFocus={returnFocus} />
    </>
  );
}
