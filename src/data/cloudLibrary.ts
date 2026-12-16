import {
  arrayRemove, arrayUnion, collection, deleteField, doc, onSnapshot, runTransaction, setDoc, updateDoc, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  finishChange, moveBefore, newBook, orderedBooks, pageChange, statusChange,
  statusOf, type Book, type BookInput, type Genre, type ReadingStatus,
} from './library.ts';

export interface ShelfData {
  books: Book[];
  challenge: string | null;
}

export function cloudLibrary(db: Firestore, uid: string) {
  const books = collection(db, 'users', uid, 'books');
  const settings = doc(db, 'users', uid, 'settings', 'reading');
  const ref = (id: string) => doc(books, id);

  function observe(receive: (data: ShelfData) => void, fail: () => void) {
    let items: Book[] | undefined;
    let order: string[] | undefined;
    let challenge: string | null = null;
    function emit() {
      if (items && order) receive({ books: orderedBooks(items, order), challenge });
    }
    const options = { includeMetadataChanges: true };
    const stopBooks = onSnapshot(books, options, (snap) => {
      if (snap.metadata.fromCache && !items) return;
      items = snap.docs.map((entry) => entry.data() as Book);
      emit();
    }, fail);
    const stopSettings = onSnapshot(settings, options, (snap) => {
      if (snap.metadata.fromCache && !order) return;
      order = snap.data()?.order ?? [];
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
      const expected = destination === 'wishlist' ? 'tbr' : 'wishlist';
      if (!current || statusOf(current) !== expected || current.page !== 0) {
        throw new Error('This book has changed since you opened it.');
      }
      tx.update(ref(id), { status: destination });
    });
  }

  async function removeWish(id: string) {
    const batch = writeBatch(db);
    batch.delete(ref(id));
    batch.update(settings, { order: arrayRemove(id) });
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

  function moveBook(id: string, before?: string) {
    return runTransaction(db, async (tx) => {
      const current = (await tx.get(settings)).data()?.order ?? [];
      const order = moveBefore(current, id, before);
      tx.set(settings, { order }, { merge: true });
      return order;
    });
  }

  async function importShelf(legacy: ShelfData) {
    // Retries after interruptions never overwrite a cloud book or its progress.
    for (let offset = 0; offset < Math.max(legacy.books.length, 1); offset += 100) {
      const chunk = legacy.books.slice(offset, offset + 100);
      await runTransaction(db, async (tx) => {
        const prefs = (await tx.get(settings)).data();
        const existing = await Promise.all(chunk.map((book) => tx.get(ref(book.id))));
        const fresh = chunk.filter((_, i) => !existing[i].exists());
        for (const book of fresh) tx.set(ref(book.id), book);
        if (fresh.length) tx.set(settings, { order: arrayUnion(...fresh.map((book) => book.id)) }, { merge: true });
        if (offset === 0 && legacy.challenge && !prefs?.challenge) {
          tx.set(settings, { challenge: legacy.challenge }, { merge: true });
        }
      });
    }
  }

  return {
    observe, addBook, moveWish, removeWish, setPage, moveBook, importShelf,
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
