import { routes, snapshotUrl } from '../routes.ts';
import { jacketIndex, jackets } from './jackets.ts';
import { currentReads, isCoverId, statusOf, type Book, type ShelfItem } from './library.ts';
import { ornamentNames, type Ornament, type OrnamentKind } from './ornaments.ts';

export type SharedBook = Pick<Book, 'id' | 'title' | 'author' | 'cover' | 'display'> & {
  status: 'reading' | 'tbr' | 'read';
  jacket: number;
};
export type SharedItem = SharedBook | Ornament;

// Both the image and link start with the same allowlist. IDs only identify tiles in this copy.
export function shelfSnapshot(items: ShelfItem[]): SharedItem[] {
  const snapshot: SharedItem[] = [];
  const shelved = items.filter(item => 'kind' in item || statusOf(item) !== 'reading');
  for (const item of [...currentReads(items), ...shelved]) {
    const id = String(snapshot.length);
    if ('kind' in item) {
      snapshot.push({ id, kind: item.kind, shelf: item.shelf });
      continue;
    }
    const status = statusOf(item);
    if (status === 'wishlist') continue;
    snapshot.push({
      id, status, title: item.title, author: item.author ?? '', cover: isCoverId(item.cover) ? item.cover : null,
      display: item.display, jacket: jacketIndex(item.id),
    });
  }
  return snapshot;
}

const maxLinkLength = 8000;
const maxBytes = 256 * 1024;
const maxItems = 500;

function parseRows(rows: unknown): SharedItem[] | null {
  if (!Array.isArray(rows) || !rows.length || rows.length > maxItems) return null;
  const snapshot: SharedItem[] = [];
  for (const row of rows) {
    if (!Array.isArray(row)) return null;
    const [status, title, author, cover, display, jacket] = row;
    const id = String(snapshot.length);
    if (status !== 'tbr' && status !== 'read' && status !== 'reading') return null;
    if (row.length === 2 && status !== 'reading' && typeof title === 'string' && Object.hasOwn(ornamentNames, title)) {
      snapshot.push({ id, kind: title as OrnamentKind, shelf: status });
      continue;
    }
    if (row.length !== 6 || typeof title !== 'string' || !title.trim() || title.length > 240
      || typeof author !== 'string' || author.length > 160 || (cover !== null && !isCoverId(cover))
      || (display !== null && display !== 'horizontal' && display !== 'cover')
      || !Number.isInteger(jacket) || jacket < 0 || jacket >= jackets.length) return null;
    snapshot.push({ id, status, title, author, cover, display: display ?? undefined, jacket });
  }
  return snapshot;
}

export async function shelfLink(snapshot: SharedItem[], location: URL) {
  const rows = snapshot.map(item => 'kind' in item ? [item.shelf, item.kind]
    : [item.status, item.title, item.author, item.cover, item.display ?? null, item.jacket]);
  if (!parseRows(rows)) return null;
  let bytes = new TextEncoder().encode(JSON.stringify(rows));
  if (bytes.length > maxBytes) return null;
  const compress = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  if (compress) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  if (bytes.length > maxLinkLength) return null;
  const data = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const url = snapshotUrl(location, routes.sharedShelf, `1${compress ? 'z' : ''}.${data}`);
  return url.href.length <= maxLinkLength ? url.href : null;
}

export async function readShelfLink(payload: string | null): Promise<SharedItem[] | null> {
  if (!payload || payload.length > maxLinkLength || !/^1z?\.[\w-]+$/.test(payload)) return null;
  try {
    const [version, data] = payload.split('.');
    const raw = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
    let stream = new Blob([bytes]).stream();
    if (version === '1z') stream = stream.pipeThrough(new DecompressionStream('deflate'));
    // Bound the expanded data before parsing an untrusted link.
    let length = 0;
    const limited = stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        length += chunk.length;
        if (length > maxBytes) throw new Error('Shelf is too large.');
        controller.enqueue(chunk);
      },
    }));
    const json = new TextDecoder('utf-8', { fatal: true }).decode(await new Response(limited).arrayBuffer());
    return parseRows(JSON.parse(json));
  } catch {
    return null;
  }
}
