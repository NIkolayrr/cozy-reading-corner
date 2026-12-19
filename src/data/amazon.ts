import type { Book } from './library.ts';

// Use one full Amazon.com link per book. Amazon handles international routing for this US ID.
const associateId = 'cozyreadin0af-20';

export function amazonBookLink({ title, author }: Pick<Book, 'title' | 'author'>) {
  const url = new URL('https://www.amazon.com/s');
  url.searchParams.set('i', 'stripbooks');
  url.searchParams.set('k', [title.trim(), author?.trim()].filter(Boolean).join(' '));
  url.searchParams.set('tag', associateId);
  return url.href;
}
