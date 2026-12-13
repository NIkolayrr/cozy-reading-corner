import reader from '../../assets/reading-avatar-blanket.webp';
import { BookCover } from '../bookshelf/BookCover.tsx';
import type { Book } from '../data/library.ts';

export function ReadingAvatar({ book }: { book?: Book }) {
  return (
    <div className="reading-avatar">
      <img className="reading-avatar-art" src={reader} alt="" width="700" height="812" decoding="async" />
      {book && <BookCover className="reading-avatar-cover" book={book} size="S" />}
    </div>
  );
}
