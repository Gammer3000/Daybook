# Daybook changelog

## 1.3.0 (Phase 2: customizable Home) · 2026-12-02

Home is now a dashboard you can rearrange. **Nothing changes until you choose to edit it:** everyone, new and upgrading, starts on the **Classic** layout, which is the old Home pixel for pixel plus one small **Edit Home** link at the bottom. Tabs and navigation are unchanged.

### What's new
- **Edit Home** works like the iPhone Home Screen. To enter edit mode, long-press any widget, tap **Edit Home** at the bottom, or go to Settings › Appearance › **Home screen**. In edit mode:
  - **Rearrange:** drag a widget by its handle. A normal swipe still scrolls.
  - **Resize:** tap the size button to cycle S, M and L.
  - **Customize:** the gear opens that widget's settings.
  - **Hide:** the minus button hides a widget. Hidden widgets keep their settings and come back from **Add widget**.
  - **Accessible controls:** **Move up** and **Move down** are in each widget's settings, and the arrow keys work on the handle.
- **Undo:** every change saves instantly, and **Undo** at the top reverses the most recent changes, one at a time, up to 40.
- **11 widgets:** greeting (optional live clock), progress ring, habits, tasks (count, all or due-today), task progress, task summary, water, reminders, quote, **countdown** (new) and **Coming up**. Coming up shows the next 3–14 days of task deadlines, countdowns and today's reminders. Widgets show your real data; checking a habit or task in a widget is the same as checking it in its tab.
- **Countdowns:** set a title, date, optional time and color. They count correctly across daylight-saving changes.
- **5 built-in layouts:**

  | Layout | Focus |
  | --- | --- |
  | Classic | The original Home |
  | Today | Today's tasks |
  | Focus day | Large clock, 8 tasks |
  | Wellness | Water, routines, quote |
  | Planner | 2 weeks ahead, 2 countdowns |

  Make as many layouts as you like: start from a copy or any built-in, then rename, duplicate, switch, **Reset** to its original, or **Restore the Classic layout** (it is recreated even if deleted).
- **Accident protection:**
  - Deleting a layout takes two taps and can be undone.
  - The last layout can't be deleted.
  - Hiding a widget never deletes its settings.
  - Restoring a backup made before 1.3 keeps your current layouts and countdowns.
- **Appearance:** respects theme, dark mode, colors, fonts, density and the motion setting. Full motion slides widgets into place; Reduced and Off snap them.

### How it's stored
- Layouts and countdowns are records (`layout:…`, `countdown:…`) in the same `daybook3` store, included in exports, backups and restores.
- Widgets only point at data by id and never copy it.
- Damaged layout or countdown entries, such as from a hand-edited file, are repaired on load instead of stopping Daybook from starting.
- Widget kinds from a future version are kept, not dropped.

### Fixed during testing
- **Drag never dropped:** the drag code's `endDrag` had the same name as the list-reorder `endDrag` in `events.js`, which loads later and silently replaced it. It was renamed, and a test now fails if any two scripts declare the same function name.
- **Start-up failure on damaged layouts:** a fast-start copy with a layout missing its widget list made start-up fail. Start-up now repairs it (see above).

### Files changed
- **New:** `js/dash.js` (widgets, layouts, edit mode, Undo, countdowns).
- **App code:**
  - `js/store.js`: layout and countdown record types.
  - `js/data.js`: dashboard set-up on load.
  - `js/render.js`: Home renders the dashboard.
  - `js/events.js`, `js/sheets.js`: the Home screen row.
  - `js/reminders.js`: restores keep layouts.
  - `css/app.css`, `js/core.js`, `sw.js`, `index.html`: versions and the new script.
