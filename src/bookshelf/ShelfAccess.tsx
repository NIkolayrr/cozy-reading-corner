import { ShelfLoader } from '../shared/ShelfLoader.tsx';
import { useAccount } from '../shared/useLibrary.ts';

const messages = {
  'storage-error': 'Couldn’t open your shelf in this browser. Check that site storage is allowed and try again.',
  error: 'Couldn’t load your books. Check your connection and try again.',
};

export function ShelfAccess() {
  const { account, retry } = useAccount();
  if (account.state === 'ready') return null;
  if (account.state === 'loading' || account.state === 'syncing') return <ShelfLoader />;
  return (
    <main className="shell library shelf-access">
      <div className="library-heading">
        <div className="library-heading-art" aria-hidden="true" />
        <div>
          <h1>My <em>bookshelf</em></h1>
          <p role="status" className="library-count">{messages[account.state]}</p>
          <div className="library-heading-actions">
            <button className="library-button" onClick={retry}>Try again</button>
          </div>
        </div>
      </div>
    </main>
  );
}
