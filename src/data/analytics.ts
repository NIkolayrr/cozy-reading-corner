const firebaseConfig = {
  authDomain: "cozy-reading-corner.firebaseapp.com",
  projectId: "cozy-reading-corner",
  storageBucket: "cozy-reading-corner.firebasestorage.app",
  messagingSenderId: "283324335948",
  appId: "1:283324335948:web:07818695c42c65d98371e9",
  measurementId: "G-73XZ7WLWSX",
};

let analyticsReady: ReturnType<typeof initializeAnalytics> | undefined;

async function initializeAnalytics() {
  const apiKey: string | undefined = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  if (!apiKey) return null;

  const [{ initializeApp }, { getAnalytics, isSupported, logEvent }] = await Promise.all([
    import('firebase/app'),
    import('firebase/analytics'),
  ]);
  if (!(await isSupported())) return null;
  const analytics = getAnalytics(initializeApp({ ...firebaseConfig, apiKey }));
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