- **New tests:** `tests/test_dashboard.py` (75 checks) and `tests/test_rollback.py` (16 checks).
- **Updated tests:** `tests/test_migration.py` (forward compatibility now uses truly unknown types, plus a damaged-data section) and `tests/pixel_compare.py` (waits for Chrome's scroll restoration before resetting the scroll, which made the comparison flaky).

### Upgrade and rollback sequence (tested on a copy of real data, never your own)
1.2.0 → 1.2.1 → 1.3 (create 2 layouts and a countdown) → **roll back to 1.2.1** (add a task, complete one, rename a habit, add water) → 1.3 again. Results:
- 1.2.1 left the dashboard records untouched.
- Back on 1.3, the layouts, edits, countdown and active layout returned exactly as they were.
- Every change made while rolled back was kept, with no tasks or habits lost or duplicated and no errors.

### Tests (bash tests/run_all.sh): all passed

| Suite | Result |
| --- | --- |
| core | 46/46 |
| appearance | 89/89 |
| touch | 21/21 |
| gestures | 3/3 |
| selection | 37/37 |
| migration | 110/110 |
| dashboard (new) | 75/75 |
| upgrade/rollback sequence (new) | 16/16 |
| service worker update from 1.1.2 | 9/9 |
| service worker update from live 1.2.1 | 9/9 |
| pixel comparison with 1.1.2 | 33/33 identical or intended |
| reminder server | 18/18 |
| app → server integration | 1/1 |

### Known limitations
- **Not tested on Safari, WebKit or an installed Home Screen copy.** All tests run in Chrome set up like an iPhone (390×844 touch screen, plus 320, 375 and 430 widths). Drag, long-press and scrolling need checking on your iPhone (list below).
- **Long-press vs iOS:** on iOS a long-press can also trigger text selection or a callout. Interface text can't be selected, which should prevent this, but it is unverified on a real iPhone.
- **Chrome reload quirk:** after reloading on a non-Home tab in desktop Chrome, scroll restoration can land at a different spot than in 1.2. Opening the app normally and tapping tabs are unaffected.
- **Rollback limits:**
  - While rolled back to 1.2.1, Home shows the old fixed layout, and backups or exports made there don't include layouts. Your layouts stay saved and come back on 1.3.
  - Rolling back to **1.2.0** (not 1.2.1) would delete them. Use the `rollback-v1.2.1` branch.
- **Not in this release:** Goals, Focus and Events widgets wait for those features, and Weather is deferred.

### Check on your iPhone
1. Open Daybook and confirm Home looks exactly as before, with **Edit Home** at the bottom.
2. Long-press a widget: edit mode should open with no text selection or callout.
3. Drag a widget by its handle (⠿) past the bottom of the screen: the page should auto-scroll and the widget should drop where the blue bar shows.
4. In edit mode, swipe on a widget's body: the page should scroll and nothing should move.
5. Resize, hide and Undo a few times, then close Daybook fully, reopen it and confirm the changes stuck.
6. Try the Planner layout, add a countdown, then **Restore the Classic layout**.
7. Turn on airplane mode and reopen Daybook: Home should load on your layout.
8. Try dark mode, Large text and Reduce Motion (iOS setting) in edit mode.

### Rollback
If something goes wrong, redeploy branch `rollback-v1.2.1`. Your data, including layouts, is kept.

## 1.2.1 (compatibility and rollback release) · 2026-12-02

No visible changes. This release makes it safe to roll back from 1.3 (the dashboard) and fixes how updates arrive on installed copies.

### Changes
- **Keeps data from newer versions.** Records of a type this version doesn't know (1.3's dashboard layouts and countdowns, and future types) are never rebuilt, marked deleted or "repaired". On 1.2.0, a single edit marked them deleted. A control run on the live 1.2.0 confirmed this, and the same run on 1.2.1 keeps them.
- **No crash on unknown linked records.** An unknown record with a parent link made 1.2.0's start-up repair fail and fall back to old storage. 1.2.1 skips types it doesn't know.
- **Reserved names for newer data.** `layouts`, `countdowns`, `goals`, `events` and similar names from a newer version's fast-start copy are not copied into `meta.top`, so a rollback can't leave stale duplicates behind.
- **Reliable updates for installed copies.** CSS and JS links now carry the version (`?v=1.2.1`), and the service worker fetches with `cache: 'reload'` when it installs. Before this, an installed 1.2.0 could keep serving old scripts after an update. The new update-from-live test caught it before deploy.

### Files changed
- `js/store.js`, `js/core.js` (version), `index.html` (versioned links), `sw.js` (`APP` constant, versioned URLs, cache-bypassing install).
- `tests/test_migration.py` (+6 forward-compatibility checks), `tests/test_sw_update.py` (version agreement check; works from any older build), `tests/test_appearance.py` (reads the version from the code), `tests/run_all.sh` (also tests updating from the deployed release).

### Tests (bash tests/run_all.sh): all passed

