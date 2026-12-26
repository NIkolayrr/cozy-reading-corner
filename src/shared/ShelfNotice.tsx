import { useState } from 'react';
import { trackEvent } from '../data/analytics.ts';
import type { CloudLibrary } from '../data/cloudLibrary.ts';
import { auth } from '../data/firebase.ts';
import { readShelfForImport } from '../data/legacy.ts';
import { useAccount } from './useLibrary.ts';

const demo = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true';

export function ShelfNotice() {
  const { account, openAccount } = useAccount();
  if (account.state !== 'ready') return null;
  if (account.user) {
    return <ImportShelf key={account.user.uid} library={account.library} email={account.user.email} />;
  }
  return (
    <p className="guest-notice">
      Your progress is saved only in this browser.{' '}
      {auth && <><button type="button" aria-haspopup="dialog" onClick={openAccount}>Create an account</button> to keep it across devices.</>}
    </p>
  );
}

function ImportShelf({ library, email }: { library: CloudLibrary; email: string | null }) {
  const [shelf, setShelf] = useState(readShelfForImport);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!shelf) return message ? <p className="library-feedback" role="status">{message}</p> : null;
  if (shelf === 'invalid') return <p className="library-feedback" role="alert">Couldn’t read the shelf saved in this browser. Its data is still here.</p>;

  async function importBooks() {
    if (!shelf || shelf === 'invalid' || busy) return;
    setBusy(true);
    try {
      await library.importShelf(shelf);
      trackEvent({ name: 'shelf_imported' });
      if (!demo) shelf.clear();
      setShelf(null);
      setMessage('Your browser shelf has been imported.');
    } catch {
      trackEvent({ name: 'shelf_import_failed' });
      setMessage('Import didn’t finish. Your browser data is still here. You can try again safely.');
    } finally {
      setBusy(false);
    }
  }

  function deferImport() {
    trackEvent({ name: 'shelf_import_deferred' });
    setShelf(null);
  }

  const count = shelf.books.length;
  const ornaments = shelf.items.length - count;
  const items = new Intl.ListFormat('en').format([
    count ? `${count} ${count === 1 ? 'book' : 'books'} with reading progress` : '',
    ornaments ? `${ornaments} ${ornaments === 1 ? 'ornament' : 'ornaments'}` : '',
    shelf.challenge ? 'your saved challenge' : '',
  ].filter(Boolean));
  return (
    <aside className="import-shelf" aria-label="Browser shelf">
      <p>Move {items} from
        this browser to <strong>{email ?? 'your account'}</strong>? Existing cloud copies take priority.{' '}
        {demo ? 'This demo leaves your browser copy intact.' : 'The browser copy will be removed after import.'}</p>
      {message && <p role="alert">{message}</p>}
      <div className="library-form-actions">
        <button className="library-button library-button-primary" disabled={busy} onClick={importBooks}>{busy ? 'Importing…' : 'Import shelf'}</button>
        <button className="library-button" disabled={busy} onClick={deferImport}>Maybe later</button>
      </div>
    </aside>
  );
}
