import type { CSSProperties, ReactNode } from 'react'
import { AnimatePresence } from 'motion/react'
import { ratingOf, type ShelfItem } from '../data/library.ts'
import { ornamentNames, type Shelf } from '../data/ornaments.ts'
import type { SharedItem } from '../data/sharedShelf.ts'
import { AnimatedListItem } from '../shared/AnimatedListItem.tsx'
import { BookCover, jacketFor } from './BookCover.tsx'
import { OrnamentArt } from './OrnamentDialog.tsx'

type Tile = ShelfItem | SharedItem

export function itemName(item: Tile) {
  return 'kind' in item ? ornamentNames[item.kind] : item.title
}

export const stackLimit = 4

export function stackLevels(items: Tile[]) {
  let count = 0
  return items.map(item => {
    if ('title' in item && item.display === 'horizontal') return count++ % stackLimit
    count = 0
    return 0
  })
}

function ShelfButton({ item, pressed, onClick }: { item: Tile; pressed?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'span'
  const attributes = onClick ? { type: 'button' as const, 'aria-pressed': pressed, onClick } : { role: 'img' }
  if ('kind' in item) {
    const name = ornamentNames[item.kind]
    return (
      <Tag {...attributes} className='ornament-button' title={name} aria-label={name}
        aria-haspopup={onClick && pressed === undefined ? 'dialog' : undefined}>
        <OrnamentArt kind={item.kind} />
      </Tag>
    )
  }
  const rating = 'page' in item ? ratingOf(item) : 0
  const title = `${item.title}${item.author ? ` by ${item.author}` : ''}${rating ? `, your rating ${rating} out of 5` : ''}`
  return (
    <Tag {...attributes} className='book-spine' title={title} aria-label={title}
      style={jacketFor(item).style}>
      <BookCover className='shelf-book-cover' book={item} />
      <span className='book-spine-title'>{item.title}</span>
      {item.display === 'cover'
        ? item.author && <span className='book-cover-author'>{item.author}</span>
        : <span className={`book-spine-mark${rating ? ' is-rated' : ''}`} aria-hidden='true'>
            {rating ? `★ ${rating}` : '✧'}
          </span>}
    </Tag>
  )
}

type RowProps<T extends Tile> = {
  shelf: Shelf
  row: T[]
  children?: ReactNode
  empty?: string
  selectedId?: string
  draggingId?: string
  drop?: { shelf: Shelf; before?: string } | null
  onSelect?: (item: T) => void
}

export function ShelfRow<T extends Tile>({ shelf, row, children, empty, selectedId, draggingId, drop, onSelect }: RowProps<T>) {
  const heading = (onSelect ? '' : 'shared-') + shelf + '-shelf-heading'
  const stack = stackLevels(row)
  const order = JSON.stringify(row.map(item => [item.id, 'kind' in item ? item.kind : item.display]))
  const lastBook = row.map(item => 'title' in item).lastIndexOf(true)
  return (
    <section className='bookshelf' aria-labelledby={heading}>
      <div className='bookshelf-heading'>
        <h2 id={heading}>{shelf === 'tbr' ? 'To be read' : 'Read'}</h2>
        {children}
      </div>
      <ul
        className={`shelf-books${drop?.shelf === shelf ? ' is-drop-target' : ''}`}
        data-shelf={shelf}
        aria-labelledby={heading}
      >
        <AnimatePresence initial={false} mode='popLayout'>
          {row.map((item, index) => {
            const book = 'title' in item
            const classes = [
              'shelf-item', book ? 'shelf-book' : 'shelf-ornament',
              index === lastBook + 1 && 'at-shelf-end',
              draggingId === item.id && 'is-dragging', drop?.before === item.id && 'is-drop-before',
            ].filter(Boolean).join(' ')
            return (
              <AnimatedListItem
                key={`item-${item.id}`}
                layout='position'
                layoutDependency={order}
                data-item-id={item.id}
                data-book-id={book ? item.id : undefined}
                data-display={book ? item.display ?? 'vertical' : undefined}
                data-stacked={stack[index] > 0 || undefined}
                data-title={itemName(item)}
                className={classes}
                style={book ? {
                  '--spine-width': `${jacketFor(item).width}rem`,
                  '--level': stack[index], '--stack-limit': stackLimit,
                } as CSSProperties : undefined}
              >
                <ShelfButton
                  item={item}
                  pressed={selectedId === undefined ? undefined : selectedId === item.id}
                  onClick={onSelect && (() => onSelect(item))}
                />
              </AnimatedListItem>
            )
          })}
          {!row.length && empty && (
            <AnimatedListItem key='empty' className='shelf-empty'>
              {empty}
            </AnimatedListItem>
          )}
        </AnimatePresence>
      </ul>
    </section>
  )
}