| Suite | Result |
| --- | --- |
| core | 46/46 |
| appearance | 89/89 |
| touch | 21/21 |
| gestures | 3/3 |
| selection | 37/37 |
| migration (incl. 6 new forward-compatibility checks) | 104/104 |
| service worker update from 1.1.2 | 9/9 |
| service worker update from live 1.2.0 | 9/9 |
| pixel comparison with 1.1.2 | 33/33 identical or intended |
| reminder server | 18/18 |
| app → server integration | 1/1 |

### Release rule from now on
Bump the version in three places: `APP_VERSION` in `js/core.js`, `APP` in `sw.js`, and every `?v=` in `index.html`. The update test fails if they disagree.

### Known limitations
- Same as 1.2.0: tests run in Chrome set up like an iPhone, not Safari or an installed Home Screen copy.

### Rollback
The rollback point for 1.3 is branch `rollback-v1.2.1`.

## 1.2.0 (Phase 1: Foundation) · 2026-12-02

Nothing about how Daybook looks or behaves changes in this release, except one new row in Settings › Backup. Underneath, the data store, the file layout and the safety net are new.

### What changed for you
- **History is kept forever.** 1.1.2 deleted per-habit detail after 120 days and whole days, including water, after 400 days. That pruning is gone. (Daybook is new, so no history was old enough to have been removed.)
- **Automatic backups:**
  - **Daily backups:** one copy each day, the newest 7 kept.
  - **Your original:** a copy of your data from before this upgrade, kept until you erase everything.
  - **New row:** Settings › Backup › **Restore an automatic backup** lists them. Restoring first saves a copy of what it replaces.
- **Safe start:** if Daybook ever fails to start, it shows a recovery screen with **Export my data** and **Restore a backup file** instead of a blank page.

### Data migration (runs once, automatically)
1. Daybook reads your saved data the same way 1.1.2 did: the IndexedDB copy, unless the localStorage copy is newer.
2. It saves that original untouched as backup `pre-v3`. If the other copy differs, that is saved too, as `pre-v3-other`.
3. It writes everything into the new IndexedDB database `daybook3` in one transaction.
4. It reads everything back and rebuilds the app data. It must match field for field.
5. It does a dry-run restore of `pre-v3`. It must match too.
6. Only then does it switch over by writing `schema = 3`.

**If any step fails:**
- The half-written data is cleared.
- Daybook keeps working, but saves only to separate fallback copies, so both original copies stay untouched.
- It retries on the next launch, migrating the newest data and backing up the original and the fallback copy.

**After the switch-over:**
- The old `daybook` IndexedDB database is never written again.
- The localStorage key `daybook-pwa-v1` becomes the fast-start copy. Rolling the code back to 1.1.2 would still find your latest data there.

**New database `daybook3`:**

| Store | Key | Indexes | Holds |
| --- | --- | --- | --- |
| `records` | `<type>:<id>` | `type`, `parentId`, `deletedAt`, `savedAt` | habits, tasks, notes, folders, task lists, reminders |
| `days` | `YYYY-MM-DD` | none | one entry per day (habits done with times, counts, water), kept forever |
| `meta` | key | none | `schema`, `settings`, `top` (other fields), `migration` report, `savedAt`, `repairs`, `errors` |
| `backups` | id | `created` | `pre-v3`, `pre-v3-other`, `pre-v3-fallback`, `auto-<date>` (7), `pre-restore-*` (5), all in the Export file format |
| `files` | id | none | empty until images arrive (Phase 6) |

**Record fields:**
- `id`, `type` and `order` are required.
- `parentId`: a folder for notes, a list for tasks.
- `deletedAt`: when it was deleted.
- `links`: reserved.
- `savedAt`: when it was last written.
- `data`: your original item, unchanged, with any unknown fields kept.

**Folders and task categories** became records with ids. Folders you can't see, which notes pointed at, became hidden folders, so the screen is unchanged.

**Rules for saving and repairs:**
- **One transaction:** every save writes only what changed, all in one transaction.
- **Blocked:** structurally broken records (no id, type or order, or no data).
- **Flagged, never dropped:** missing fields, such as a habit with no name.
- **Deletes:** deleted items get `deletedAt` and are kept; Undo clears it. No Recently Deleted screen yet, so there's no time limit.
- **Broken links:** a link to a missing folder or list is repaired at start-up (moved to the first folder) and logged.
- **Erase all Daybook data:** removes everything, including backups and the old copy. Undo still works in that session.

