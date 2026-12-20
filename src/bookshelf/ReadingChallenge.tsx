import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { trackEvent } from '../data/analytics.ts';
import { useLibrary } from '../shared/useLibrary.ts';
import { Dialog } from '../shared/Dialog.tsx';
import { easeOut } from '../shared/motion.ts';

const challenges = [
  { id: 'holiday', title: 'Holiday read', prompt: 'Pick a book set during a holiday or celebration.' },
  { id: 'romance', title: 'A little romance', prompt: 'Let your next read be a romance or a story with a love story at its heart.' },
  { id: 'second-chance', title: 'A second chance', prompt: 'Pick a book you started but put down and still want to finish.' },
  { id: 'short', title: 'Small but mighty', prompt: 'Choose a book under 250 pages.' },
  { id: 'cover', title: 'By its cover', prompt: 'Pick the book whose cover draws your eye first.' },
  { id: 'oldest', title: 'The long wait', prompt: 'Choose the unread book that has been on your shelf the longest.' },
  { id: 'new-author', title: 'A new voice', prompt: 'Pick a book by an author you’ve never read before.' },
  { id: 'genre', title: 'Out of habit', prompt: 'Choose a book in a genre you rarely reach for.' },
  { id: 'reread', title: 'An old friend', prompt: 'Reread a book you loved the first time around.' },
  { id: 'series', title: 'The first chapter', prompt: 'Start the first book in a series you’ve been meaning to try.' },
  { id: 'faraway', title: 'Someplace new', prompt: 'Pick a story set somewhere you’ve never been.' },
  { id: 'opening-line', title: 'First line wins', prompt: 'Read the opening line of two unread books. Start the one that makes you want another sentence.' },
];

type Challenge = typeof challenges[number];

export function useChallengeDeck() {
  const { library, challenge } = useLibrary();
  const kept = challenges.find((entry) => entry.id === challenge);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [current, setCurrent] = useState<Challenge>();
  const [open, setOpen] = useState(false);
  const remaining = useRef([...challenges]);

  function draw() {
    if (!remaining.current.length) remaining.current = challenges.filter((challenge) => challenge.id !== current?.id);
    const index = Math.floor(Math.random() * remaining.current.length);
    const [challenge] = remaining.current.splice(index, 1);
    trackEvent({ name: 'challenge_drawn' });
    setCurrent(challenge);
  }

  function openDeck() {
    setError('');
    draw();
    setOpen(true);
  }

  async function keep(next?: Challenge) {
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      await library.setChallenge(next?.id ?? null);
      trackEvent({ name: next ? 'challenge_kept' : 'challenge_cleared' });
      setOpen(false);
      if (!next) document.getElementById('draw-reading-challenge')?.focus();
    } catch {
      setError('Couldn’t save your challenge. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return { kept, current, open, openDeck, draw, keep, error, saving, dismiss: () => setOpen(false) };
}

export function ReadingChallenge({ deck }: { deck: ReturnType<typeof useChallengeDeck> }) {
  const reducedMotion = useReducedMotion();
  return (
    <>
      <aside className="kept-challenge" id="kept-challenge" aria-label="Current reading challenge" hidden={!deck.kept}>
        <div>
          <h2 id="kept-challenge-title">{deck.kept?.title}</h2>
          <p id="kept-challenge-prompt">{deck.kept?.prompt}</p>
        </div>
        <button className="library-button" id="clear-reading-challenge" type="button" aria-label="Clear reading challenge" disabled={deck.saving} onClick={() => deck.keep()}>Clear</button>
      </aside>
      {!deck.open && deck.error && <p role="alert">{deck.error}</p>}
      <Dialog className="library-dialog challenge-dialog" id="reading-challenge-dialog" aria-labelledby="reading-challenge-heading" open={deck.open} onDismiss={deck.dismiss}>
        <div className="library-dialog-heading">
          <h2 id="reading-challenge-heading">Your next read</h2>
          <button className="library-button" id="close-reading-challenge" type="button" onClick={deck.dismiss}>Close</button>
        </div>
        <div className="challenge-stage">
          {deck.current && deck.open && (
            <motion.div key={deck.current.id} className="challenge-card" id="challenge-card"
              initial={reducedMotion ? false : { rotateY: -180, scale: 0.94 }} animate={{ rotateY: 0, scale: 1 }}
              transition={{ duration: 0.54, ease: easeOut }}>
              <div className="challenge-front" aria-live="polite" aria-atomic="true">
                <span className="challenge-card-mark" aria-hidden="true">✧</span>
                <h3 id="reading-challenge-title">{deck.current.title}</h3>
                <p id="reading-challenge-prompt">{deck.current.prompt}</p>
              </div>
              <div className="challenge-back" aria-hidden="true"><span>✧</span></div>
            </motion.div>
          )}
        </div>
        {deck.error && <p role="alert">{deck.error}</p>}
        <div className="library-form-actions challenge-actions">
          <button className="library-button" id="draw-another-challenge" type="button" disabled={deck.saving} onClick={deck.draw}>Draw again</button>
          <button className="library-button library-button-primary" id="keep-reading-challenge" type="button" disabled={deck.saving} onClick={() => deck.keep(deck.current)}>Keep challenge</button>
        </div>
      </Dialog>
    </>
  );
}
