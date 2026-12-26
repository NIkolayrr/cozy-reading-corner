# Reading activity in Firebase Analytics

Each event includes `reader_mode` (`guest` or `account`) and a `page_location` for the Reading Room or My Bookshelf. The app excludes shared bookshelf and wishlist pages, book IDs, titles, authors, search text, page numbers, ratings, email addresses and account IDs from its event payloads.

## What to count

| Question | Events and interpretation |
| --- | --- |
| How many people create accounts? | `sign_up` counts newly created Google accounts. `login` counts returning Google sign-ins. Restoring a saved session fires neither event. |
| Do readers keep their guest progress? | Compare `shelf_imported`, `shelf_import_deferred` and `shelf_import_failed`. Each import counts once, regardless of shelf size. |
| Where do books come from? | Group `book_added` by `source` (manual, catalog or recommendation) and `destination` (TBR or wishlist). Imports and moves are separate. |
| How do books leave a list? | `book_moved` records the destination. `book_removed` records a confirmed wishlist deletion. The app only supports deletion from the wishlist. |
| How often do readers save progress? | Group `reading_progress_saved` by `source` (timer or shelf). `book_finished` covers the last page, the finish button and a manual change to Read. One save can trigger both events. |
| Do readers use themes? | `genre_changed` records a manual choice, including Automatic. `theme_changed` and `theme_removed` reflect changes to the visible shelf theme. The Reading Room uses `reading_mood_changed`. |
| How often do readers finish a timer? | Compare `reading_timer_started` with `reading_timer_completed` and `reading_timer_ended` (ended early). `duration_minutes` is the planned duration. |

## Other events

| Area | Events |
| --- | --- |
| Navigation and account | `page_view`, `account_opened`, `sign_in_cancelled`, `sign_in_failed`, `sign_out_failed`, `logout` |
| Bookshelf | `book_add_opened`, `book_opened`, `book_picked`, `shelf_view_changed`, `shelf_reordered`, `reading_status_changed`, `favorite_added`, `favorite_removed`, `rating_set`, `rating_cleared` |
| Discovery | `catalog_searched`, `author_suggestions_requested`, `recommendations_requested`, `catalog_failed`, `amazon_link_clicked`, `open_library_link_clicked` |
| Sharing | `share` groups successful copies and native shares by `content_type` (bookshelf or wishlist) and `method` (copy or native). Wishlist actions also include `wishlist_share_opened`, `wishlist_previewed` and `wishlist_share_failed`. |
| Challenges | `challenge_drawn`, `challenge_kept`, `challenge_cleared` |
| Reading Room | `reading_timer_paused`, `reading_timer_resumed`, `reading_book_selected`, `reading_book_cleared`, `background_motion_changed` |

The [event definitions](src/data/analytics.ts) list the permitted parameters. Browser tests use local Auth and Firestore emulators and stub Analytics network requests.