### Code layout
The 169 KB `index.html` is split into `css/app.css` and 11 ordered plain scripts in `js/`:

| File | Contents |
| --- | --- |
| `core.js` | helpers |
| `data.js` | starter data and migrate |
| `store.js` | new storage, replacing `persist.js` |
| `logic.js` | habits, streaks, water |
| `render.js` | the screens |
| `look.js` | appearance |
| `drop.js` | the pixel water drop |
| `sheets.js` | the bottom sheets |
| `reminders.js` | reminders plus backup export/import |
| `events.js` | tap and typing handlers |
| `boot.js` | start-up and safe start |

The code moved over verbatim; the scripts share one scope. There is no framework and no build step.

### Files changed
- **Changed:** `index.html`, `sw.js` (v1.2.0, caches the new files).
- **New:** `css/app.css`, all of `js/` (`persist.js` replaced by `store.js`), `tests/`, `CHANGELOG.md`.
- **Unchanged:** `push-server.js`, manifests, icons.

### Tests (bash tests/run_all.sh): all passed

| Suite | Result |
| --- | --- |
| core | 46/46 |
| appearance | 89/89 |
| touch | 21/21 |
| gestures | 3/3 |
| selection | 37/37 |
| migration (1.0, 1.1, 1.1.2, large, unusual, oldest-shape, failures, backups, restore, safe start) | 98/98 |
| service worker update + offline | 8/8 |
| pixel comparison with 1.1.2 (33 screens) | 32 identical, 1 intended (the new Backup row) |
| reminder server | 18/18 |
| app → server integration | 1/1 |

**Highlights from the migration suite:**
- Every fixture migrated with no value lost or changed: the large one has 1,200 days, 2,500 tasks and 1,500 notes, and the unusual one has 25 kinds of odd data.
- The pre-upgrade backup equals the original exactly.
- The old database stays untouched, even after edits and even in fallback mode.
- Export → import is identical.
- 1.0, 1.1 and 1.1.2 export files restore losslessly.
- A simulated disk-full failure and a corrupted read-back both caught, with no switch-over.
- With a 4× slower CPU on the large data set: saving an edit takes about 0.14 s and reopening about 1.4 s.

### Known limitations
- Tests run in Chrome set up like an iPhone. Safari/WebKit and an installed Home Screen copy were **not** tested; the WebKit test engine couldn't be downloaded here.
- Deleted items are kept with no time limit until the Recently Deleted screen ships (Phase 6). They use a little storage.
- Each Home Screen copy still has its own storage (an iOS rule). Automatic backups live inside that copy, so keep exporting a file now and then.
- A git tag couldn't be pushed (the network proxy refused it). The rollback point is the branch `rollback-v1.1.2` (commit `f01fc28`).

### Check on your iPhone (about 3 minutes)
1. Open Daybook from the Home Screen while online, close it, and open it again. Settings should show **Daybook 1.2.0** at the bottom.
2. Your habits, today's checks, water, tasks, notes (with folders), reminders, theme and saved themes should all be exactly as before.
3. Settings › Backup › **Restore an automatic backup** should list "Before the 1.2 upgrade" and today's daily backup. Don't restore unless you want to.
4. Check a habit, close Daybook fully, reopen: still checked.
5. Turn on Airplane Mode, reopen Daybook: it should load with your data.
6. Export a backup file (Settings › Backup › Export) and keep it in Files.

### Rollback
Deploy commit `f01fc28` (branch `rollback-v1.1.2`). Your data stays safe: 1.1.2 reads the fast-start copy in `daybook-pwa-v1`, and the `daybook3` database and its backups are left in place.

## 1.1.2 · 2026-12-02
Text selection only where it belongs (interface text can't be highlighted; notes and fields can).

## 1.1.1 · 2026-12-02
No double-tap zoom (`touch-action: manipulation`); pinch-zoom kept.

## 1.1.0 · 2026-12-02
Appearance settings, 6 themes and saved themes, typography, animations and motion levels, the pixel water drop, themed Home Screen icons.

## 1.0.0 · 2026-12-02
First release: Home, Habits, Tasks, Notes, water, reminders, backup, offline.
