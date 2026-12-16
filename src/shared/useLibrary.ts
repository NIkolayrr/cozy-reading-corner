import { createContext, useContext } from 'react';
import type { User } from 'firebase/auth';
import type { CloudLibrary, ShelfData } from '../data/cloudLibrary.ts';

export type Account =
  | { state: 'loading' | 'guest' | 'unconfigured'; user: null }
  | { state: 'syncing' | 'error'; user: User }
  | ({ state: 'ready'; user: User; library: CloudLibrary } & ShelfData);

export const AccountContext = createContext<{
  account: Account;
  openAccount: () => void;
  retry: () => void;
} | null>(null);

export function useAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error('Missing account provider.');
  return context;
}

export function useLibrary() {
  const { account } = useAccount();
  if (account.state !== 'ready') throw new Error('The bookshelf is not ready.');
  return account;
}
