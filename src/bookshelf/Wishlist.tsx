import { useRef, useState, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import { useSearchParams } from 'react-router';
import { trackEvent } from '../data/analytics.ts';
import type { Book } from '../data/library.ts';
import { readWishlist, wishlistLink, wishlistText, type GiftBook } from '../data/wishlist.ts';
import { AnimatedListItem } from '../shared/AnimatedListItem.tsx';
import { Dialog } from '../shared/Dialog.tsx';
import { useLibrary } from '../shared/useLibrary.ts';
import { BookCover } from './BookCover.tsx';
import { AmazonBookLink, AmazonDisclosure } from './BookPresentation.tsx';
import '../../wishlist.css';

function GiftIcon() {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C1 8 6-4 12 8Zm0 0c11 0 6-12 0 0Z" />
    </svg>
  );
}

function GiftItem({ book, children }: { book: GiftBook; children?: ReactNode }) {
  return (
    <div className="wish-card">
      <BookCover book={{ title: book.title, cover: book.cover }} className="wish-cover" />
      <div>
        <h3 dir="auto">{book.title}</h3>
        {book.author && <p dir="auto">{book.author}</p>}
        <AmazonBookLink book={book} />
        {children && <div className="wish-actions">{children}</div>}
      </div>
    </div>
  );
}

function ShareOptions({ wishes, close }: { wishes: Book[]; close: () => void }) {
  const link = wishlistLink(wishes, new URL(window.location.href));
  const content = link ?? wishlistText(wishes);
  const field = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      trackEvent({ name: 'share', content_type: 'wishlist', method: 'copy' });
      setMessage(link ? 'Link copied.' : 'Wishlist copied.');
    } catch {
      trackEvent({ name: 'wishlist_share_failed' });
      field.current?.focus();
      field.current?.select();
      setMessage('Select Copy on your device to copy the highlighted text.');
    }
  }

  async function send() {
    try {
      await navigator.share(link ? { title: 'My book wishlist', url: link } : { text: content });
      trackEvent({ name: 'share', content_type: 'wishlist', method: 'native' });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      trackEvent({ name: 'wishlist_share_failed' });
      setMessage('Sharing is unavailable. You can still copy your wishlist.');
    }
  }

  return (
    <>
      <div className="library-dialog-heading">
        <h2 id="share-title">Share wishlist</h2>
        <button className="library-button" onClick={close}>Close</button>
      </div>
      <p className="library-feedback">{link
        ? 'Anyone with the link can see these titles, authors and covers without signing in. The link keeps this version. Share a new link after changes.'
        : 'Your wishlist is too long for one link. Send the titles and authors as a message instead.'}</p>
      <textarea className="wish-copy" ref={field} readOnly aria-label={link ? 'Wishlist link' : 'Wishlist text'}
        value={content} rows={link ? 3 : 7} onFocus={event => event.currentTarget.select()} />
      <div className="library-form-actions">
        <button className="library-button library-button-primary" onClick={copy}>{link ? 'Copy link' : 'Copy list'}</button>
        {typeof navigator.share === 'function' && <button className="library-button" onClick={send}>Send to friends</button>}
        {link && <a className="library-button" href={link} target="_blank" rel="noopener noreferrer"
          onClick={() => trackEvent({ name: 'wishlist_previewed' })}>Preview</a>}
      </div>
      <p className="library-feedback" role="status">{message}</p>
    </>
  );
}

function WishActions({ book, onFeedback }: { book: Book; onFeedback: (message: string) => void }) {
  const { library } = useLibrary();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  async function update(remove: boolean) {
    setBusy(true);
    try {
      if (remove) {
        await library.removeWish(book.id);
        trackEvent({ name: 'book_removed', source: 'wishlist' });
      } else {
        await library.moveWish(book.id, 'tbr');
        trackEvent({ name: 'book_moved', destination: 'tbr' });
      }
      onFeedback(remove ? `Removed ${book.title} from your wishlist.` : `Moved ${book.title} to TBR.`);
    } catch {
      onFeedback('Couldn’t update your wishlist. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return confirm ? <>
    <button className="library-button" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
    <button className="wish-link" disabled={busy} onClick={() => update(true)}>Confirm removal</button>
  </> : <>
    <button className="library-button" disabled={busy} onClick={() => update(false)}>Move to TBR</button>
    <button className="wish-link" disabled={busy} onClick={() => setConfirm(true)}>Remove</button>
  </>;
}

type WishlistProps = { wishes: Book[]; onAdd: () => void; onFeedback: (message: string) => void };

export function Wishlist({ wishes, onAdd, onFeedback }: WishlistProps) {
  const [sharing, setSharing] = useState(false);
  const close = () => setSharing(false);
  return (
    <section id="wishlist" aria-labelledby="wishlist-title">
      <div className="wish-banner">
        <div>
          <h2 id="wishlist-title">My book wishlist</h2>
          <p>{wishes.length ? 'Received a gift? Move it to TBR.' : 'Add books you’d love to unwrap, then send the list to friends.'}</p>
        </div>
        <div className="library-form-actions">
          <button className="library-button" aria-haspopup="dialog" onClick={onAdd}>Add to wishlist</button>
          <button className="library-button library-button-primary" disabled={!wishes.length} aria-haspopup="dialog" onClick={() => {
            trackEvent({ name: 'wishlist_share_opened' });
            setSharing(true);
          }}>
            <GiftIcon /> Share wishlist
          </button>
        </div>
      </div>
      {wishes.length > 0 && <AmazonDisclosure />}
      <ul className="wish-grid" aria-label="Books on my wishlist">
        <AnimatePresence mode="popLayout">
          {wishes.map(book => (
            <AnimatedListItem layout="position" key={book.id}>
              <GiftItem book={book}><WishActions book={book} onFeedback={onFeedback} /></GiftItem>
            </AnimatedListItem>
          ))}
        </AnimatePresence>
      </ul>
      <Dialog className="library-dialog" aria-labelledby="share-title" open={sharing && wishes.length > 0} onDismiss={close}>
        <ShareOptions wishes={wishes} close={close} />
      </Dialog>
    </section>
  );
}

export function SharedWishlist() {
  const [params] = useSearchParams();
  const books = readWishlist(params.get('list'));
  return (
    <main className="shell library gift-page">
      <div className="wish-banner">
        <div>
          <span className="gift-label"><GiftIcon /> Gift ideas</span>
          <h1>My book <em>wishlist</em></h1>
          <p>{books ? 'I’d love to unwrap any of these books.' : 'This wishlist link is incomplete or invalid. Ask your friend to send it again.'}</p>
        </div>
      </div>
      {books && <>
        <AmazonDisclosure />
        <ul className="wish-grid" aria-label="Book gift ideas">
          {books.map((book, index) => <li key={index}><GiftItem book={book} /></li>)}
        </ul>
      </>}
    </main>
  );
}
