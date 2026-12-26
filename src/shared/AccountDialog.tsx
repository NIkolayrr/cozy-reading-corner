import { FirebaseError } from 'firebase/app';
import { browserPopupRedirectResolver, getAdditionalUserInfo, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { useState } from 'react';
import { trackEvent } from '../data/analytics.ts';
import { auth } from '../data/firebase.ts';
import { Dialog } from './Dialog.tsx';
import { useAccount } from './useLibrary.ts';

function authMessage(error: unknown) {
  const code = error instanceof FirebaseError ? error.code : '';
  switch (code) {
    case 'auth/too-many-requests': return 'Too many attempts. Please wait a few minutes.';
    case 'auth/popup-blocked': return 'Allow pop-ups to sign in with Google.';
    case 'auth/popup-closed-by-user': case 'auth/cancelled-popup-request': return '';
    case 'auth/unauthorized-domain': case 'auth/operation-not-allowed': case 'auth/configuration-not-found':
      return 'Google sign-in is unavailable right now. Please try again later.';
    default: return 'Couldn’t reach your account. Check your connection and try again.';
  }
}

function AccountActions({ onDismiss }: { onDismiss: () => void }) {
  const { account } = useAccount();
  const { user } = account;
  const hasShelf = account.state === 'ready' && (account.items.length > 0 || account.challenge);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAccount() {
    if (!auth || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (user) {
        await signOut(auth);
        trackEvent({ name: 'logout', method: 'google' });
      } else {
        const result = await signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
        trackEvent({ name: getAdditionalUserInfo(result)?.isNewUser ? 'sign_up' : 'login', method: 'google' });
      }
    } catch (error) {
      const message = authMessage(error);
      trackEvent({ name: user ? 'sign_out_failed' : message ? 'sign_in_failed' : 'sign_in_cancelled' });
      setMessage(message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="library-dialog-heading">
      <h2 id="account-title">{user ? 'Your account' : 'Sign in'}</h2>
      <button className="library-button" onClick={onDismiss}>Close</button>
    </div>
    {user ? <>
      <p>{user.email ?? user.displayName}</p>
      <button className="library-button" disabled={busy} onClick={handleAccount}>Sign out</button>
    </> : <>
      <p>As a guest, you’ll lose your progress if you clear this browser’s data.</p>
      <p>Use Google to create an account or sign in and sync across devices.
        {hasShelf && <> Then choose <strong>Import shelf</strong> to keep your guest progress.</>}</p>
      <button className="library-button google-login" disabled={busy} onClick={handleAccount}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.61Z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.81 5.95-2.19l-2.91-2.26c-.81.54-1.84.86-3.04.86a5.4 5.4 0 0 1-5.06-3.73H.93V13A9 9 0 0 0 9 18Z" />
          <path fill="#FBBC05" d="M3.94 10.68a5.42 5.42 0 0 1 0-3.36V5H.93a9 9 0 0 0 0 8Z" />
          <path fill="#EA4335" d="M9 3.59c1.32 0 2.5.46 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .93 5l3.01 2.32A5.4 5.4 0 0 1 9 3.59Z" />
        </svg>
        Continue with Google
      </button>
    </>}
    {message && <p role="status">{message}</p>}
  </>;
}

export function AccountDialog({ open, onDismiss }: { open: boolean; onDismiss: () => void }) {
  return (
    <Dialog open={open} onDismiss={onDismiss} className="library-dialog account-dialog" aria-labelledby="account-title">
      <AccountActions onDismiss={onDismiss} />
    </Dialog>
  );
}
