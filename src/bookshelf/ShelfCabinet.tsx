import { useRef, useState, type PointerEvent } from 'react'
import { trackEvent } from '../data/analytics.ts'
import { orderedItems, statusOf, type Book, type BookDisplay, type ShelfItem } from '../data/library.ts'
import type { Ornament, Shelf } from '../data/ornaments.ts'
import { useLibrary } from '../shared/useLibrary.ts';
import { itemName, ShelfRow, stackLevels, stackLimit } from './ShelfRow.tsx'
import { BookFeedback } from './BookPresentation.tsx'
import { OrnamentDialog } from './OrnamentDialog.tsx'

const views = [
  { id: 'all', label: 'All books' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'for-you', label: 'For You' },
] as const
export type ShelfView = (typeof views)[number]['id']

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

function itemShelf(item: ShelfItem) {
  return 'kind' in item ? item.shelf : statusOf(item)
}

const displayOptions = [
  { id: 'vertical', label: 'Vertical', icon: 'M4 3h6v18H4zM14 5h6v16h-6z' },
  { id: 'horizontal', label: 'Horizontal', icon: 'M3 9h16v5H3zM3 16h18v5H3z' },
  { id: 'cover', label: 'Cover out', icon: 'M5 3h14v18H5zM8 3v18M11 8h5M11 11h3' },
] as const

function dropPosition(event: PointerEvent, drag: PointerDrag): DropPosition | null {
  const hit = document.elementFromPoint(event.clientX, event.clientY)
  const row = hit?.closest<HTMLElement>('[data-shelf]')
  if (!row || row !== drag.tile.parentElement || hit?.closest('[data-item-id]') === drag.tile) return null

  const tiles = [...row.querySelectorAll<HTMLElement>('[data-item-id]:not([inert])')]
  const horizontal = hit?.closest<HTMLElement>('[data-display="horizontal"] button')
  if (horizontal) {
    // The first item in a stack is at the bottom, so dropping above it inserts after it.
    const bounds = horizontal.getBoundingClientRect()
    const after = event.clientY < bounds.top + bounds.height / 2
    const index = tiles.findIndex(tile => tile.contains(horizontal))
    const before = tiles[index + (after ? 1 : 0)]
    return { shelf: row.dataset.shelf as Shelf, before: before?.dataset.itemId }
  }
  const before = tiles.find((tile) => {
    const bounds = tile.getBoundingClientRect()
    return (
      event.clientY < bounds.top || (event.clientY < bounds.bottom && event.clientX < bounds.left + bounds.width / 2)
    )
  })
  return { shelf: row.dataset.shelf as Shelf, before: before?.dataset.itemId }
}

