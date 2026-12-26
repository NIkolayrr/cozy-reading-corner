import { useRef, useState, type ReactNode } from 'react';
import { trackEvent } from '../data/analytics.ts';

type Props = {
  kind: 'wishlist' | 'bookshelf';
  link: string | null;
  text?: string;
  children?: ReactNode;
};

export function ShareActions({ kind, link, text, children }: Props) {
  const title = kind === 'wishlist' ? 'My book wishlist' : 'My bookshelf';
  const label = kind === 'wishlist' ? 'Wishlist' : 'Bookshelf';
  const content = link ?? text ?? '';
  const field = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      trackEvent({ name: 'share', content_type: kind, method: 'copy' });
      setMessage(link ? 'Link copied.' : label + ' copied.');
    } catch {
      if (kind === 'wishlist') trackEvent({ name: 'wishlist_share_failed' });
      field.current?.focus();
      field.current?.select();
      setMessage('Select Copy on your device to copy the highlighted text.');
    }
  }

  async function send() {
    try {
      await navigator.share(link ? { title, url: link } : { text: content });
      trackEvent({ name: 'share', content_type: kind, method: 'native' });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (kind === 'wishlist') trackEvent({ name: 'wishlist_share_failed' });
      setMessage('Sharing is unavailable. You can still copy your ' + kind + '.');
    }
  }

  return (
    <>
      {content && <textarea className="share-copy" ref={field} readOnly aria-label={label + (link ? ' link' : ' text')}
        value={content} rows={link ? 2 : 7} onFocus={event => event.currentTarget.select()} />}
      <div className="library-form-actions">
        {content && <button className="library-button library-button-primary" onClick={copy}>{link ? 'Copy link' : 'Copy list'}</button>}
        {content && typeof navigator.share === 'function' && <button className="library-button" onClick={send}>Send to friends</button>}
        {link && <a className="library-button" href={link} target="_blank" rel="noopener noreferrer"
          onClick={() => { if (kind === 'wishlist') trackEvent({ name: 'wishlist_previewed' }); }}>Preview</a>}
        {children}
      </div>
      <p className="library-feedback" role="status">{message}</p>
    </>
  );
}
