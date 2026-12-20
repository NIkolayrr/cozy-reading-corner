import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { AnimatePresence } from 'motion/react'
import { trackEvent } from '../data/analytics.ts'
import { orderedBooks, ratingOf, statusOf, type Book } from '../data/library.ts'
import { useLibrary } from '../shared/useLibrary.ts';
import { AnimatedListItem } from '../shared/AnimatedListItem.tsx'
import { BookCover, jacketFor } from './BookCover.tsx'
import { BookFeedback } from './BookPresentation.tsx'

const views = [
  { id: 'all', label: 'All books' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'for-you', label: 'For You' },
] as const
export type ShelfView = (typeof views)[number]['id']
type Shelf = 'tbr' | 'read'

type Props = {
  books: Book[]
  view: ShelfView
  onView: (view: ShelfView) => void
  onOpenBook: (book: Book) => void
  feedback: BookFeedback
  onFeedback: (message: string) => void
}

interface PointerDrag {
  pointerId: number
  tile: HTMLElement
  id: string
  x: number
  y: number
  dragging: boolean
}
interface DropPosition {
  shelf: Shelf
  before?: string
}

export function nextRead(books: Book[], lastPick?: string, random = Math.random) {
  const unread = books.filter((book) => statusOf(book) === 'tbr')
  const choices = unread.length > 1 ? unread.filter((book) => book.id !== lastPick) : unread
  return choices[Math.floor(random() * choices.length)]
}

function emptyShelf(view: ShelfView, shelf: Shelf) {
  if (view === 'favorites') return 'No favorites on this shelf.'
  return shelf === 'tbr' ? 'Books you want to read will appear here.' : 'Finished books will appear here.'
}

function dropPosition(event: PointerEvent, drag: PointerDrag): DropPosition | null {
  const hit = document.elementFromPoint(event.clientX, event.clientY)
  const row = hit?.closest<HTMLElement>('[data-shelf]')
  if (!row || row !== drag.tile.parentElement || hit?.closest('[data-book-id]') === drag.tile) return null

  const before = [...row.querySelectorAll<HTMLElement>('[data-book-id]:not([inert])')].find((tile) => {
    const bounds = tile.getBoundingClientRect()
    return (
      event.clientY < bounds.top || (event.clientY < bounds.bottom && event.clientX < bounds.left + bounds.width / 2)
    )
  })
  return { shelf: row.dataset.shelf as Shelf, before: before?.dataset.bookId }
}

