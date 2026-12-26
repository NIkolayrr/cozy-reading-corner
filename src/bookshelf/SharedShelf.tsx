import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { statuses } from '../data/library.ts';
import { readShelfLink, type SharedBook, type SharedItem } from '../data/sharedShelf.ts';
import { routes, snapshotPayload } from '../routes.ts';
import { ShelfLoader } from '../shared/ShelfLoader.tsx';
import { BookCover } from './BookCover.tsx';
import { ShelfRow } from './ShelfRow.tsx';

export function ShelfArtwork({ items, exporting = false }: { items: SharedItem[]; exporting?: boolean }) {
  const books = items.filter(item => 'title' in item);
  const reading = books.filter(book => book.status === 'reading');
  const shelves = (['tbr', 'read'] as const).map(shelf => ({
    shelf, row: items.filter(item => ('kind' in item ? item.shelf : item.status) === shelf),
  })).filter(({ row }) => row.length);
  return (
    <div className="shared-shelf">
      <div className="shared-shelf-heading">
        <h1>{exporting ? 'My' : 'Shared'} <em>bookshelf</em></h1>
        <p className="library-count">{books.length} {books.length === 1 ? 'book' : 'books'} · {exporting ? 'Cozy Reading Corner' : 'View only'}</p>
      </div>
      {reading.length > 0 && (
        <section className="current-reading" aria-label="Currently reading">
          <div className="current-reading-heading"><h2>Currently reading</h2></div>
          <ul className="current-reading-books">
            {reading.map(book => (
              <li key={book.id} className="current-reading-book">
                <BookCover book={book} className="current-reading-cover" />
                <div className="current-reading-copy">
                  <strong className="current-reading-name" dir="auto">{book.title}</strong>
                  {book.author && <span className="current-reading-progress" dir="auto">{book.author}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shelves.length > 0 && (
        <div className="bookshelves">
          {shelves.map(({ shelf, row }) => <ShelfRow key={shelf} shelf={shelf} row={row} />)}
        </div>
      )}
    </div>
  );
}

function BookList({ books }: { books: SharedBook[] }) {
  return (
    <details className="shared-book-list">
      <summary>Book list</summary>
      {(['reading', 'tbr', 'read'] as const).map(status => {
        const group = books.filter(book => book.status === status);
        return group.length > 0 && (
          <section key={status}>
            <h2>{statuses[status]}</h2>
            <ul>{group.map(book => <li key={book.id}>
              <bdi>{book.title}</bdi>{book.author && <> · <bdi>{book.author}</bdi></>}
            </li>)}</ul>
          </section>
        );
      })}
    </details>
  );
}

function Snapshot({ payload }: { payload: string | null }) {
  const [items, setItems] = useState<SharedItem[] | null>();
  useEffect(() => {
    let active = true;
    void readShelfLink(payload).then(result => { if (active) setItems(result); });
    return () => { active = false; };
  }, [payload]);
  if (items === undefined) return <ShelfLoader view="shared" />;
  if (!items) return <>
    <h1>Shared <em>bookshelf</em></h1>
    <p className="library-feedback">This bookshelf link is incomplete or invalid. Ask your friend to send it again.</p>
  </>;
  const books = items.filter(item => 'title' in item);
  return <>
    <ShelfArtwork items={items} />
    {books.length > 0 && <BookList books={books} />}
  </>;
}

export function SharedShelf() {
  const payload = snapshotPayload(useLocation().hash, routes.sharedShelf);
  return <main className="shell library"><Snapshot key={payload} payload={payload} /></main>;
}
