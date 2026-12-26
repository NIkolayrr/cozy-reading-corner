import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { catalog } from '../data/catalog.ts';
import { jackets, jacketIndex } from '../data/jackets.ts';
import { isCoverId, type Book } from '../data/library.ts';
import { useAccount } from '../shared/useLibrary.ts';

type CoverBook = Pick<Book, 'title' | 'author' | 'catalogWork' | 'cover'> & { id?: string; jacket?: number };

export function jacketFor(book: CoverBook) {
  const index = book.jacket ?? jacketIndex(book.id ?? book.catalogWork ?? book.title);
  const jacket = jackets[index];
  return {
    width: jacket.width,
    style: {
      '--spine-height': `${jacket.height}%`,
      '--jacket-color': jacket.color,
      '--jacket-x': `${(index % 3) * 50}%`,
      '--jacket-y': index < 3 ? '0%' : '100%',
    } as CSSProperties,
  };
}

function CoverImage({ src }: { src: string }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  if (status === 'failed') return null;

  return (
    <img className="book-cover-image" data-loaded={status === 'loaded'} alt="" src={src} loading="lazy" decoding="async"
      onLoad={() => setStatus('loaded')} onError={() => setStatus('failed')} />
  );
}

export function BookCover({ book, className, size = 'M' }: { book: CoverBook; className: string; size?: 'S' | 'M' }) {
  const { account } = useAccount();
  const library = account.state === 'ready' ? account.library : null;
  const { id, catalogWork, cover } = book;
  const wrapper = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = wrapper.current;
    if (!library || !element || !id || cover !== undefined || !catalogWork || !/^OL\d+W$/.test(catalogWork)) return;

    const request = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void catalog.findBookCover(catalogWork, request.signal).then((result) => {
        if (!request.signal.aborted) return library.setCatalogCover(id, result);
      }).catch(() => { /* Keep the illustrated jacket if the catalog is unavailable. */ });
    });
    observer.observe(element);
    return () => { observer.disconnect(); request.abort(); };
  }, [id, catalogWork, cover, library]);

  const src = isCoverId(cover) ? `https://covers.openlibrary.org/b/id/${cover}-${size}.jpg?default=false` : undefined;
  return (
    <span ref={wrapper} className={`book-jacket ${className}`} aria-hidden="true"
      style={jacketFor(book).style}>
      <span className="book-jacket-art">
        {src && <CoverImage key={src} src={src} />}
      </span>
    </span>
  );
}
