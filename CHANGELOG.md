# Daybook changelog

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
