import { Fragment, useEffect, useLayoutEffect, useReducer, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { trackReadingEvent } from '../data/analytics.ts';
import { pageLabel, statusOf, type Book } from '../data/library.ts';
import { bookSearch, routes } from '../routes.ts';
import { Dialog } from '../shared/Dialog.tsx';
import { numberField } from '../shared/forms.ts';
import { enterTransition, immediate } from '../shared/motion.ts';
import { useAccount } from '../shared/useLibrary.ts';
import { playCompletionChime, prepareChime } from './chime.ts';
import { SessionProgress } from './SessionProgress.tsx';
import { ReadingAvatar } from './ReadingAvatar.tsx';
import { MotionControl, RoomArtwork } from './RoomArtwork.tsx';
import { formatTime, idleTimer, moods, remainingAt, timerReducer, type Mood } from './timer.ts';

function MoodLabel({ mood }: { mood: Mood }) {
  const { symbol, name } = moods[mood];
  return <><span aria-hidden="true">{symbol}</span> {name}</>;
}

function Bookmark({ book }: { book: Book }) {
  return (
    <span className="reading-bookmark">
      <svg aria-hidden="true" width="13" height="16" viewBox="0 0 13 16" fill="none">
        <path d="M1.5 1.5h10v13l-5-3.5-5 3.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      {book.page ? pageLabel(book) : 'Start at page 1'}
    </span>
  );
}

function Clock({ remaining, duration }: { remaining: number; duration: number }) {
  const time = formatTime(remaining, duration);
  const reduceMotion = useReducedMotion();
  return (
    <p className="reading-session-time" id="reading-session-time" role="timer" aria-label="Time remaining">
      <span className="reading-session-time-value" id="reading-session-time-value">{time}</span>
      <span className="reading-session-digits" id="reading-session-digits" aria-hidden="true">
        {time.split('').map((digit, position) => (
          <span className="reading-session-digit" data-digit={digit} key={position}>
            {reduceMotion ? <span className="reading-digit-glyph">{digit}</span> : (
              <AnimatePresence initial={false}>
                <motion.span
                  key={digit}
                  className="reading-digit-glyph"
                  initial={{ y: '0.3em', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: '-0.3em', opacity: 0 }}
                  transition={enterTransition}
                >{digit}</motion.span>
              </AnimatePresence>
            )}
          </span>
        ))}
      </span>
    </p>
  );
}

export function ReadingRoom() {
  const [mood, setMood] = useState<Mood>('starlit');
  const [pausedMotion, setPausedMotion] = useState(false);
  const [timer, dispatch] = useReducer(timerReducer, idleTimer);
  const audio = useRef<AudioContext | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const sessionStatus = useRef<HTMLParagraphElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const [reviewUid, setReviewUid] = useState<string>();
  const [search] = useSearchParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const bookId = search.get('book');
  const { account } = useAccount();
  const books = account.state === 'ready' ? account.books.filter(item => item.status !== 'wishlist') : [];
  const book = books.find((item) => item.id === bookId);
  const bookOptions = books.filter((item) => item.id === bookId || statusOf(item) === 'reading');
  const reducedMotion = useReducedMotion();
  const { phase, deadline, remaining, duration } = timer;
  const open = phase !== 'idle';
  const complete = phase === 'complete';
  const ended = complete || phase === 'ended';
  const review = ended && account.state === 'ready' && account.user.uid === reviewUid;

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => dispatch({ type: 'tick', now: Date.now() });
    const delay = Math.max(1, remainingAt(timer, Date.now()) - (Math.ceil(remaining / 1000) - 1) * 1000);
    const timeout = setTimeout(tick, delay);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline, remaining, timer]);

  useLayoutEffect(() => {
    if (ended) (review ? sessionStatus : doneButton).current?.focus({ preventScroll: true });
  }, [ended, review]);

  useEffect(() => {
    if (!complete) return;
    const title = document.title;
    document.title = `Time’s up! | ${title}`;
    void playCompletionChime(audio.current);
    trackReadingEvent('reading_timer_completed', { mood: timer.mood, duration_minutes: duration / 60_000 });
    return () => { document.title = title; };
  }, [complete, duration, timer.mood]);

  useEffect(() => () => { audio.current?.close().catch(() => {}); }, []);

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutes = numberField(event.currentTarget, 'minutes');
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) return;
    setReviewUid(bookOptions.length ? account.user?.uid : undefined);
    audio.current = prepareChime();
    dispatch({ type: 'start', minutes, mood, now: Date.now() });
    trackReadingEvent('reading_timer_started', { mood, duration_minutes: minutes });
  }

  function endSession() {
    if (book) dispatch({ type: 'end', now: Date.now() });
    else close();
  }

  function close() {
    audio.current?.close().catch(() => {});
    audio.current = null;
    dispatch({ type: 'close' });
  }

  function chooseBook(id: string) {
    const next = new URLSearchParams(search);
    if (id) next.set('book', id);
    else next.delete('book');
    void navigate({ pathname: routes.room, search: next.toString(), hash }, { replace: true });
  }

  return (
    <main className="hero">
      <div className="shell hero-inner">
        <h1>Coming <em>soon.</em></h1>
        <fieldset className="mood-switch">
          <legend>Reading mood</legend>
          <div className="mood-options">
            {(Object.keys(moods) as Mood[]).map((id) => (
              <Fragment key={id}>
                <input type="radio" name="mood" id={`mood-${id}`} value={id} checked={mood === id} onChange={() => setMood(id)} />
                <label htmlFor={`mood-${id}`}><MoodLabel mood={id} /></label>
              </Fragment>
            ))}
          </div>
        </fieldset>
        <form className="reading-timer" id="reading-timer" onSubmit={start}>
          {book && <div className="reading-book-summary">
            <Link className="reading-book-link" id="reading-book-link" to={{ pathname: routes.bookshelf, search: bookSearch(book.id) }}>Reading {book.title}</Link>
            <Bookmark book={book} />
          </div>}
          {bookOptions.length > 0 && (
            <select className="reading-book-select" aria-label="Book for this session" value={book?.id ?? ''} onChange={(event) => chooseBook(event.target.value)}>
              <option value="">Choose a book (optional)</option>
              {bookOptions.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
            </select>
          )}
          <label htmlFor="reading-minutes">Reading timer<span className="reading-timer-unit"> in minutes</span></label>
          <div className="reading-timer-controls">
            <div className="reading-timer-duration">
              <input id="reading-minutes" name="minutes" type="number" min="1" max="180" step="1" defaultValue="25" required />
              <span aria-hidden="true">min</span>
            </div>
            <button type="submit" id="start-reading" className="reading-button" aria-haspopup="dialog" ref={startButton}>Start reading</button>
          </div>
        </form>
      </div>
      <RoomArtwork />
      {!open && <MotionControl paused={pausedMotion} onChange={setPausedMotion} />}
      <Dialog className={`reading-session${ended ? ' is-complete' : ''}`} id="reading-session" aria-label="Reading timer"
        open={open} fullScreen onDismiss={close} focusOnOpen="#reading-session-pause" returnFocus={() => startButton.current}>
        {open && <RoomArtwork><ReadingAvatar book={book} /></RoomArtwork>}
        <button className="reading-session-close" id="reading-session-close" type="button" hidden={ended} onClick={endSession}>End session</button>
        <div className="shell reading-session-inner">
          <div className={`reading-session-content${review ? ' reviewing-book' : ''}`}>
            {!review && <>
              <p className="reading-session-mood" id="reading-session-mood"><MoodLabel mood={timer.mood} /></p>
              <h2 id="reading-session-title">Reading timer</h2>
              {book && <div className="reading-session-book" id="reading-session-book">
                <strong>{book.title}</strong>
                <Bookmark book={book} />
              </div>}
            </>}
            {phase !== 'ended' && <Clock remaining={remaining} duration={duration} />}
            {!review && <div className="reading-session-progress" id="reading-session-progress" role="progressbar"
              aria-label="Reading session progress" aria-valuemin={0} aria-valuemax={duration || 1} aria-valuenow={duration - remaining}>
              <motion.span className="progress-fill"
                initial={false} animate={{ scaleX: (duration - remaining) / (duration || 1) }}
                transition={reducedMotion || phase === 'paused' ? immediate : complete ? enterTransition : { duration: 0.75, ease: 'linear' }} />
            </div>}
            <p className="reading-session-status" id="reading-session-status" role="status" tabIndex={-1} ref={sessionStatus}>
              <motion.span key={phase} initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={enterTransition}>
                {complete ? 'Time’s up!' : ended ? 'Session ended' : phase === 'paused' ? 'Paused' : ''}
              </motion.span>
            </p>
            {review && <SessionProgress selected={book} onDone={close} />}
            <button className="reading-button reading-button-secondary" id="reading-session-pause" type="button" hidden={ended} onClick={() => dispatch({ type: phase === 'paused' ? 'resume' : 'pause', now: Date.now() })}>
              {phase === 'paused' ? 'Resume' : 'Pause'}
            </button>
            <button className="reading-button" id="reading-session-done" type="button" hidden={!ended || review} ref={doneButton} onClick={close}>Done</button>
          </div>
        </div>
        {open && <MotionControl id="session-pause-motion" paused={pausedMotion} onChange={setPausedMotion} />}
      </Dialog>
    </main>
  );
}
