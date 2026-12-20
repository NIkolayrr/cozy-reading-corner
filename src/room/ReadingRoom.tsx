import { Fragment, useEffect, useLayoutEffect, useReducer, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { trackEvent } from '../data/analytics.ts'
import { pageLabel, statusOf, type Book, type Library } from '../data/library.ts'
import { bookSearch, routes } from '../routes.ts'
import { Dialog } from '../shared/Dialog.tsx'
import { numberField } from '../shared/forms.ts'
import { enterTransition, immediate } from '../shared/motion.ts'
import { ShelfNotice } from '../shared/ShelfNotice.tsx'
import { useAccount } from '../shared/useLibrary.ts'
import { playCompletionChime, prepareChime } from './chime.ts'
import { SessionProgress } from './SessionProgress.tsx'
import { ReadingAvatar } from './ReadingAvatar.tsx'
import { MotionControl, RoomArtwork } from './RoomArtwork.tsx'
import { formatTime, idleTimer, moods, remainingAt, timerReducer, type Mood } from './timer.ts'

function MoodLabel({ mood }: { mood: Mood }) {
  const { symbol, name } = moods[mood]
  return (
    <>
      <span aria-hidden='true'>{symbol}</span> {name}
    </>
  )
}

function MoodSwitch({ mood, onChange }: { mood: Mood; onChange: (mood: Mood) => void }) {
  return (
    <fieldset className='mood-switch'>
      <legend>Reading mood</legend>
      <div className='mood-options'>
        {(Object.keys(moods) as Mood[]).map((id) => (
          <Fragment key={id}>
            <input
              type='radio'
              name='mood'
              id={`mood-${id}`}
              value={id}
              checked={mood === id}
              onChange={() => onChange(id)}
            />
            <label htmlFor={`mood-${id}`}>
              <span className='mood-preview' aria-hidden='true'>
                <svg width='20' height='20' viewBox='0 0 20 20' fill='none'>
                  <circle cx='10' cy='10' r='10' fill='currentColor' />
                  <path
                    d='m5.9 10 2.8 2.8 5.4-5.6'
                    stroke='#231826'
                    strokeWidth='2'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </svg>
              </span>
              {moods[id].name}
            </label>
          </Fragment>
        ))}
      </div>
    </fieldset>
  )
}

const maxMinutes = 180

function TimerDuration() {
  const [minutes, setMinutes] = useState('25')
  const value = Number(minutes)

  function adjust(change: number) {
    setMinutes(String(Math.max(1, Math.min(maxMinutes, Math.round(value) + change))))
  }

  return (
    <div className='reading-timer-duration'>
      <label htmlFor='reading-minutes'>
        <svg
          aria-hidden='true'
          width='21'
          height='21'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.6'
          strokeLinecap='round'
        >
          <circle cx='12' cy='12' r='9' />
          <path d='M12 6.8V12l3.5 2' />
        </svg>
        Duration<span className='reading-timer-unit'>, reading timer in minutes</span>
      </label>
      <div className='reading-timer-stepper'>
        <button type='button' aria-label='Decrease by 5 minutes' disabled={value <= 1} onClick={() => adjust(-5)}>
          −
        </button>
        <input
          id='reading-minutes'
          name='minutes'
          type='number'
          inputMode='numeric'
          min='1'
          max={maxMinutes}
          step='1'
          required
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
          onFocus={(event) => event.target.select()}
        />
        <span aria-hidden='true'>min</span>
        <button
          type='button'
          aria-label='Increase by 5 minutes'
          disabled={value >= maxMinutes}
          onClick={() => adjust(5)}
        >
          +
        </button>
      </div>
    </div>
  )
}

function Bookmark({ book }: { book: Book }) {
  return (
    <span className='reading-bookmark'>
      <svg aria-hidden='true' width='13' height='16' viewBox='0 0 13 16' fill='none'>
        <path d='M1.5 1.5h10v13l-5-3.5-5 3.5z' stroke='currentColor' strokeWidth='1.5' strokeLinejoin='round' />
      </svg>
      {book.page ? pageLabel(book) : 'Start at page 1'}
    </span>
  )
}

function Clock({ remaining, duration }: { remaining: number; duration: number }) {
  const time = formatTime(remaining, duration)
  const reduceMotion = useReducedMotion()
  return (
    <p className='reading-session-time' id='reading-session-time' role='timer' aria-label='Time remaining'>
      <span className='reading-session-time-value' id='reading-session-time-value'>
        {time}
      </span>
      <span className='reading-session-digits' id='reading-session-digits' aria-hidden='true'>
        {time.split('').map((digit, position) => (
          <span className='reading-session-digit' data-digit={digit} key={position}>
            {reduceMotion ? (
              <span className='reading-digit-glyph'>{digit}</span>
            ) : (
              <AnimatePresence initial={false}>
                <motion.span
                  key={digit}
                  className='reading-digit-glyph'
                  initial={{ y: '0.3em', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: '-0.3em', opacity: 0 }}
                  transition={enterTransition}
                >
                  {digit}
                </motion.span>
              </AnimatePresence>
            )}
          </span>
        ))}
      </span>
    </p>
  )
}

export function ReadingRoom() {
  const [mood, setMood] = useState<Mood>('starlit')
  const [pausedMotion, setPausedMotion] = useState(false)
  const [timer, dispatch] = useReducer(timerReducer, idleTimer)
  const audio = useRef<AudioContext | null>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  const sessionStatus = useRef<HTMLParagraphElement>(null)
  const doneButton = useRef<HTMLButtonElement>(null)
  const [reviewLibrary, setReviewLibrary] = useState<Library>()
  const [search] = useSearchParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const bookId = search.get('book')
  const { account } = useAccount()
  const books = account.state === 'ready' ? account.books.filter((item) => item.status !== 'wishlist') : []
  const book = books.find((item) => item.id === bookId)
  const bookOptions = books.filter((item) => item.id === bookId || statusOf(item) === 'reading')
  const reducedMotion = useReducedMotion()
  const { phase, deadline, remaining, duration } = timer
  const open = phase !== 'idle'
  const complete = phase === 'complete'
  const ended = complete || phase === 'ended'
  const review = ended && account.state === 'ready' && account.library === reviewLibrary

  useEffect(() => {
    if (deadline === null) return
    const tick = () => dispatch({ type: 'tick', now: Date.now() })
    const delay = Math.max(1, remainingAt(timer, Date.now()) - (Math.ceil(remaining / 1000) - 1) * 1000)
    const timeout = setTimeout(tick, delay)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [deadline, remaining, timer])

  useLayoutEffect(() => {
    if (ended) (review ? sessionStatus : doneButton).current?.focus({ preventScroll: true })
  }, [ended, review])

  useEffect(() => {
    if (!complete) return
    const title = document.title
    document.title = `Time’s up! | ${title}`
    void playCompletionChime(audio.current)
    trackEvent({ name: 'reading_timer_completed', mood: timer.mood, duration_minutes: duration / 60_000 })
    return () => {
      document.title = title
    }
  }, [complete, duration, timer.mood])

  useEffect(
    () => () => {
      audio.current?.close().catch(() => {})
    },
    [],
  )

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const minutes = numberField(event.currentTarget, 'minutes')
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > maxMinutes) return
    setReviewLibrary(bookOptions.length && account.state === 'ready' ? account.library : undefined)
    audio.current = prepareChime()
    dispatch({ type: 'start', minutes, mood, now: Date.now() })
    trackEvent({ name: 'reading_timer_started', mood, duration_minutes: minutes })
  }

  function togglePause() {
    const paused = phase === 'paused'
    dispatch({ type: paused ? 'resume' : 'pause', now: Date.now() })
    trackEvent({
      name: paused ? 'reading_timer_resumed' : 'reading_timer_paused',
      mood: timer.mood,
      duration_minutes: duration / 60_000,
    })
  }

  function endSession(reviewBook: boolean) {
    const now = Date.now()
    if (!ended && remainingAt(timer, now) > 0) {
      trackEvent({ name: 'reading_timer_ended', mood: timer.mood, duration_minutes: duration / 60_000 })
    }
    if (book && reviewBook) dispatch({ type: 'end', now })
    else close()
  }

  function close() {
    audio.current?.close().catch(() => {})
    audio.current = null
    dispatch({ type: 'close' })
  }

  function chooseBook(id: string) {
    trackEvent({ name: id ? 'reading_book_selected' : 'reading_book_cleared' })
    const next = new URLSearchParams(search)
    if (id) next.set('book', id)
    else next.delete('book')
    void navigate({ pathname: routes.room, search: next.toString(), hash }, { replace: true })
  }

  return (
    <main className='hero'>
      <div className='shell hero-inner'>
        <div className='reading-setup'>
          <h1>
            Find your book,
            <svg aria-hidden='true' viewBox='0 0 42 42' fill='currentColor'>
              <path d='M16 8c1.5 12 3 14 13 16-10 2-11.5 4-13 16C14.5 28 13 26 3 24c10-2 11.5-4 13-16Z' />
              <path d='M32 0c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9Z' />
            </svg>
            <br />
            set the timer,
            <em>and let the world fade away.</em>
          </h1>
          <MoodSwitch
            mood={mood}
            onChange={(next) => {
              setMood(next)
              trackEvent({ name: 'reading_mood_changed', mood: next })
            }}
          />
          <form className='reading-timer' id='reading-timer' onSubmit={start}>
            {bookOptions.length > 0 && (
              <div className='reading-book-picker'>
                <svg
                  aria-hidden='true'
                  width='21'
                  height='21'
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='1.6'
                  strokeLinejoin='round'
                >
                  <path d='M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14' />
                </svg>
                <select
                  className='reading-book-select'
                  aria-label='Book for this session'
                  value={book?.id ?? ''}
                  onChange={(event) => chooseBook(event.target.value)}
                >
                  <option value=''>Choose a book (optional)</option>
                  {bookOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {book && (
              <div className='reading-book-summary'>
                <Link
                  className='reading-book-link'
                  id='reading-book-link'
                  to={{ pathname: routes.bookshelf, search: bookSearch(book.id) }}
                  aria-label={`Reading ${book.title}, view on shelf`}
                >
                  View on shelf
                </Link>
                <Bookmark book={book} />
              </div>
            )}
            <TimerDuration />
            <button
              type='submit'
              id='start-reading'
              className='reading-button'
              aria-haspopup='dialog'
              ref={startButton}
            >
              <svg aria-hidden='true' width='17' height='17' viewBox='0 0 20 20' fill='currentColor'>
                <path d='M4 3.65a1.5 1.5 0 0 1 2.25-1.3l11 6.35a1.5 1.5 0 0 1 0 2.6l-11 6.35A1.5 1.5 0 0 1 4 16.35Z' />
              </svg>
              Start reading
            </button>
          </form>
          <ShelfNotice />
        </div>
      </div>
      <RoomArtwork />
      {!open && <MotionControl paused={pausedMotion} onChange={setPausedMotion} />}
      <Dialog
        className={`reading-session${ended ? ' is-complete' : ''}`}
        id='reading-session'
        aria-label='Reading timer'
        open={open}
        fullScreen
        onDismiss={() => endSession(false)}
        focusOnOpen='#reading-session-pause'
        returnFocus={() => startButton.current}
      >
        {open && (
          <RoomArtwork>
            <ReadingAvatar book={book} />
          </RoomArtwork>
        )}
        <button
          className='reading-session-close'
          id='reading-session-close'
          type='button'
          hidden={ended}
          onClick={() => endSession(true)}
        >
          End session
        </button>
        <div className='shell reading-session-inner'>
          <div className={`reading-session-content${review ? ' reviewing-book' : ''}`}>
            {!review && (
              <>
                <p className='reading-session-mood' id='reading-session-mood'>
                  <MoodLabel mood={timer.mood} />
                </p>
                {book && (
                  <div className='reading-session-book' id='reading-session-book'>
                    <strong>{book.title}</strong>
                    <Bookmark book={book} />
                  </div>
                )}
              </>
            )}
            {phase !== 'ended' && <Clock remaining={remaining} duration={duration} />}
            {!review && (
              <div
                className='reading-session-progress'
                id='reading-session-progress'
                role='progressbar'
                aria-label='Reading session progress'
                aria-valuemin={0}
                aria-valuemax={duration || 1}
                aria-valuenow={duration - remaining}
              >
                <motion.span
                  className='progress-fill'
                  initial={false}
                  animate={{ scaleX: (duration - remaining) / (duration || 1) }}
                  transition={
                    reducedMotion || phase === 'paused'
                      ? immediate
                      : complete
                        ? enterTransition
                        : { duration: 0.75, ease: 'linear' }
                  }
                />
              </div>
            )}
            <p
              className='reading-session-status'
              id='reading-session-status'
              role='status'
              tabIndex={-1}
              ref={sessionStatus}
            >
              <motion.span
                key={phase}
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={enterTransition}
              >
                {complete ? 'Time’s up!' : ended ? 'Session ended' : phase === 'paused' ? 'Paused' : ''}
              </motion.span>
            </p>
            {review && <SessionProgress selected={book} onDone={close} />}
            <button
              className='reading-button reading-button-secondary'
              id='reading-session-pause'
              type='button'
              hidden={ended}
              onClick={togglePause}
            >
              {phase === 'paused' ? 'Resume' : 'Pause'}
            </button>
            <button
              className='reading-button'
              id='reading-session-done'
              type='button'
              hidden={!ended || review}
              ref={doneButton}
              onClick={close}
            >
              Done
            </button>
          </div>
        </div>
        {open && <MotionControl id='session-pause-motion' paused={pausedMotion} onChange={setPausedMotion} />}
      </Dialog>
    </main>
  )
}
