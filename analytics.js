const firebaseConfig = {
  apiKey: "AIzaSyA2FC49InBODVp2RkdnpCR3JT8agNc1Zc0",
  authDomain: "cozy-reading-corner.firebaseapp.com",
  projectId: "cozy-reading-corner",
  storageBucket: "cozy-reading-corner.firebasestorage.app",
  messagingSenderId: "283324335948",
  appId: "1:283324335948:web:07818695c42c65d98371e9",
  measurementId: "G-73XZ7WLWSX",
};

const analyticsReady = (async () => {
  const [{ initializeApp }, { getAnalytics, isSupported, logEvent }] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.5.0/firebase-analytics.js"),
  ]);

  if (!(await isSupported())) return null;

  const analytics = getAnalytics(initializeApp(firebaseConfig));
  return (name, parameters) => logEvent(analytics, name, parameters);
})().catch((error) => {
  console.warn("Could not initialize Firebase Analytics.", error);
  return null;
});

function trackReadingEvent(name, parameters) {
  analyticsReady.then((track) => track?.(name, parameters)).catch((error) => {
    console.warn("Could not record the reading timer event.", error);
  });
}
