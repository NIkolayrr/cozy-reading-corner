import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { trackEvent } from '../data/analytics.ts';
import { Wishlist } from './Wishlist.tsx';
import type { Book } from '../data/library.ts';
import { ShelfAccess } from './ShelfAccess.tsx';
import { ShelfNotice } from '../shared/ShelfNotice.tsx';
import { useAccount, useLibrary } from '../shared/useLibrary.ts';
import { AddBookDialog, type AddSession } from './AddBookDialog.tsx';
import { BookDialog } from './BookDialog.tsx';
import type { BookFeedback } from './BookPresentation.tsx';
import { CurrentReading } from './CurrentReading.tsx';
import { ReadingChallenge, useChallengeDeck } from './ReadingChallenge.tsx';
import { Recommendations } from './Recommendations.tsx';
import { ShelfCabinet, type ShelfView } from './ShelfCabinet.tsx';
import { ShareShelf } from './ShareShelf.tsx';

export function Bookshelf() {
  const { account } = useAccount();
  return account.state === 'ready' ? <ReaderShelf key={account.user?.uid ?? 'guest'} /> : <ShelfAccess />;
}

function ReaderShelf() {
  const { books: collection, items } = useLibrary();
  const books = collection.filter(item => item.status !== 'wishlist');
  const wishes = collection.filter(item => item.status === 'wishlist');
  const [view, setView] = useState<ShelfView>('all');
  const [feedback, setFeedback] = useState<BookFeedback>('');
  const [addSession, setAddSession] = useState<AddSession | null>(null);
  const [search, setSearch] = useSearchParams();
  const [fromCurrentReading, setFromCurrentReading] = useState(false);
  const detailsOpener = useRef<HTMLElement | null>(null);
  const challenge = useChallengeDeck();
  const book = books.find((item) => item.id === search.get('book'));

  function openAdd(session: AddSession) {
    trackEvent({ name: 'book_add_opened' });
    setAddSession(session);
  }

  function setBookId(id: string | null) {
    setSearch((previous) => {
      const next = new URLSearchParams(previous);
      if (id === null) next.delete('book');
      else next.set('book', id);
      return next;
    }, { replace: true });
  }

  function openBook(item: Book, fromReading = false) {
    trackEvent({ name: 'book_opened' });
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
              <button className="library-button library-button-primary" id="add-book" type="button" aria-haspopup="dialog" onClick={() => openAdd({ wishlist: view === 'wishlist' })}>Add a book</button>
              <button className="library-button" id="draw-reading-challenge" type="button" aria-haspopup="dialog" onClick={challenge.openDeck}>Draw a challenge</button>
              <ShareShelf items={items} disabled={items.length === wishes.length} />
            </div>
          </div>
        </div>
        <ShelfNotice />
        <ReadingChallenge deck={challenge} />
        <CurrentReading books={books} onOpenBook={(item) => openBook(item, true)} />
        <ShelfCabinet books={books} view={view} onView={setView} feedback={feedback} onFeedback={setFeedback} onOpenBook={openBook} />
        {view === 'wishlist' && <Wishlist wishes={wishes} onAdd={() => openAdd({ wishlist: true })} onFeedback={setFeedback} />}
        <Recommendations active={view === 'for-you'} books={collection} onAdd={(recommended) => openAdd({ recommended })} />
      </main>
      <AddBookDialog session={addSession} books={collection} onDismiss={() => setAddSession(null)} onSaved={(saved) => {
        if (saved.status === 'wishlist') setView('wishlist');
        else if (view === 'wishlist') setView('all');
        setFeedback({ added: saved });
      }} />
      <BookDialog book={book} fromCurrentReading={fromCurrentReading} onDismiss={() => setBookId(null)} onSaved={setFeedback} onWish={() => setView('wishlist')} returnFocus={returnFocus} />
    </>
  );
}
