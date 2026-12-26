import { useEffect, useRef, useState } from 'react';
import type { ShelfItem } from '../data/library.ts';
import { shelfLink, shelfSnapshot, type SharedItem } from '../data/sharedShelf.ts';
import { Dialog } from '../shared/Dialog.tsx';
import { ShareActions } from './ShareActions.tsx';
import { ShelfArtwork } from './SharedShelf.tsx';

function ShareOptions({ items, close }: { items: SharedItem[]; close: () => void }) {
  const [link, setLink] = useState<string | null>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const art = useRef<HTMLDivElement>(null);
  const file = location.protocol === 'file:';
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const books = items.filter(item => 'title' in item);
  const ornaments = items.length - books.length;

  useEffect(() => {
    let active = true;
    void shelfLink(items, new URL(location.href)).catch(() => null).then(url => {
      if (active) setLink(url);
    });
    return () => { active = false; };
  }, [items]);

  async function download() {
    setSaving(true);
    setFeedback('');
    try {
      const { saveShelfImage } = await import('./shelfImage.ts');
      if (art.current) await saveShelfImage(art.current);
    } catch (error) {
      console.warn('Could not render the shelf image.', error);
      setFeedback('Couldn’t save the image. Try taking a screenshot of your shelf.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="library-dialog-heading">
      <h2 id="shelf-share-title">Share bookshelf</h2>
      <button className="library-button" onClick={close}>Close</button>
    </div>
    <p className="share-count">{books.length} {books.length === 1 ? 'book' : 'books'} · {ornaments} {ornaments === 1 ? 'ornament' : 'ornaments'}</p>
    <p className="library-feedback">Friends can see all your shelves, including what you’re reading. Your wishlist, ratings, page progress and account details stay private.</p>
    {link === undefined ? <p className="library-feedback" role="status">Preparing your bookshelf…</p> : <>
      <p className="library-feedback">{!link
        ? 'This shelf won’t fit in a link. Download the image to share it.'
        : file || local ? 'This preview only opens on this device. Download the image to share it with friends.'
        : 'Anyone with the link can view this copy without signing in. Share a new link after changes.'}</p>
      <ShareActions kind="bookshelf" link={file ? null : link}
        text={!link && books.length ? ['My bookshelf', ...books.map(book => '• ' + book.title + (book.author ? ' by ' + book.author : ''))].join('\n') : undefined}>
        <button className={file || !link ? 'library-button library-button-primary' : 'library-button'}
          onClick={download} disabled={saving}>{saving ? 'Preparing image…' : 'Download image'}</button>
        {file && link && <a className="library-button" href={link} target="_blank" rel="noopener noreferrer">Preview</a>}
      </ShareActions>
      <p className="library-feedback" role="status">{feedback}</p>
    </>}
    {saving && <div hidden><div className="shelf-export" ref={art}><ShelfArtwork exporting items={items} /></div></div>}
  </>;
}

export function ShareShelf({ items, disabled }: { items: ShelfItem[]; disabled: boolean }) {
  const [snapshot, setSnapshot] = useState<SharedItem[] | null>(null);
  const close = () => setSnapshot(null);
  return <>
    <button className="library-button share-shelf" type="button" aria-haspopup="dialog" disabled={disabled}
      onClick={() => setSnapshot(shelfSnapshot(items))}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2" />
      </svg>
      Share bookshelf
    </button>
    <Dialog open={!!snapshot} className="library-dialog shelf-share-dialog" aria-labelledby="shelf-share-title" onDismiss={close}>
      {snapshot && <ShareOptions items={snapshot} close={close} />}
    </Dialog>
  </>;
}
