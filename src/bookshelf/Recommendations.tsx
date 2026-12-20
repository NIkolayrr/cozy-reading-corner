import { useCallback, useEffect, useRef, useState } from 'react';
import { trackEvent } from '../data/analytics.ts';
import { catalog, type CatalogBook } from '../data/catalog.ts';
import type { Book } from '../data/library.ts';
import { withTimeout } from '../shared/requests.ts';
import { CatalogResults } from './BookPresentation.tsx';

export function Recommendations({ active, books, onAdd }: { active: boolean; books: Book[]; onAdd: (book: CatalogBook) => void }) {
  const [round, setRound] = useState(0);
  const [picks, setPicks] = useState<CatalogBook[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const opened = useRef(false);

  const load = useCallback(async () => {
    if (request.current || !books.length) return;
    trackEvent({ name: 'recommendations_requested' });
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setPicks([]);
    try {
      const { results, reason } = await withTimeout((signal) => catalog.recommend(books, round, signal), controller);
      if (request.current !== controller) return;
      setPicks(results);
      setMessage(results.length ? reason : 'No new matches this round. Try more recommendations.');
      setRound((previous) => previous + 1);
    } catch {
      if (request.current === controller) {
        trackEvent({ name: 'catalog_failed' });
        setMessage('Recommendations are temporarily unavailable. Try again in a moment.');
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [round, books]);

  useEffect(() => {
    if (!active) opened.current = false;
    else if (!opened.current) {
      opened.current = true;
      if (round === 0) void load();
    }
  }, [active, round, load]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  const available = picks.filter((book) => !catalog.owns(books, book));
  let feedback = message;
  if (!books.length) feedback = 'Add a book to get recommendations based on your shelf.';
  else if (loading) feedback = 'Finding books based on your shelf…';
  else if (picks.length && !available.length) feedback = 'These books are now on your shelf. Try another round.';

  return (
    <section className="recommendations" id="recommendations" aria-labelledby="recommendations-title" hidden={!active}>
      <div className="recommendations-heading">
        <h2 id="recommendations-title">For You</h2>
        <button className="library-button library-button-primary" id="find-recommendations" type="button" disabled={loading || !books.length} onClick={load}>
          {round ? 'More recommendations' : 'Find books'}
        </button>
      </div>
      <p className="library-feedback" id="recommendations-feedback" role="status">{feedback}</p>
      <CatalogResults results={available} owned={books} onSelect={onAdd} action="Add" busy={loading} recommendations />
    </section>
  );
}