export function ShelfCabinet({ books, view, onView, onOpenBook, feedback, onFeedback }: Props) {
  const { library, items } = useLibrary()
  const [ornament, setOrnament] = useState<Ornament | 'new' | null>(null)
  const ornamentTarget = useRef<string | null>(null)
  const addOrnament = useRef<HTMLButtonElement>(null)
  const [arrange, setArrange] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const [draggingId, setDraggingId] = useState<string>()
  const [drop, setDrop] = useState<DropPosition | null>(null)
  const pointer = useRef<PointerDrag | null>(null)
  const lastPick = useRef<string | undefined>(undefined)
  const navigation = useRef<HTMLDivElement>(null)
  const cabinet = useRef<HTMLDivElement>(null)
  const visible = view === 'favorites' ? books.filter(book => book.shelf === 'favorites') : items
  const shelves = {
    tbr: visible.filter(item => itemShelf(item) === 'tbr'),
    read: visible.filter(item => itemShelf(item) === 'read'),
  }
  const selectedShelf =
    Object.values(shelves).find((shelf) => shelf.some(item => item.id === selectedId)) ??
    (shelves.tbr.length ? shelves.tbr : shelves.read)
  const selectedIndex = Math.max(
    0,
    selectedShelf.findIndex(item => item.id === selectedId),
  )
  const selected = selectedShelf[selectedIndex]
  const levels = stackLevels(selectedShelf)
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

  function itemButton(id: string) {
    return cabinet.current?.querySelector<HTMLButtonElement>(`[data-item-id="${CSS.escape(id)}"]:not([inert]) button`)
  }

  function openOrnament(selection: Ornament | 'new') {
    ornamentTarget.current = selection === 'new' ? null : selection.id
    setOrnament(selection)
  }

  function ornamentSaved(item: Ornament, removed: boolean) {
    ornamentTarget.current = removed ? null : item.id
    setSelectedId(removed ? undefined : item.id)
    if (removed) setArrange(false)
    const action = removed ? 'removed' : ornament === 'new' ? 'added' : 'updated'
    onFeedback(`${itemName(item)} ${action}.${!removed && !arranging ? ' Use Arrange to move it.' : ''}`)
    setOrnament(null)
  }

  function returnOrnamentFocus() {
    const target = ornamentTarget.current && itemButton(ornamentTarget.current)
    const button = target || addOrnament.current
    button?.scrollIntoView({ block: 'nearest' })
    return button
  }

  async function moveItem(id: string, before?: string) {
    if (id === before) return
    try {
      const order = await library.moveItem(id, before)
      trackEvent({ name: 'shelf_reordered' })
      setSelectedId(id)
      const row = shelves.tbr.some(item => item.id === id) ? shelves.tbr : shelves.read
      const saved = orderedItems(row, order)
      const index = saved.findIndex(item => item.id === id)
      if (index >= 0) onFeedback(`${itemName(saved[index])} moved to position ${index + 1}.`)
    } catch {
      onFeedback('Couldn’t save the new shelf order. Try again.')
    }
  }

  async function changeDisplay(book: Book, display: BookDisplay) {
    if ((book.display ?? 'vertical') === display) return
    try {
      await library.setBookDisplay(book.id, display)
      onFeedback(display === 'horizontal' ? `Place horizontal books side by side to stack up to ${stackLimit}.` : '')
    } catch {
      onFeedback('Couldn’t save the book position. Try again.')
    }
  }

  function moveSelection(direction: -1 | 1) {
    if (!selected || !selectedShelf[selectedIndex + direction]) return
    const before = selectedShelf[selectedIndex + (direction === -1 ? -1 : 2)]?.id
    moveItem(selected.id, before)
    if (!selectedShelf[selectedIndex + 2 * direction]) {
      requestAnimationFrame(() => {
        itemButton(selected.id)?.focus()
      })
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!arranging || event.pointerType === 'touch' || event.button !== 0 || !(event.target instanceof Element)) return
    const tile = event.target.closest<HTMLElement>('[data-item-id]')
    if (!tile?.dataset.itemId) return
    pointer.current = {
      pointerId: event.pointerId,
      tile,
      id: tile.dataset.itemId,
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
    if (position) moveItem(drag.id, position.before)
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
          <button className='library-button add-ornament' type='button' aria-haspopup='dialog'
            ref={addOrnament} onClick={() => openOrnament('new')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M10 3c1.2 7.3 2.7 8.8 10 10-7.3 1.2-8.8 2.7-10 10-1.2-7.3-2.7-8.8-10-10 7.3-1.2 8.8-2.7 10-10ZM19 0c.6 3.7 1.3 4.4 5 5-3.7.6-4.4 1.3-5 5-.6-3.7-1.3-4.4-5-5 3.7-.6 4.4-1.3 5-5Z" />
            </svg>
            Add ornament
          </button>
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
            <span id='selected-book-name'>{selected && itemName(selected)}</span>
            <button
              className='library-button'
              id='move-book-left'
              type='button'
              disabled={!selectedShelf[selectedIndex - 1]}
              onClick={() => moveSelection(-1)}
            >
              {levels[selectedIndex] > 0 ? 'Move down' : 'Move left'}
            </button>
            <button
              className='library-button'
              id='move-book-right'
              type='button'
              disabled={!selectedShelf[selectedIndex + 1]}
              onClick={() => moveSelection(1)}
            >
              {levels[selectedIndex + 1] > 0 ? 'Move up' : 'Move right'}
            </button>
            {selected && 'kind' in selected && (
              <button className='library-button' type='button' aria-label='Edit ornament' aria-haspopup='dialog' onClick={() => openOrnament(selected)}>Edit</button>
            )}
            {selected && 'title' in selected && (
              <div className='book-display' role='group' aria-label='Book display'>
                {displayOptions.map(({ id, label, icon }) => (
                  <button key={id} type='button' className='library-button'
                    aria-pressed={(selected.display ?? 'vertical') === id}
                    onClick={() => changeDisplay(selected, id)}>
                    <svg aria-hidden='true' width='17' height='17' viewBox='0 0 24 24' fill='none'
                      stroke='currentColor' strokeWidth='1.7' strokeLinejoin='round'><path d={icon} /></svg>
                    {label}
                  </button>
                ))}
              </div>
            )}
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
          {(['tbr', 'read'] as const).map(shelf => (
            <ShelfRow key={shelf} shelf={shelf} row={shelves[shelf]} empty={emptyShelf(view, shelf)}
              selectedId={arranging ? selected?.id : undefined} draggingId={draggingId} drop={drop}
              onSelect={item => {
                if (arranging) setSelectedId(item.id)
                else if ('kind' in item) openOrnament(item)
                else onOpenBook(item)
              }}>
              {shelf === 'tbr' && (
                <button className='library-button' id='pick-next-book' type='button'
                  aria-haspopup='dialog' aria-controls='book-dialog' hidden={view !== 'all'}
                  disabled={!shelves.tbr.some(item => 'title' in item)} onClick={pickBook}>
                  Pick my next read
                </button>
              )}
            </ShelfRow>
          ))}
        </div>
      </div>
      <OrnamentDialog selection={ornament} onDismiss={() => setOrnament(null)} onSaved={ornamentSaved} returnFocus={returnOrnamentFocus} />
    </>
  )
}
