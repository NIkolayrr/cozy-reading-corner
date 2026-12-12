import { useSyncExternalStore } from 'react';
import { library, libraryKey } from '../data/library.ts';

function subscribe(listener: () => void) {
  const unsubscribe = library.subscribe(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === libraryKey || event.key === null) listener();
  }
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', listener);
  return () => {
    unsubscribe();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', listener);
  };
}

export function useLibrary() {
  return useSyncExternalStore(subscribe, library.getSnapshot);
}
