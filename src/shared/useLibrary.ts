import { createContext, useContext } from 'react';
import type { User } from 'firebase/auth';
import type { CloudLibrary } from '../data/cloudLibrary.ts';
import type { Library, ShelfData } from '../data/library.ts';

export type Account =
  | { state: 'loading' | 'storage-error'; user: null }
  | { state: 'syncing' | 'error'; user: User }
  | ({ state: 'ready'; user: null; library: Library } & ShelfData)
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
