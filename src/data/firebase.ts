import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth,
} from 'firebase/auth';

const emulate = import.meta.env.VITE_FIREBASE_EMULATORS === 'true'
  && ['localhost', '127.0.0.1'].includes(location.hostname);
const apiKey = emulate ? 'test-firebase-browser-key' : import.meta.env.VITE_FIREBASE_API_KEY?.trim();

const firebaseConfig = {
  authDomain: "cozy-reading-corner.firebaseapp.com",
  projectId: emulate ? "demo-cozy-reading-corner" : "cozy-reading-corner",
  storageBucket: "cozy-reading-corner.firebasestorage.app",
  messagingSenderId: "283324335948",
  appId: "1:283324335948:web:07818695c42c65d98371e9",
  measurementId: "G-73XZ7WLWSX",
};

export const app = apiKey ? initializeApp({ ...firebaseConfig, apiKey }) : null;
// Restore existing accounts locally. Load the Google popup transport only on sign-in.
export const auth = app && initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
if (auth && emulate) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });

export async function openDatabase() {
  if (!app) throw new Error('Firebase is not configured.');
  const { getFirestore, connectFirestoreEmulator } = await import('firebase/firestore');
  const db = getFirestore(app);
  if (emulate) connectFirestoreEmulator(db, '127.0.0.1', 8085);
  return db;
}
