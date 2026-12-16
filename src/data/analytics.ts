import { app } from './firebase.ts';

let analyticsReady: ReturnType<typeof initializeAnalytics> | undefined;

async function initializeAnalytics() {
  if (!app || (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true')) return null;
  const { getAnalytics, isSupported, logEvent } = await import('firebase/analytics');
  if (!(await isSupported())) return null;
  const analytics = getAnalytics(app);
  return (name: string, parameters: Record<string, string | number>) => logEvent(analytics, name, parameters);
}

function getAnalyticsTracker() {
  analyticsReady ??= initializeAnalytics().catch((error) => {
    console.warn('Could not initialize Firebase Analytics.', error);
    return null;
  });
  return analyticsReady;
}

export function startAnalytics() {
  void getAnalyticsTracker();
}

export function trackReadingEvent(name: string, parameters: Record<string, string | number>) {
  getAnalyticsTracker().then((track) => track?.(name, parameters)).catch((error) => {
    console.warn('Could not record the reading timer event.', error);
  });
}
