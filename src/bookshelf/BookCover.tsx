import { useAccount } from '../shared/useLibrary.ts';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { catalog } from '../data/catalog.ts';
import { isCoverId, type Book } from '../data/library.ts';

const jackets = [
  { color: '#152b43', width: 3.1, height: 91 },
  { color: '#5c2832', width: 2.85, height: 84 },
  { color: '#284434', width: 3.6, height: 96 },
  { color: '#743e2b', width: 3.25, height: 89 },
  { color: '#193849', width: 2.8, height: 81 },
  { color: '#49344c', width: 3.85, height: 93 },
];

export function jacketFor(id: string) {
  const hash = Array.from(id).reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const index = hash % jackets.length;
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

type CoverBook = Pick<Book, 'title' | 'author' | 'catalogWork' | 'cover'> & { id?: string };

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
      style={jacketFor(id ?? catalogWork ?? book.title).style}>
      <span className="book-jacket-art">
        {src && <CoverImage key={src} src={src} />}
      </span>
    </span>
  );
}
