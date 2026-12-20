import { useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { trackEvent } from '../data/analytics.ts';
import { auth, openDatabase } from '../data/firebase.ts';
import { localLibrary } from '../data/localLibrary.ts';
import { AccountContext, type Account } from './useLibrary.ts';
import { AccountDialog } from './AccountDialog.tsx';

let database: ReturnType<typeof openDatabase> | undefined;

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account>({ state: 'loading', user: null });
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    function openGuestShelf() {
      const library = localLibrary();
      return library.observe(
        data => setAccount({ state: 'ready', user: null, library, ...data }),
        () => setAccount({ state: 'storage-error', user: null }),
      );
    }

    const session = auth;
    if (!session) return openGuestShelf();
    let disconnect: (() => void) | undefined;
    const unsubscribe = onAuthStateChanged(session, (user) => {
      disconnect?.();
      setOpen(false);
      if (!user) {
        disconnect = openGuestShelf();
        return;
      }

      setAccount({ state: 'syncing', user });
      let active = true;
      let stop: (() => void) | undefined;
      function fail() {
        if (!active || !user) return;
        disconnect?.();
        setAccount({ state: 'error', user });
      }
      const timeout = window.setTimeout(fail, 15000);
      disconnect = () => { active = false; clearTimeout(timeout); stop?.(); };
      database ??= openDatabase().catch((error) => { database = undefined; throw error; });
      Promise.all([database, import('../data/cloudLibrary.ts'), user.getIdTokenResult()]).then(([db, { cloudLibrary }, token]) => {
        if (!active) return;
        // A browser may still hold a session from a previously enabled provider.
        if (token.signInProvider !== 'google.com') return signOut(session);
        const library = cloudLibrary(db, user.uid);
        stop = library.observe((data) => {
          if (!active) return;
          clearTimeout(timeout);
          setAccount({ state: 'ready', user, library, ...data });
        }, fail);
      }).catch(fail);
    });
    return () => { unsubscribe(); disconnect?.(); };
  }, [attempt]);

  function openAccount() {
    trackEvent({ name: 'account_opened' });
    setOpen(true);
  }

  return (
    <AccountContext.Provider value={{ account, openAccount, retry: () => setAttempt((n) => n + 1) }}>
      {children}
      <AccountDialog open={open} onDismiss={() => setOpen(false)} />
    </AccountContext.Provider>
  );
}
