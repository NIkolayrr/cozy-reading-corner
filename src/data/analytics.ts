import { app, auth } from './firebase.ts';
import { routes } from '../routes.ts';
import type { Mood } from '../room/timer.ts';
import type { Genre, ReadingStatus } from './library.ts';

// Only categorical values and timer durations belong here. Never pass a book, query, URL or user.
export type UsageEvent =
  | { name: 'page_view' | 'account_opened' | 'sign_in_cancelled' | 'sign_in_failed' | 'sign_out_failed'
    | 'shelf_imported' | 'shelf_import_failed' | 'shelf_import_deferred'
    | 'book_add_opened' | 'book_opened' | 'book_picked' | 'shelf_reordered'
    | 'book_finished' | 'rating_set' | 'rating_cleared' | 'favorite_added' | 'favorite_removed'
    | 'catalog_searched' | 'author_suggestions_requested' | 'recommendations_requested' | 'catalog_failed'
    | 'wishlist_share_opened' | 'wishlist_previewed' | 'wishlist_share_failed'
    | 'amazon_link_clicked' | 'open_library_link_clicked'
    | 'challenge_drawn' | 'challenge_kept' | 'challenge_cleared'
    | 'reading_book_selected' | 'reading_book_cleared' | 'theme_removed' }
  | { name: 'sign_up' | 'login' | 'logout'; method: 'google' }
  | { name: 'book_added'; destination: 'tbr' | 'wishlist'; source: 'manual' | 'catalog' | 'recommendation' }
  | { name: 'book_moved'; destination: 'tbr' | 'wishlist' }
  | { name: 'book_removed'; source: 'wishlist' }
  | { name: 'reading_progress_saved'; source: 'timer' | 'shelf' }
  | { name: 'reading_status_changed'; status: ReadingStatus }
  | { name: 'genre_changed'; genre: Genre | 'automatic' }
  | { name: 'theme_changed'; genre: Genre }
  | { name: 'shelf_view_changed'; view: 'all' | 'favorites' | 'wishlist' | 'for-you' }
  | { name: 'share'; content_type: 'wishlist'; method: 'copy' | 'native' }
  | { name: 'reading_mood_changed'; mood: Mood }
  | { name: 'background_motion_changed'; motion: 'paused' | 'playing' }
  | { name: 'reading_timer_started' | 'reading_timer_completed' | 'reading_timer_ended'
    | 'reading_timer_paused' | 'reading_timer_resumed'; mood: Mood; duration_minutes: number };

let analyticsReady: ReturnType<typeof loadAnalytics> | undefined;
let pageLocation: string | null = null;

async function loadAnalytics() {
  if (!app || (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true')) return null;
  const { initializeAnalytics, isSupported, logEvent, setAnalyticsCollectionEnabled } = await import('firebase/analytics');
  if (!(await isSupported())) return null;
  const analytics = initializeAnalytics(app, { config: {
    send_page_view: false, page_location: location.origin + location.pathname,
    allow_google_signals: false, allow_ad_personalization_signals: false,
  } });
  return {
    setEnabled: (enabled: boolean) => setAnalyticsCollectionEnabled(analytics, enabled),
    track: (name: string, parameters: Record<string, string | number>) => logEvent(analytics, name, parameters),
  };
}

// Only report the two app routes. Gift links contain shared titles and book links have private IDs.
export function trackPage(pathname: string) {
  const next = pathname === routes.room || pathname === routes.bookshelf
    ? location.origin + location.pathname + '#' + pathname : null;
  if (next === pageLocation) return;
  pageLocation = next;
  if (next) analyticsReady ??= loadAnalytics().catch(error => {
    console.warn('Could not initialize Firebase Analytics.', error);
    return null;
  });
  void analyticsReady?.then(tracker => tracker?.setEnabled(!!pageLocation));
  if (next) trackEvent({ name: 'page_view' });
}

export function trackEvent({ name, ...details }: UsageEvent) {
  if (!pageLocation) return;
  const parameters = {
    ...details, page_location: pageLocation,
    reader_mode: auth?.currentUser || name === 'logout' ? 'account' : 'guest',
  };
  void analyticsReady?.then(tracker => {
    if (pageLocation) tracker?.track(name, parameters);
  }).catch(error => console.warn('Could not record usage event.', error));
}
