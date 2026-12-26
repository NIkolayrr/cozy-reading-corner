import { useState } from 'react';
import { statuses } from '../data/library.ts';
import { ornamentNames, type Ornament, type OrnamentKind, type Shelf } from '../data/ornaments.ts';
import { Dialog } from '../shared/Dialog.tsx';
import { useLibrary } from '../shared/useLibrary.ts';

type Props = {
  selection: 'new' | Ornament | null;
  onDismiss: () => void;
  onSaved: (ornament: Ornament, removed: boolean) => void;
  returnFocus: () => HTMLElement | null;
};

export function OrnamentArt({ kind }: { kind: OrnamentKind }) {
  return <span aria-hidden="true" className="ornament-art" data-kind={kind} />;
}

function OrnamentForm({ ornament, onDismiss, onSaved }: Pick<Props, 'onDismiss' | 'onSaved'> & { ornament?: Ornament }) {
  const { library } = useLibrary();
  const [kind, setKind] = useState<OrnamentKind>(ornament?.kind ?? 'orb');
  const [shelf, setShelf] = useState<Shelf>(ornament?.shelf ?? 'tbr');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(remove = false) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const item = remove && ornament ? ornament : { id: ornament?.id ?? `ornament/${crypto.randomUUID()}`, kind, shelf };
      await library.changeOrnament(item, remove ? 'remove' : ornament ? 'edit' : 'add');
      onSaved(item, remove);
    } catch {
      setError('Couldn’t save your ornament. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="library-dialog-heading">
        <h2 id="ornament-title">{ornament ? 'Edit ornament' : 'Add an ornament'}</h2>
        <button className="library-button" type="button" onClick={onDismiss}>Close</button>
      </div>
      <form className="ornament-form" onSubmit={event => { event.preventDefault(); void save(); }}>
        <fieldset className="ornament-choices" aria-label="Ornament" disabled={saving}>
          {(Object.keys(ornamentNames) as OrnamentKind[]).map(option => (
            <label key={option}>
              <input type="radio" name="ornament" value={option} checked={kind === option} onChange={() => setKind(option)} />
              <span className="ornament-preview"><OrnamentArt kind={option} /></span>
              {ornamentNames[option]}
            </label>
          ))}
        </fieldset>
        <fieldset className="ornament-destination" disabled={saving}>
          <legend>Place on</legend>
          {(['tbr', 'read'] as const).map(row => (
            <label key={row}>
              <input type="radio" name="shelf" value={row} checked={shelf === row} onChange={() => setShelf(row)} />
              {statuses[row]}
            </label>
          ))}
        </fieldset>
        {error && <p className="library-feedback" role="alert">{error}</p>}
        <div className="library-form-actions">
          {ornament && <button className="library-button" type="button" disabled={saving} onClick={() => save(true)}>Remove</button>}
          <button className="library-button library-button-primary" type="submit" disabled={saving}>
            {saving ? 'Saving…' : ornament ? 'Save changes' : 'Add to shelf'}
          </button>
        </div>
      </form>
    </>
  );
}

export function OrnamentDialog({ selection, onDismiss, onSaved, returnFocus }: Props) {
  return (
    <Dialog open={!!selection} className="library-dialog ornament-dialog" aria-labelledby="ornament-title"
      onDismiss={onDismiss} returnFocus={returnFocus} focusOnOpen="input:checked">
      <OrnamentForm ornament={selection && selection !== 'new' ? selection : undefined} onDismiss={onDismiss} onSaved={onSaved} />
    </Dialog>
  );
}
