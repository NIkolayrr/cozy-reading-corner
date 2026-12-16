import { useState } from 'react';
import { readLegacy } from '../data/legacy.ts';
import { useAccount, useLibrary } from '../shared/useLibrary.ts';

const demo = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true';

const messages = {
  loading: 'Checking your account…',
  syncing: 'Opening your shelf…',
  guest: 'Sign in to keep your books, progress and challenges in sync across devices.',
  unconfigured: 'Sign-in is unavailable. The reading timer is still available in the Reading Room.',
  error: 'Couldn’t load your books. Check your connection and try again.',
};

export function ShelfAccess() {
  const { account, openAccount, retry } = useAccount();
  if (account.state === 'ready') return null;
  return (
    <main className="shell library shelf-access">
      <div className="library-heading">
        <div className="library-heading-art" aria-hidden="true" />
        <div>
          <h1>My <em>bookshelf</em></h1>
          <p role="status" className="library-count">{messages[account.state]}</p>
          <div className="library-heading-actions">
            {account.state === 'guest' && <button className="library-button library-button-primary"
              aria-haspopup="dialog" onClick={openAccount}>Sign in to your shelf</button>}
            {account.state === 'error' && <button className="library-button" onClick={retry}>Try again</button>}
          </div>
        </div>
      </div>
    </main>
  );
}

export function ImportShelf() {
  const { library, user } = useLibrary();
  const [legacy, setLegacy] = useState(readLegacy);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!legacy) return message ? <p className="library-feedback" role="status">{message}</p> : null;
  if (legacy === 'invalid') return <p className="library-feedback" role="alert">Couldn’t read the old shelf. Its data is still in this browser.</p>;

  async function importBooks() {
    if (!legacy || legacy === 'invalid' || busy) return;
    setBusy(true);
    try {
      await library.importShelf(legacy);
      if (!demo) legacy.clear();
      setLegacy(null);
      setMessage('Your browser shelf has been imported.');
    } catch {
      setMessage('Import didn’t finish. Your browser data is still here. You can try again safely.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="import-shelf" aria-label="Browser shelf">
      <p>Move {legacy.books.length} {legacy.books.length === 1 ? 'book' : 'books'}{legacy.challenge ? ' and your saved challenge' : ''} from
        this browser to <strong>{user.email}</strong>? Existing cloud copies take priority.{' '}
        {demo ? 'This demo leaves your browser copy intact.' : 'The browser copy will be removed after import.'}</p>
      {message && <p role="alert">{message}</p>}
      <div className="library-form-actions">
        <button className="library-button library-button-primary" disabled={busy} onClick={importBooks}>{busy ? 'Importing…' : 'Import shelf'}</button>
        <button className="library-button" disabled={busy} onClick={() => setLegacy(null)}>Maybe later</button>
      </div>
    </aside>
  );
}