export function ShelfCabinet({ books, view, onView, onOpenBook, feedback, onFeedback }: Props) {
  const { library } = useLibrary()
  const [arrange, setArrange] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const [draggingId, setDraggingId] = useState<string>()
  const [drop, setDrop] = useState<DropPosition | null>(null)
  const pointer = useRef<PointerDrag | null>(null)
  const lastPick = useRef<string | undefined>(undefined)
  const navigation = useRef<HTMLDivElement>(null)
  const cabinet = useRef<HTMLDivElement>(null)
  const visible = view === 'favorites' ? books.filter((book) => book.shelf === 'favorites') : books
  const shelves = {
    tbr: visible.filter((book) => statusOf(book) === 'tbr'),
    read: visible.filter((book) => statusOf(book) === 'read'),
  }
  const selectedShelf =
    Object.values(shelves).find((shelf) => shelf.some((book) => book.id === selectedId)) ??
    (shelves.tbr.length ? shelves.tbr : shelves.read)
  const selectedIndex = Math.max(
    0,
    selectedShelf.findIndex((book) => book.id === selectedId),
  )
  const selected = selectedShelf[selectedIndex]
  const arranging = arrange && view === 'all' && Boolean(selected)

  function changeView(next: ShelfView) {
    if (view === next) return
    trackEvent({ name: 'shelf_view_changed', view: next })
    setArrange(false)
    onFeedback('')
    onView(next)
  }

  function toggleArrange() {
    setArrange(!arranging)
    onFeedback('')
    if (!arranging && (cabinet.current?.getBoundingClientRect().top ?? 0) > window.innerHeight / 3) {
      navigation.current?.scrollIntoView({ block: 'start' })
    }
  }

  async function moveBook(id: string, before?: string) {
    if (id === before) return
    try {
      const order = await library.moveBook(id, before)
      trackEvent({ name: 'shelf_reordered' })
      setSelectedId(id)
      const saved = orderedBooks(books, order)
      const book = saved.find((item) => item.id === id)
      if (!book) return
      const position = saved.filter((item) => statusOf(item) === statusOf(book)).indexOf(book) + 1
      onFeedback(`${book.title} moved to position ${position}.`)
    } catch {
      onFeedback('Couldn’t save the new shelf order. Try again.')
    }
  }

  function moveSelection(direction: -1 | 1) {
    if (!selected || !selectedShelf[selectedIndex + direction]) return
    const before = selectedShelf[selectedIndex + (direction === -1 ? -1 : 2)]?.id
    moveBook(selected.id, before)
    if (!selectedShelf[selectedIndex + 2 * direction]) {
      requestAnimationFrame(() => {
        cabinet.current
          ?.querySelector<HTMLButtonElement>(`[data-book-id="${CSS.escape(selected.id)}"] .book-spine`)
          ?.focus()
      })
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!arranging || event.pointerType === 'touch' || event.button !== 0 || !(event.target instanceof Element)) return
    const tile = event.target.closest<HTMLElement>('[data-book-id]')
    if (!tile?.dataset.bookId) return
    pointer.current = {
      pointerId: event.pointerId,
      tile,
      id: tile.dataset.bookId,
      x: event.clientX,
      y: event.clientY,
      dragging: false,
    }
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const drag = pointer.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (!event.buttons) {
      clearDrag()
      return
    }
    if (!drag.dragging) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return
      drag.dragging = true
      drag.tile.setPointerCapture(event.pointerId)
      setDraggingId(drag.id)
      setSelectedId(drag.id)
    }
    const position = dropPosition(event, drag)
    setDrop((previous) =>
      previous?.shelf === position?.shelf && previous?.before === position?.before ? previous : position,
    )
  }

  function clearDrag() {
    pointer.current = null
    setDraggingId(undefined)
    setDrop(null)
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = pointer.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const position = drag.dragging ? dropPosition(event, drag) : null
    clearDrag()
    if (position) moveBook(drag.id, position.before)
  }

  function pickBook() {
    const book = nextRead(books, lastPick.current)
    if (!book) return
    trackEvent({ name: 'book_picked' })
    lastPick.current = book.id
    onOpenBook(book)
  }

  return (
    <>
      <div className='library-navigation' ref={navigation}>
        <div className='library-views' id='library-views' role='group' aria-label='Bookshelf views'>
          {views.map(({ id, label }) => (
            <button
              key={id}
              className='library-button'
              type='button'
              data-library-view={id}
              aria-pressed={view === id}
              aria-controls={id === 'wishlist' ? 'wishlist' : id === 'for-you' ? 'recommendations' : 'shelf-view'}
              onClick={() => changeView(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className='shelf-toolbar' id='shelf-toolbar' hidden={view !== 'all'}>
          <button
            className='library-button'
            id='arrange-books'
            type='button'
            aria-pressed={arranging}
            disabled={!selected}
            onClick={toggleArrange}
          >
            {arranging ? 'Done arranging' : 'Arrange'}
          </button>
          <div className='shelf-move-actions' id='shelf-move-actions' hidden={!arranging}>
            <span id='selected-book-name'>{selected?.title}</span>
            <button
              className='library-button'
              id='move-book-left'
              type='button'
              disabled={!selectedShelf[selectedIndex - 1]}
              onClick={() => moveSelection(-1)}
            >
              Move left
            </button>
            <button
              className='library-button'
              id='move-book-right'
              type='button'
              disabled={!selectedShelf[selectedIndex + 1]}
              onClick={() => moveSelection(1)}
            >
              Move right
            </button>
          </div>
        </div>
      </div>
      <BookFeedback id="library-feedback" feedback={feedback} />
      <div id='shelf-view' hidden={view === 'for-you' || view === 'wishlist'}>
        <div
          className={`bookshelves${arranging ? ' is-arranging' : ''}`}
          id='bookshelves'
          ref={cabinet}
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={endDrag}
          onPointerCancel={clearDrag}
        >
          {(['tbr', 'read'] as const).map((shelf) => {
            const heading = `${shelf}-shelf-heading`
            const bookOrder = JSON.stringify(shelves[shelf].map((book) => book.id))
            return (
              <section key={shelf} className='bookshelf' aria-labelledby={heading}>
                <div className='bookshelf-heading'>
                  <h2 id={heading}>{shelf === 'tbr' ? 'To be read' : 'Read'}</h2>
                  {shelf === 'tbr' && (
                    <button
                      className='library-button'
                      id='pick-next-book'
                      type='button'
                      aria-haspopup='dialog'
                      aria-controls='book-dialog'
                      hidden={view !== 'all'}
                      disabled={!shelves.tbr.length}
                      onClick={pickBook}
                    >
                      Pick my next read
                    </button>
                  )}
                </div>
                <ul
                  className={`shelf-books${drop?.shelf === shelf ? ' is-drop-target' : ''}`}
                  data-shelf={shelf}
                  aria-labelledby={heading}
                >
                  <AnimatePresence initial={false} mode='popLayout'>
                    {shelves[shelf].map((book) => {
                      const jacket = jacketFor(book.id)
                      const rating = ratingOf(book)
                      const title = `${book.title}${book.author ? ` by ${book.author}` : ''}${rating ? `, your rating ${rating} out of 5` : ''}`
                      return (
                        <AnimatedListItem
                          key={`book-${book.id}`}
                          layout='position'
                          layoutDependency={bookOrder}
                          data-book-id={book.id}
                          data-title={book.title}
                          className={`shelf-book${draggingId === book.id ? ' is-dragging' : ''}${drop?.before === book.id ? ' is-drop-before' : ''}`}
                          style={{ '--spine-width': `${jacket.width}rem` } as CSSProperties}
                        >
                          <button
                            className='book-spine'
                            type='button'
                            title={title}
                            aria-label={title}
                            style={jacket.style}
                            aria-pressed={arranging ? selected?.id === book.id : undefined}
                            onClick={() => (arranging ? setSelectedId(book.id) : onOpenBook(book))}
                          >
                            <BookCover className='shelf-book-cover' book={book} />
                            <span className='book-spine-title'>{book.title}</span>
                            <span className={`book-spine-mark${rating ? ' is-rated' : ''}`} aria-hidden='true'>
                              {rating ? `★ ${rating}` : '✧'}
                            </span>
                          </button>
                        </AnimatedListItem>
                      )
                    })}
                    {!shelves[shelf].length && (
                      <AnimatedListItem key='empty' className='shelf-empty'>
                        {emptyShelf(view, shelf)}
                      </AnimatedListItem>
                    )}
                  </AnimatePresence>
                </ul>
              </section>
            )
          })}
        </div>
      </div>
    </>
  )
}
