export const ornamentNames = {
  orb: 'Brass orb',
  vase: 'Oat vase',
  plant: 'Potted ivy',
  clock: 'Mantel clock',
  candle: 'Candle',
  cat: 'Sleeping cat',
};

export type OrnamentKind = keyof typeof ornamentNames;
export type OrnamentAction = 'add' | 'edit' | 'remove';
export type Shelf = 'tbr' | 'read';
export interface Ornament {
  id: string;
  kind: OrnamentKind;
  shelf: Shelf;
}

// A slash keeps ornament IDs distinct from both imported and Firestore book IDs.
export function isOrnament(value: unknown): value is Ornament {
  if (!value || typeof value !== 'object' || 'title' in value) return false;
  const { id, kind, shelf } = value as Partial<Ornament>;
  return typeof id === 'string' && /^ornament\/[\da-f-]{36}$/.test(id)
    && typeof kind === 'string' && Object.hasOwn(ornamentNames, kind)
    && (shelf === 'tbr' || shelf === 'read');
}

export function changeOrnament<T>(
  items: (T | Ornament)[], ornament: Ornament, action: OrnamentAction,
) {
  if (!isOrnament(ornament)) throw new Error('Invalid ornament.');
  const index = items.findIndex(item => isOrnament(item) && item.id === ornament.id);
  if (action === 'add') {
    if (index >= 0) throw new Error('This ornament is already on your shelf.');
    items.push(ornament);
    return;
  }
  const current = items[index];
  if (!isOrnament(current)) throw new Error('This ornament is no longer on your shelf.');
  if (action === 'edit' && current.shelf === ornament.shelf) {
    items[index] = ornament;
  } else {
    items.splice(index, 1);
    if (action === 'edit') items.push(ornament);
  }
}
