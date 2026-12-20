import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { trackEvent } from '../data/analytics.ts';
import { BookCover } from '../bookshelf/BookCover.tsx';
import { pageLabel, statusOf, type Book } from '../data/library.ts';
import { numberField } from '../shared/forms.ts';
import { enterTransition } from '../shared/motion.ts';
import { useLibrary } from '../shared/useLibrary.ts';

function PageForm({ book, onDone }: { book: Book; onDone: () => void }) {
  const { library } = useLibrary();
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback('');
    try {
      const updated = await library.setPage(book.id, numberField(event.currentTarget, 'page'));
      setDraft(undefined);
      const finished = updated.status === 'read' && statusOf(book) !== 'read';
      trackEvent({ name: 'reading_progress_saved', source: 'timer' });
      if (finished) trackEvent({ name: 'book_finished' });
      setFeedback(`Saved page ${updated.page}.${finished ? ' Moved to Read.' : ''}`);
    } catch (error) {
      setFeedback(error instanceof Error && error.name === 'Error' ? error.message : 'Couldn’t save your progress. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form id="session-book-progress" onSubmit={save}>
      <div className="session-book-summary">
        <BookCover book={book} className="current-reading-cover" size="S" />
        <div>
          <strong>{book.title}</strong>
          <span>{pageLabel(book)}</span>
        </div>
      </div>
      <label htmlFor="session-book-page">Current page</label>
      <div className="session-book-progress-controls">
        <input id="session-book-page" type="number" inputMode="numeric" name="page" min="0"
          max={book.totalPages ?? undefined} step="1" required disabled={saving}
          value={draft ?? String(book.page)} onFocus={event => event.currentTarget.select()}
          onChange={event => { setDraft(event.target.value); setFeedback(''); }} />
        <button className="reading-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save page'}</button>
        <button className="reading-button reading-button-secondary" type="button" disabled={saving} onClick={onDone}>Done</button>
      </div>
      <p className="session-book-feedback" id="session-book-feedback" role="status">{feedback}</p>
    </form>
  );
}

export function SessionProgress({ selected, onDone }: { selected?: Book; onDone: () => void }) {
  const { books } = useLibrary();
  const reading = books.filter(book => statusOf(book) === 'reading');
  // Keep the chosen book visible when saving the last page moves it out of Currently reading.
  const [bookId, setBookId] = useState(selected?.id ?? (reading.length === 1 ? reading[0].id : ''));
  const book = books.find(item => item.id === bookId);

  return (
    <motion.div className="session-book-progress" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={enterTransition}>
      <h2>Update progress</h2>
      {book ? <PageForm key={book.id} book={book} onDone={onDone} /> : <>
        {reading.length ? <select className="reading-book-select" aria-label="Book you read" value="" onChange={event => {
          setBookId(event.target.value);
          trackEvent({ name: 'reading_book_selected' });
        }}>
          <option value="">Which book did you read?</option>
          {reading.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select> : <p>No books are currently in progress.</p>}
        <button className="reading-button reading-button-secondary" type="button" onClick={onDone}>Done</button>
      </>}
    </motion.div>
  );
}
