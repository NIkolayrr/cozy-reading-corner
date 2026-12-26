import {
  arrayRemove, arrayUnion, collection, deleteField, doc, onSnapshot, runTransaction, setDoc, updateDoc, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  finishChange, itemId, moveBefore, newBook, orderedItems, pageChange, shelfData, statusChange,
  wishChange, type Book, type BookDisplay, type BookInput, type Genre, type ReadingStatus, type ShelfData,
} from './library.ts';
import { changeOrnament, isOrnament, type Ornament, type OrnamentAction } from './ornaments.ts';

// Layout lives in the shelf order. An upright book still uses its original string ID.
type Placement = { id: string; display: NonNullable<Book['display']> };
type Order = (string | Placement | Ornament)[];

function isPlacement(entry: unknown): entry is Placement {
  if (!entry || typeof entry !== 'object') return false;
  const { id, display } = entry as Partial<Placement>;
  return typeof id === 'string' && !id.includes('/') && (display === 'horizontal' || display === 'cover');
}

function readOrder(value: unknown): Order {
  if (!Array.isArray(value)) return [];
  return value.filter(entry => typeof entry === 'string' || isPlacement(entry) || isOrnament(entry));
}

export function cloudLibrary(db: Firestore, uid: string) {
  const books = collection(db, 'users', uid, 'books');
  const settings = doc(db, 'users', uid, 'settings', 'reading');
  const ref = (id: string) => doc(books, id);

  function observe(receive: (data: ShelfData) => void, fail: () => void) {
    let items: Book[] | undefined;
    let order: Order | undefined;
    let challenge: string | null = null;
    function emit() {
      if (!items || !order) return;
      const placements = new Map(order.filter(isPlacement).map(entry => [entry.id, entry.display]));
      const placed = items.map(book => {
        const display = placements.get(book.id);
        return display ? { ...book, display } : book;
      });
      const sorted = orderedItems([...placed, ...order.filter(isOrnament)], order.map(itemId));
      receive(shelfData(sorted, challenge));
    }
    const options = { includeMetadataChanges: true };
    const stopBooks = onSnapshot(books, options, (snap) => {
      if (snap.metadata.fromCache && !items) return;
      items = snap.docs.map((entry) => entry.data() as Book);
      emit();
    }, fail);
    const stopSettings = onSnapshot(settings, options, (snap) => {
      if (snap.metadata.fromCache && !order) return;
      order = readOrder(snap.data()?.order);
      challenge = snap.data()?.challenge ?? null;
      emit();
    }, fail);
    return () => { stopBooks(); stopSettings(); };
  }

  async function addBook(input: BookInput, destination: 'tbr' | 'wishlist' = 'tbr') {
    const entry = doc(books);
    const book = newBook(input, entry.id, destination);
    const batch = writeBatch(db);
    batch.set(entry, book);
    batch.set(settings, { order: arrayUnion(book.id) }, { merge: true });
    await batch.commit();
    return book;
  }

  function moveWish(id: string, destination: 'wishlist' | 'tbr') {
    return runTransaction(db, async tx => {
      const current = (await tx.get(ref(id))).data() as Book | undefined;
      tx.update(ref(id), wishChange(current, destination));
    });
  }

  async function removeWish(id: string) {
    const batch = writeBatch(db);
    batch.delete(ref(id));
    batch.update(settings, { order: arrayRemove(id, { id, display: 'cover' }, { id, display: 'horizontal' }) });
    await batch.commit();
  }

  // Read the latest version for edits that depend on the current status or order.
  function setPage(id: string, page: number) {
    return runTransaction(db, async (tx) => {
      const current = (await tx.get(ref(id))).data() as Book | undefined;
      if (!current) throw new Error('This book is no longer on your bookshelf.');
      const change = pageChange(current, page);
      tx.update(ref(id), change);
      return change;
    });
  }

  function editOrder<T>(change: (order: Order) => T) {
    return runTransaction(db, async (tx) => {
      const order = readOrder((await tx.get(settings)).data()?.order);
      const result = change(order);
      tx.set(settings, { order }, { merge: true });
      return result;
    });
  }

  async function importShelf(legacy: ShelfData) {
    // Retries after interruptions never overwrite a cloud book or its progress.
    for (let offset = 0; offset < Math.max(legacy.items.length, 1); offset += 100) {
      const chunk = legacy.items.slice(offset, offset + 100);
      await runTransaction(db, async (tx) => {
        const prefs = (await tx.get(settings)).data();
        const ids = new Set(readOrder(prefs?.order).map(itemId));
        const existing = await Promise.all(chunk.map(item =>
          'title' in item ? tx.get(ref(item.id)).then(doc => doc.exists()) : ids.has(item.id)
        ));
        const fresh = chunk.filter((_, i) => !existing[i]);
        const entries = fresh.map(item => {
          if ('kind' in item) return item;
          const { display, ...book } = item;
          tx.set(ref(book.id), book);
          return display ? { id: book.id, display } : book.id;
        });
        if (entries.length) tx.set(settings, { order: arrayUnion(...entries) }, { merge: true });
        if (offset === 0 && legacy.challenge && !prefs?.challenge) {
          tx.set(settings, { challenge: legacy.challenge }, { merge: true });
        }
      });
    }
  }

  return {
    observe, addBook, moveWish, removeWish, setPage, importShelf,
    moveItem: (id: string, before?: string) => editOrder(order => moveBefore(order, id, before).map(itemId)),
    setBookDisplay: (id: string, display: BookDisplay) => editOrder(order => {
      const index = order.findIndex(entry => itemId(entry) === id);
      if (index < 0 || isOrnament(order[index])) throw new Error('This book is no longer on your bookshelf.');
      order[index] = display === 'vertical' ? id : { id, display };
    }),
    changeOrnament: (ornament: Ornament, action: OrnamentAction) =>
      editOrder(order => changeOrnament(order, ornament, action)),
    setChallenge: (challenge: string | null) => setDoc(settings, { challenge }, { merge: true }),
    setStatus: (id: string, status: ReadingStatus) => updateDoc(ref(id), statusChange(status)),
    finishBook: (book: Book) => updateDoc(ref(book.id), finishChange(book)),
    setGenre: (id: string, genre: Genre | '') => updateDoc(ref(id), { genre }),
    setRating: (id: string, rating: number) => updateDoc(ref(id), { rating: rating === 0 ? deleteField() : rating }),
    setFavorite: (id: string, favorite: boolean) => updateDoc(ref(id), { shelf: favorite ? 'favorites' : 'next' }),
    setCatalogGenres: (id: string, catalogGenres: Genre[]) => updateDoc(ref(id), { catalogGenres }),
    setCatalogCover: (id: string, cover: number | null) => updateDoc(ref(id), { cover }),
  };
}

export type CloudLibrary = ReturnType<typeof cloudLibrary>;
