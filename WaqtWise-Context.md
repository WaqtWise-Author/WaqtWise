# WaqtWise — Project Context

## Window buttons at the start (after 1.13.0)

The missed reminders open behind the splash. `WW.tellDimmed` (`dom.js`) counts no dialogs while the splash covers the page, and `hideSplash` calls it again. The main process also gives the buttons their color on every `show`: on Windows a color set while the window is hidden or coming up may not be painted (the owner saw bright buttons over a dark page; not reproduced on Linux).

## Statistics starts short (1.13.0)

The owner found every chart at once too much and chose 3 numbers and 4 charts from a proposal (29 December 2026). `DEFAULT_STATS_CHARTS` in `src/core/settings.js` (repeated in `src/renderer/stats.js`, a test compares them) is the default; a new chart is not added to it by itself. `shortStatsCharts` moves an untouched old full list to it once, marked by `settings.statsShort`.

## One daily copy, and starting again (1.12.0)

Asked for by the owner on 29 December 2026: no pile of old copies, a Delete beside Restore, and a way to begin the statistics again.

- `DAILY_KEEP` is 1. `dailyBackup` writes the new copy completely before the old one goes. Because there is only one, `keepDailyCopy` renames it to `before-damage-*` when the app has to start empty.
- `resetHistory` in `planner/history.js`: copy first (`before-reset`), then the ticks before the current Planning Day go and `statsHistory` becomes `{ through: yesterday, days: {}, since: today }`. Anything new that counts past days must respect `since` (`computeStats` takes it from `frozen`, `computeRoutineStats` as its last argument, the Daily View for "Not Done").
- `restoreBackup` keeps this computer's statistics only when both sides have the same `since`.

## Date fields and moving between the days (1.11.0)

- `src/renderer/date-picker.js` opens the app's own calendar (`.date-pop`, a `popover="manual"` in the top layer) for every `<input type="date">`, by one listener on the document; new date fields need nothing. The field stays the browser's own, and a chosen day arrives as `input` and `change`. `WW.calendarOpen()` keeps the page from being redrawn under it.
- `src/renderer/time-picker.js` (1.12.0): `WW.timePicker(value, onChange, { id, label })` is the only time field: a text field and the face of a clock (`.date-pop.time-pop`), the owner's choice from three drawings. Its `value` is always a real "HH:MM". `WW.placePop` places both boxes.
- `parts.nav` (`.day-nav` in `app.js`): the date, `‹ Today ›` and the seven days as one block, the owner's choice from drawings. It replaced `parts.weekStrip` and `parts.actions`.
- Sky: `--pill*` are the colors of the buttons that stand on the sky; at night (`data-sky='5'`) they are white.

## Light and dark with the sun (1.11.0)

Asked for by the owner on 29 December 2026: automatic (sunrise and sunset), as Windows, or by hand.

- `settings.theme` has a fourth value, `'sun'`; *Manual* in Settings is `'light'` or `'dark'`. The default stays `'system'`.
- `src/core/daylight.js` (`sunIsUp`) reads `sunrise` and `sunset`, which `prayer-adapter.js` now returns beside the five prayers. They are the sun's own: the Maghrib adjustment does not move them. Without a sunrise that day the answer is null and Windows decides.
- `service.themeNow()` gives light, dark or system for this moment: use it, not `settings.theme`, wherever something is drawn (title bar, boot arguments, reminder). In the page it is `WW.themeNow()`.
- `followDaylight` in `main.js` looks once a minute, after wake and unlock and when settings change; it recolors the title bar and sends `theme-changed`, and the page asks `getDaylight`.

## Full backup, plain checklist, empty title bar (1.10.0)

Asked for by the owner on 29 December 2026: they restored an automatic copy believing it was the file they had saved, and their sounds and pictures were not in the file. They chose the two-column checklist from three drawings.

- `src/main/zip.js` (small writer and reader, no library) and `src/main/backup-file.js` (`save`, `look`, `unpack`). Restoring has two steps over IPC: `import-data` chooses and checks a file and returns what is in it, `apply-import` replaces everything; the path stays in the main process. Format: `docs/DATA_FORMAT.md`.
- `service.importData(text, media)`: `media` is `{ sounds, pictures }` (sets of ids now in the app's folders) for a zip, or null for an older `.json`, which keeps this computer's sounds. The owner wants every setting back, so `startWithWindows` and `autoUpdateCheck` come from the backup too (they used to stay).
- Sound files are now kept and pruned like pictures (`pruneMedia` in `main.js`, `store.retainedMediaIds()`), so an automatic copy can bring a removed sound back.
- Free tasks: the page uses `title`, `notes` and `done` only; the other fields stay in the file. Scheduling a free task, `getFreeTaskCount` and `getFreeTaskForSchedule` are gone; `moveFreeTask` takes `beforeId`.
- `.titlebar` is an empty strip: it still moves the window and has the theme's color.

## Updates from inside the app (1.8.0)

Asked for by the owner on 29 December 2026, who chose a button plus an automatic daily check that is **off at first** (rather than on), to keep the privacy promise and the statement in the code signing policy ("unless specifically requested by the user").

- `src/main/updater.js` is a state machine around `electron-updater` and the only file allowed to use the network (`tests/docs.test.js`). Check, download and install are separate presses. `autoInstallOnAppQuit` is off. The library is loaded at the first check. Its persistent per-computer id (`x-user-staging-id`) is overwritten with zeros.
- `main.js` (`startUpdates`) asks one minute after the start and then hourly whether a day has passed; the last check is in `update.json`.
- `src/renderer/updates.js` draws the row in Settings. Release notes are turned into plain text.
- `package.json` `build.publish` makes electron-builder write `latest.yml` and `app-update.yml`; `release.yml` checks and uploads `latest.yml` and the blockmap. Releases up to 1.7.3 have no `latest.yml`, so a build that is newer than every published release reports *Could not check* until the first release with it is published.
- When signing is added, `latest.yml` must be written again after signing. Checklist item 60 needs Windows and two releases.

## Pomodoro removed (1.8.0)

The owner asked for it on 28 December 2026, to drop features that are not used. Its three source files (`src/core/pomodoro.js`, `src/main/planner/pomodoros.js`, `src/renderer/pomodoro.js`), its test file, page, top-bar chip, tray lines, alerts, Statistics card and background choice are gone. `nextPrayerAfter`, which the tray's Next Prayer line uses, moved to `src/main/planner/day-view.js`. Old data and exports still load: `REMOVED_STATS_CHARTS` in `src/core/settings.js` drops only the removed card, because one unknown id would otherwise reset the whole `statsCharts` choice (`tests/pomodoro-removed.test.js`). Pomodoro notes in sections 10 to 14 and in Appendix A are history.

## Desktop performance review on top of Calendar

See docs/Windows-Performance.ar.md for the measured scope, Windows checks and UI proposal. Run node tools/desktop-benchmark.js with an optional source directory for the previous version. No version or data schema bump. The proposed Daily View is a separate prototype.

## Monochrome tray icon (1.8.0)

The owner chose a ring in five parts (the five zones) with clock hands, white and black, in place of the one-colour W. Only the eight `src/main/tray-icon-white*.png` and `tray-icon-black*.png` files changed. Each size is drawn on its own pixel grid; the coloured icon keeps the W.

## Local update to 1.7.2 — Prayer Times & Zones

The menu opens a separate bilingual calendar page. Its year, month, week and custom ranges use getPrayerTrends independently of task history. Free Time requests task layouts on demand. The Statistics renderer passes includePrayerTrends=false while the service retains its original response for existing callers. Each page manages its own subset of statsCharts. Existing settings and stored data remain compatible. The historical notes below describe the previous snapshot.

### مراجعة التعديل

- تفتح صفحة مواقيت الصلاة والفترات السنة كاملة. تتبع المدينة وطريقة الحساب والتعديلات المحددة في الإعدادات. تستخدم المدن المدمجة ساعة الجهاز كما في العرض اليومي، أما المدينة المخصصة فتستخدم منطقتها الزمنية.
- كانت شاشة الإحصائيات تحسب جداول المهام لكل يوم مرة أخرى حتى لعرض وقت الصلاة. تطلب الشاشة الجديدة هذه الحسابات فقط عند اختيار الوقت الفارغ. يجمع التطبيق مهام كل فترة مرة واحدة لاستخدامها في رسوم الإنجاز والتأخير. حُددت ذاكرة التخزين المؤقت لمواقيت الصلاة بـ ١٦٠٠ يوم، وتُعاد حسابات الأيام الأقدم عند الحاجة.
- يعرض المنحنى آخر تاريخ على المحور، ويراعي متوسط العشاء عبور منتصف الليل. في العرض السنوي يمثل آخر جزء يومًا أو يومين فقط. للاطلاع على التوقيت اليومي اختر الشهر أو الأسبوع.
- حافظت الواجهة على الألوان ونمط البطاقات والاتجاه العربي. تعرض الصفحة المدينة بجوار الفترة، ولها زر إدارة مستقل. إذا كانت البطاقات مخفية في الإعدادات السابقة، يمكن إظهارها من زر الإدارة. أقترح لاحقًا إضافة مؤشر مشترك للرسمين لقراءة وقت الصلاة وطول الفترة في التاريخ نفسه، بعد مراجعة نموذج بصري.
- في تجربة محلية بتاريخ افتراضي ١٦ ديسمبر ٢٠٢٦ وخمس مهام يومية، انخفض وسيط زمن حساب إحصائيات السنة من ٨٠٫٨ إلى ١٢٫٣ مللي ثانية على ١١ تكرارًا بعد التهيئة. تطابقت بقية بيانات الإحصائيات. القياس خاص بالخدمة ولا يشمل الرسم أو تشغيل البرنامج.
- تم اختبار الخدمة في Node والواجهة في Chromium. لم تُختبر نسخة Windows المثبتة على جهاز فعلي. يظل حساب الوقت الفارغ لفترات طويلة مع عدد كبير من المهام المتكررة مرشحًا لقياس إضافي.

Source snapshot **WaqtWise 1.7.2** (`package.json`), prepared as the changed-files package `WaqtWise-1.7.2-changed-files.zip` (28 files, on top of the 1.7.1 package `WaqtWise-1.7.1-changed-files.zip` (24 files), itself on top of the 1.7.0 package `WaqtWise-1.7.0-changed-files.zip`, 45 files, itself made from the supplied 1.6.2 archive `WaqtWise.zip`, root `WaqtWise-main/`, no `.git`). Section 12 describes 1.7.0, section 13 describes 1.7.1 and section 14 describes 1.7.2; the sections before it describe the 1.6.2 baseline plus the small notes added here. The application is GPL-3.0-or-later. Paths are relative to the archive root directory. The implementation below is based on code and checked-in configuration. The complete archive path inventory is at the end.

## 1. Project overview

WaqtWise is a local Windows planner that uses the five daily Islamic prayer times to organize a day. It supports one-off and recurring scheduled tasks, flexible unscheduled tasks, interval routines, statistics, and task reminders delivered through Windows notifications or full-screen alerts. Users can choose a city, tune prayer calculations, and plan with fixed times or with starts relative to a prayer or another task. The desktop UI supports English and Arabic, including right-to-left layout. The archive also contains a separate bilingual documentation site.

## 2. Technology stack

| Area | Source-backed stack |
|---|---|
| Desktop and UI | Electron `^45.2.3` with handwritten HTML, CSS and browser JavaScript. Main, preload and core are CommonJS. Windows integration uses Electron rather than a separate service. |
| Prayer and location | `adhan ^4.4.3` calculates prayer times locally. `Intl` supplies timezone-sensitive formatting. Bundled city data and country lookup live under `src/core`. |
| Data and build | Node filesystem and versioned JSON, Electron Builder `^26.18.0`, NSIS Windows x64, committed `package-lock.json`. CI pins Node 22. |
| Fonts and test tooling | Fontsource Plus Jakarta Sans staged by `tools/copy-fonts.js`, bundled IBM Plex Sans Arabic, Node test runner, separate Playwright UI harness in CI, Python scripts for the site, world-city data, and screenshot tooling. |

## 3. System architecture

`src/main/main.js` is the package entry point. Electron acquires a single-instance lock before startup; subsequent launches route actions to the primary process. After readiness, it opens `FileStore` in Electron `userData`, constructs `PlannerService`, sets up background images, registers IPC, starts alert, reminder and routine facilities and initializes the tray and system wake hooks. A hidden login launch starts background work and defers constructing the main window until requested. The window can close to the tray. A startup data file that is inaccessible or written by a newer version can stop startup to preserve stored data.

The main renderer (`src/renderer/index.html`, `app.js` and view scripts) holds transient presentation state. `src/main/preload.js` exposes a narrow renderer bridge. The generic `svc` IPC handler checks the sender and delegates only allowlisted method names after `checkRequest`. Native dialogs, image operations, notifications and lifecycle events are separate. The alert page has its own isolated preload and renderer files. `src/main/recovery.js` diagnoses a blank, unready, crashed or hung renderer and coordinates refresh/recreation with guards against redundant recovery. Planner engines can continue independently of the main window.

`PlannerService` (`src/main/service.js`) owns in-memory normalized data and is usable without Electron, including with fixed time/provider dependencies and `MemoryStore`. It composes feature methods from `src/main/planner`. Mutations persist data then notify the main window and reschedule timers as appropriate. `src/core` holds validation, calendar and task expansion, statistics, and scheduling logic exercised directly by Node tests.

## 4. Repository map

| Path | Responsibilities |
|---|---|
| `src/core/time.js`, `zones.js`, `prayer-adapter.js`, `daylight.js`, `cities.js`, `world.js`, `world-cities.json` | Calendar keys, planning-day boundaries, prayer provider, built-in and bundled city data. |
| `src/core/tasks.js`, `recurrence.js`, `task-info.js`, `layout.js` | Task model, recurrence, occurrence expansion, details and time layout. |
| `src/core/reminder-engine.js`, `reminders.js`, `snooze.js`, `random-notes.js` | Reminder timing, lifecycle, normalization and note rotation. |
| `src/core/routines.js`, `routine-engine.js`, `routine-stats.js`, `free-tasks.js` | Supporting productivity models and state machines. |
| `src/core/custom-sounds.js` | The person's own alert sounds and each task's sound choice (1.7.0): constants, validation, sanitizing, `resolveAlertSound`. |
| `src/core/settings.js`, `data.js`, `limits.js`, `i18n*.js`, `stats.js`, `prayer-trends.js` | Data codecs, defaults, localization, bounds and derived historical views. |
| `src/main/planner` | (`custom-sounds.js`, 1.7.0: sound list and which sound an alert rings with.) Service methods for day view, form previews/edits, free tasks, routines, categories/settings, history, missed alerts, backgrounds, data transfer and undo. |
| `src/main` | Entry point, filesystem, IPC, recovery, tray, backgrounds, `sound-files.js` (the person's sound files, 1.7.0), toast and full-screen window controllers. |
| `src/renderer` | (`date-picker.js`, `time-picker.js`: the calendar and the clock of the date and time fields.) (`splash-boot.js`, 1.7.1: the splash's theme and language before the first frame.) Daily planner, form, settings, statistics, free tasks, routines, alert and city-picker views plus assets. |
| `tests`, `tools`, `.github/workflows` | Unit and service tests, frontend harness, generators, version tooling and CI/release/site automation. |
| `site`, `docs`, `build` | Static bilingual site and source guides, version/release notes, Windows installer configuration and icon. |

### Themes (1.9.0)

- `settings.look` (`LOOKS` in `src/core/looks.js`) is the theme; `settings.theme` stays light / dark / system / sun. `breeze` is the original look: it has no file of its own and no attribute on the page. Any other look sets `:root[data-look='<id>']` and brings `src/renderer/look-<id>.css` (every rule under that attribute; a test checks it) and, if it arranges pages in its own way, `look-<id>.js`, which fills `WW.layouts.<id>` (`topNav`: true or 'side', `navIcon`, `navFoot`, `leftInRow`, `day`, `details`, `statsHead`, `statsCards`, `formHead`). The pages ask `WW.layout('<page>')` and draw the usual way when there is none. The pieces of a zone (time line, figures, chips, tasks) are the same functions for every theme (`app.js`).
- To add a theme: `LOOKS`, a card with a picture in `renderer/looks.js`, the css (and js) file, its links in `index.html` and `alert.html`, its colors in `TITLE_BARS` and `SCENES` (`src/core/looks.js`), its font in `fonts-<id>/` with a license and a line in THIRD_PARTY_NOTICES.md, a line in `THEMES` in `tools/ui-check.js`. The tests in `looks.test.js` go over every theme in `LOOKS`.
- Drawings shared by the themes and the reminder are in `look-art.js` (`WW.art`, `WW.alertScenes`). `topNav: 'side'` sets `data-nav='side'`: the list of pages stands at the side from 1101px. In Desk and Dial it holds the pages; `navFoot` is what stands under them (the month in Desk).
- Desk: `details` shows a task beside the day instead of in a window (`openTaskDetails` asks it first). Dial: a zone has `startMinute` (minutes since midnight on the clock of the city), so the ring is a true 24-hour clock. Columns: a segment has `from` and `minutes`, the free gaps come from them, and `WW.addToZone(zone, day, minutes)` starts a task at that minute of the zone.
- Sky: `getNowZone` gives the zone; the page sets `data-sky` and tells the main process (`sky-zone`) for the title bar; `SKY_TOP` in `looks.js` must equal the colors in the css (tested). The window gets `--ww-look` and `--ww-zone` for the splash.
- `alertLook(settings)` decides how the full-screen reminder is drawn: a theme dresses it only while `alertAppearance` still has the default colors, font and sizes and there is no picture. It never changes the saved look. With a picture (blur, darkening, glass) every theme draws it exactly as Breeze does; a UI step compares them. The exception is a choice of the person, `alertBackground.style: 'theme'`: `alertLook(settings, true)` then gives the theme's look for reminders that have a picture (`getAlertConfig().pictureAppearance`), drawn by the `.with-picture` rules at the end of `look-*.css` and `WW.alertScenes`; the glass is `.scene-glass` (Sky: `.alert-glass`). `windowColor` in SCENES is for the Electron window, which knows no `var()`. The preview in Settings is shrunk with `zoom`: inside a `transform: scale` the glass (`backdrop-filter`) mirrors the picture.
- `alertOwnLook` (true after a ready-made look was pressed) keeps the theme away from the reminder even when the colors equal the default ones.
- Redraws and clicks: a redraw of the day on screen waits while a mouse button is down (`press` in `app.js`), and `refreshNav` replaces only the parts that changed. An element that is replaced between press and release gets no click. A theme's `remember` keeps what must survive a redraw (Desk: the details beside the day).
- Settings is a list of pages (`PAGES` in `settings.js`); only the chosen one is drawn, its id is `settings-<page>`. `WW.showSettings('<page>')` opens one.

## 5. Core logic and source code

### Prayer-time schedule and calendar

`createPrayerProvider` maps the selected method to Adhan parameters, sets standard Shafi Asr, applies prayer-specific minute adjustments and rounds each event to a minute. A cache maps date key to result within that provider instance. The service caches a provider by city/custom city, calculation method and adjustments, and samples prayer order across the year before accepting changed settings. The provider receives an ordinary calendar date key. `findPlanningDayKey` probes adjacent keys around the current moment, including when the selected city and computer use different timezones. A planning day spans current Fajr to next Fajr, with five start-inclusive/end-exclusive zones. `deriveZone` derives zone assignment from actual instants. Changing prayer times can move a task across zone boundaries without modifying its stored task definition.

### Scheduled task rules

`src/core/tasks.js` validates fixed-clock, prayer-relative and task-relative starts and derives occurrences using `src/core/recurrence.js`. `resolveStart` finds the matching reference occurrence and applies offsets, with a fallback for missing/invalid references and a bounded chain. The dependency helpers detect invalid links and cycles. `freezeDependents` preserves timing when a referenced task is removed. `getOccurrences` combines recurrence, explicit additions, omissions and per-date overrides, resolves start/end/zone, and incorporates completion. `occurrencesForPlanningDay` uses the planning interval to select displayed instances. `editTask` and `deleteOccurrences` take `this`, `following` or `all` scopes. “Following” can split a series, preserving distinct date-scoped state. `recurrence.js` normalizes/validates rules, handles date periods and month positional rules, with bounds from `limits.js`. Form preview, save and undo orchestration live in `src/main/planner/task-form.js` and `undo.js`.

### Reminders and routines

- `ReminderEngine` in `src/core/reminder-engine.js` uses an injected clock, occurrence provider, state and delivery callbacks. `src/core/reminders.js` turns task occurrences into reminder items. The engine schedules the next due event, deduplicates using saved bookkeeping, handles lateness and snooze, and surfaces missed items via `src/main/planner/missed-alerts.js`. Main process OS wake/unlock events drive rechecks. `src/core/random-notes.js` tracks rotation when only one of multiple notes should display.
- `src/core/routines.js` derives discrete interval slots from time windows and weekdays. Windows can cross midnight. `ringTime` and `notifyTime` apply prayer quiet periods and notification lead rules. `taskSpans`/`taskRunningAt` support suppressing routine alerts during selected tasks. `routine-engine.js` manages runnable events and durable routine state. `routine-stats.js` computes planned and completed routine slots. `src/main/planner/day-view.js` attaches those results to the Statistics response.
- `src/core/free-tasks.js` normalizes the independent backlog. `src/main/planner/free-tasks.js` views, edits and reorders it.

### Statistics and localization

`stats.js` builds day/week/month/year/custom ranges, groups completions and lateness and works with frozen snapshots for historical days. `history.js` composes history behaviour around those functions. The saved `statsHistory.days` stores compact summaries so past measurements can survive changes to scheduling inputs. `prayer-trends.js` analyzes boundaries for the requested period. `i18n.js` and `i18n-ar.js` localize UI and service text. The renderer changes direction and presentation to Arabic. User text and renamed built-in categories retain their entered values.

## 6. Data architecture

| Storage or model | Meaning |
|---|---|
| `data.json` | Data format version 1. Contains settings, category definitions, scheduled tasks, free tasks, routine definitions/completions, `routineState`, note rotation, `reminderState`, missed reminders and `statsHistory` (`src/core/data.js`). |
| Scheduled task | Stable ID, editable definition (title, start rule, duration, notes, priority, category, reminders), recurrence and date-specific changes/completion. Relationships use IDs. Dates use calendar keys or resolved instants as appropriate. |
| `state.json` | Small frequently written reminder bookkeeping. A normalized readable state overlays the copy in `data.json`. |
| `data.json.bak` and `backups/` | Previous main file and dated recovery copies. `FileStore` retains one daily backup and five each of before-import, before-restore, before-reset and before-damage copies. Uses a flushed temporary file and rename, retries Windows-style sharing errors, then falls back to copying. Corrupt main data can be quarantined and recovered. |
| Export format | `app: 'waqtwise'`, `formatVersion: 1`, timestamp and selected user data including stats history. Engine bookkeeping, note rotation and missed alerts stay local. Import retains the current reminder/routine engine state. Derived occurrences, zones and end times are recomputed. |
| `backgrounds/`, `sounds/` and `logs/` | App-managed alert images, the person's own alert sound copies (`sounds/<id>.snd`, 1.7.0) and local diagnostics. Filesystem responsibilities stay in main process code. No database server or account backend appears. |

`normalizeData` validates models, drops or repairs invalid values and collects warnings. `src/main/planner/data-transfer.js` handles the lifecycle of import/export and restore. `PlannerService.persist` tracks save failures for a renderer banner and retry request. `MemoryStore` is a test seam for the same service, independent of live files.

## 7. APIs and integrations

| Interface | Contract |
|---|---|
| `svc` | Method plus argument array. `PUBLIC_METHODS` in `src/main/service.js` includes bootstrap, day/stats/upcoming, task editing and details, city search, settings/categories, backups, free tasks, routines, missed alerts, undo and save status. `checkRequest` validates allowlisting and selected identifier/date fields. |
| Native/renderer IPC | Separate import/export, own sounds (`add-custom-sounds`, `remove-custom-sound`, `custom-sound-data`; the alert page has `alert-sound`; all by id and only for listed sounds, 1.7.0), image selection, previews, test notification, pause/resume, page status/recovery and diagnostics handlers in `src/main/main.js`. Main sends change notifications when planner data or a timer changes. |
| `waqtwise://` | Packaged protocol registered for OS navigation from notifications and app actions. The main process handles supported actions, including launching or focusing the app. Windows login, tray, notifications and display alerts use Electron. |
| Network | The update check (see the top of this file) is the only use of the network. Prayer and city logic is implemented locally. Site hosting and release downloads are represented in build/release material. No hosted planner API, user authentication flow or remote synchronization is in the source. |

## 8. Configuration and environment

`src/core/settings.js` governs preferences including location, prayer method and offsets, working days and week start, theme/language, alert and sound behaviour, start at login and statistics. `src/main/main.js` applies Windows lifecycle settings and denies browser permission requests. App ID, NSIS options, application protocol, Electron fuses and packaged files are declared in `package.json`. No mandatory `.env` is documented or found. Release/tag/version handling is automated in `.github/workflows` and `tools/set-version.js`. Source establishes Windows x64 as the packaged target. Local machine clock and timezone influence calendar and alert behaviour.

## 9. Execution and development workflow

- From the root, use Node 22 as in CI and `npm ci`. The postinstall runs the font copy step. `npm start` launches Electron and `npm run fonts` reruns font staging.
- `npm test` runs the Node tests, including fixture-driven traversal of recurrence, prayer-related dates, DST, JSON recovery, reminders, localization, stats and renderer contracts. `.github/workflows/test.yml` is the installed-dependency baseline.
- `.github/workflows/ui-check.yml` sets up Playwright and its Chromium dependencies for `tools/ui-check.js` and the supporting harness/fixtures. A separate Windows acceptance checklist is in `docs/ACCEPTANCE_CHECKLIST.md`.
- `npm run dist` builds the Windows NSIS installer. `build/installer.nsh` provides installer customizations. Release workflow adds checksums. `tools/build-site.py` regenerates site guide pages from Markdown for the Pages workflow. Source alone cannot establish whether a specific public deployment or installer is current. Owner decision (19 November 2026): WaqtWise will not be code-signed; SignPath is dropped from the open work.

Verification for 1.7.0 is in section 12, for 1.7.1 in section 13 and for 1.7.2 in section 14. Verification for 1.6.2: `REQUIRE_ADHAN=1 node --test` on Node 24.22.1 with the lockfile's verified Adhan 4.4.6 produced **560 passes, 0 skips, 0 failures**. The bilingual website was regenerated. The Chromium-based UI harness was blocked at browser startup by the environment. Native Windows and installer verification remain open.

## 10. Additional technical findings

- The distinction between calendar date and Fajr-to-Fajr planning day is a domain invariant. Time-related changes should be checked across overnight zones, city/computer time differences and DST. Tests include `dst.test.js`, `city-week.test.js` and `zone-fold.test.js`.
- The current `src/core/data.js` schema includes `statsHistory` even though the opening saved-data comment omits that field. `data.json` uses `version` and exports use `formatVersion`. Both are currently 1. An import with `statsHistory` replaces saved historical statistics, while an older export without it retains local history. A local backup restore retains current accumulated statistics, unless the copy has another `statsHistory.since`.
- The live app uses images in its own local background directory. Signing plans and completed signing status are separate. The release workflow itself describes its installer as unsigned.

### Bundled documentation revisions

| File | Updated coverage |
|---|---|
| `docs/DATA_FORMAT.md` | Version 1 export fields and a valid JSON example, `statsHistory` in both local data and exports, preserved state on import and local restore, and routine statistics. |
| `docs/DEVELOPMENT.md` | Routine statistics and automatic test/screen-check triggers, alongside the manual installer and release workflows. |
| `docs/CHANGELOG.md` | The 1.1.0 routines description now agrees with the separate Routines statistics card listed in that release. |

## WaqtWise 1.6.2 — review fixes

- **Safety copies.** `src/main/planner/data-transfer.js` requires a successful safety copy before replacing existing data during import or restore. `FileStore` writes the current in-memory planner as a flushed temporary file and renames it. A genuinely untouched planner can import without a safety copy. Repeated operations in the same second retain distinct copies and still follow the existing retention limits.
- **Background files.** Cleanup after import, manual removal, startup, or pruning keeps image and thumbnail files that current settings, a retained local backup, or `data.json.bak` still reference. A backup that cannot be read safely postpones cleanup.
- **Pomodoro.** `src/main/planner/pomodoros.js` compares the first prayer after the current running segment started with the end of that segment. If prayer came first and the prayer hold is enabled, a delayed tick pauses at the prayer timestamp and does not record the segment as completed. The regression test checks for seven minutes left when waking after the original end.
- **Portable backup size.** Export writes compact JSON, and both paths apply a 32 MiB UTF-8 byte limit. Oversized exports leave the destination untouched. An integration test round-trips a file larger than 31 MiB and checks rejection above the limit. The on-disk data and export format versions remain 1.
- **Follow-up.** Run Windows acceptance checklist item 56 for native backup, picture restoration and sleep/wake behaviour. Timing improvements for busy-file saves are pending measurement on Windows. The source archive is prepared for testing. Publication and installer status are unverified.

## 11. Phase 2 historical context

Sources: `WaqtWise Handoff.md` (8 November 2026, 1.5.0), `WaqtWise-REFERENCE.md` and `WaqtWise-RULES.md` (17 November 2026, 1.6.1). The first provides release history, owner decisions and original alerts/Pomodoro detail. The latter two supply recovery context, implementation contracts and development references. Sections 1–10 remain the baseline for the inspected archive. The status notes below refer to the historical record unless explicitly identified as source behaviour.

### Evolution and the decisions behind it

| Version | Compatible change or rationale |
|---|---|
| 1.1.x–1.2.0 | Routines acquired their own schedule and statistics. The daily view gained the free-time hint, centered seven-day strip and day-by-day arrows. The strip stays centered on the selected day independently of the first-day-of-week preference. The tray gained independent pause controls. Undo and Smart Snooze were added, together with the prayer-time and zone-length trends. The hand-off dates the owner’s confirmation of 1.2.0 publication to 2 November 2026. |
| 1.2.1 | The 4 November accessibility/robustness audit addressed duplicate actions, late rendering of an old view, keyboard focus in the drawer and bell, accessible form validation, blocking interaction behind the splash, and the use of one alert resize observer. The IPC checks tightened to the exact application page and main frame. |
| 1.3.0 | Added standalone Pomodoro templates, active timer, alerts and focus statistics. Manual changeover between focus and breaks was intentional. |
| 1.4.0 | Added local fullscreen alert photos with shared rendering for real alerts and Settings preview. A preview styling fix prevents ordinary UI detail pills from making the alert preview unreadable. Photos and alert appearance are stored separately so a saved appearance preset does not clear photo choices. |
| 1.5.0 | Added automatic stop for the repeating alert sound, independent of alert dismissal, and glass darkening. Routine and Pomodoro alerts can inherit photos or keep a solid colour. The tray header moved from next task to next prayer. The owner retained both Open / Show and Hide / Minimize. The overnight pause menu avoids two choices with the same Fajr endpoint. |
| 1.5.1–1.6.1 | Introduced renderer-only recovery, a rotating diagnostic log, an explicit startup retry UI, monochrome tray icons in 1.6.0 and lazy window creation on hidden login in 1.6.1. The sequence responds to actual Windows blank-window reports, described below. |

### Interaction and scheduling contracts

- In the daily planner, future tasks and future routine slots cannot be marked done. Unmarking an existing check remains possible. Delete Undo is for the last operation and the eight-second UI window. `src/main/planner/undo.js` checks the mutation serial before restoring a snapshot of the relevant task, routine, Pomodoro, note-rotation, history and missed-reminder records. A subsequent change invalidates the snapshot.
- Windows toast notifications open the appropriate view: daily/open, missed, routines or Pomodoro. Snooze, Done and related controls are on the fullscreen alert. Default Snooze uses Settings. Smart Snooze offers 5, 15, 30 and 60 minutes or After the Next Prayer, which uses a 20-minute offset (`src/core/snooze.js`). Pause Reminders, Pause Routines and Pause All are transient. They skip eligible items during the interval and leave Pomodoro independent. From Isha to Fajr the UI offers Until the Next Fajr without duplicating it as Until the Next Prayer. `pauseFor` rejects a past endpoint.
- The tray’s disabled first line shows the next prayer and time remaining. It shows Pomodoro controls while relevant, retains Open / Show, Hide / Minimize and Exit, and omits New Task and a task counter. The launch splash blocks interaction behind it for three seconds by design, including with reduced-motion settings. Tests can override its timing.
- Existing Statistics selections are respected when new cards are added. A new installation gets the default card set. The UI’s Manage list contains the card definitions. `getStats` adds dedicated routine statistics and only computes the optional Pomodoro or prayer/zone trend data when the corresponding cards are enabled. Free Time in Zone Length uses the current task layout. The two trend charts group ranges longer than 62 days by week and ranges longer than 400 days by month. The hand-offs note that high-latitude prayer times crossing midnight can affect the trend presentation. Bundled world city names are English; the date and timezone logic in section 5 remains authoritative.

### Pomodoro (removed after 1.7.3) and alert background details

| Topic | Contract and source |
|---|---|
| Template and log | `src/core/pomodoro.js` limits the store to 50 templates. Focus runs 1–240 minutes, each short or long break 1–120 minutes, and an enabled long break occurs every 2–12 rounds. The saved log contains template ID, date key, whole minutes, completion state and timestamp, capped at 400 days and 20,000 entries. Skipping or stopping a part can log whole minutes already focused, with a partial status. Sub-minute work is omitted. Extending focus is handled as partial work. |
| Timer | One Pomodoro is active at a time. State includes part, round, running/paused/waiting status, deadline or remaining time, extension and prayer-hold metadata. When a part ends the next part waits for explicit Start Break or Start Focus. Alert type and hold-at-prayer are per template. A prayer hold signals the pause. `main.js` schedules the next due time or hold callback, and the renderer counts down locally between `pomodoro-changed` updates. Active state does not survive exit or become a scheduled task. |
| Timer controls | `pomodoroAction` accepts start, pause, resume, next, skip, stop and extend. The fullscreen Pomodoro alert can offer Start Break/Start Focus, 5 More Minutes of Focus after focus, Later and Stop Pomodoro. The dedicated view offers a ring, round and presets; the top bar and tray also expose time and relevant controls. |
| Photo settings | `src/core/alert-background.js` keeps up to 20 images and chooses fixed or random, avoiding an immediate repeat when possible. A task can follow the defaults, request image or request solid colour. Routine and Pomodoro choices are in settings. The renderer applies photo blur, dimming, glass blur/dim and center/bottom placement. Repeat-sound timeout is 1–10 minutes or disabled, and stops audio only. |
| Photo files | `src/main/backgrounds.js` enforces the source-size and extension limits before writing ≤2560×1600 JPEGs with thumbnails up to 320 px wide. It serves managed IDs from the profile’s `backgrounds/` directory. Alert construction chooses a stable image per item and main attaches the image data to the payload. Startup and data import remove unreferenced photos. A portable JSON export carries the setting records without image bytes. |

The shared limits allow up to 20,000 scheduled tasks, 5,000 free tasks, 300 routines and a 20 MiB JSON import. Task duration and time offsets are capped at seven days. Recurrence limits include interval 999 and count 9,999. See `src/core/limits.js`.

Selected defaults group related settings in `src/core/settings.js`. Cairo is the default city with Egyptian calculation and adjustable prayer offsets. The interface defaults to English, app theme System, tray icon Normal, week start Sunday and working days Sunday through Thursday. Notifications and fullscreen alerts begin enabled, with a 10-minute default reminder offset, five-minute default Snooze and fullscreen disabled by default on new task forms. The saved settings distinguish task alert defaults, fullscreen display selection, alert preset appearance, background images and sound options. Treat `DEFAULT_SETTINGS` and the corresponding validators as the reference when adding to those groups.

### Owner-reported incident and renderer recovery

The 17 November reference records a 13 November Windows 10 incident on 1.6.0. During a cold login, opening a missed-reminder notification showed a blank window. Earlier page loads on that machine took roughly 10–20 seconds. The failing load from the packaged app on a secondary drive reached 76 seconds and logged `ERR_FAILED (-2)`. The hand-off attributed the incident to startup load and premature visibility, with a possible exit-before-recovery timing issue. The captured wake checks were healthy. The 1.6.1 design is checked in. Successful reproduction and remediation on that Windows PC were still unconfirmed in the hand-off.

- `src/main/main.js` defers window allocation on `--hidden`. Tray, notification or another launch can ask to open it. It waits for the page to paint before showing, matches window instances when processing callbacks and handles load failures. Selected action events wait in a de-duplicated queue capped at 20 until `renderer-ready`. Transient state updates stay out of that queue. The renderer has a separate 15 s initial data-load timeout with accessible Try Again.
- `src/main/recovery.js` takes injected inspect, reload, recreate and ping functions. The first attempt reloads and later attempts recreate, up to three attempts with 0/5/30 s backoff. Ready or ten minutes without attempts resets the recovery budget, and explicit opening can bypass the delay. The paint/readiness watches use 20 s. An unresponsive page gets 15 s in normal operation and 60 s at startup. Wake/unlock checks wait 3 s before diagnosing or pinging, with an 8 s response budget. Recover the renderer while preserving tray visibility choice, planner service, both engines and active Pomodoro.
- The diagnostic log in the Windows user-data `logs/` folder is `waqtwise.log` with two rotated copies and a 256 KiB cap per file. It records lifecycle, notification-open, load/paint, wake/lock, GPU processes and recovery states. Logger messages exclude planner titles and notes. Use Settings → Data → Open Log Folder to collect the event sequence before a restart where practical.
- `src/main/taskbar-theme.js` uses `nativeTheme.shouldUseDarkColorsForSystemIntegratedUI` with a fallback. Monochrome uses white on a dark taskbar and black on a light one, while the normal style is coloured. Changes are debounced about 300 ms and also checked on system handling/settings changes and a five-second poll while monochrome is on. The hand-off leaves Windows taskbar-only event delivery and accent-colour edge cases for installation testing.

### Source touchpoints and regression checks

| Change | Paths and validation |
|---|---|
| New visible text and RTL | Use direct literals through `t` in core/main and `T`/`TP` in the renderer, so `tools/i18n-scan.js` can find them. Add the exact key to `src/core/i18n-ar.js` and remove retired keys. Arabic plurals use the one/two/3–10/11+ forms. Headings, labels and buttons use Title Case. Sentences use sentence case. Use logical CSS properties, avoid letter spacing for Arabic and isolate embedded number/time text with `bdi dir="ltr"`. Run `tests/i18n.test.js`. |
| New view | Use `WW.nextView` / `WW.isLatestView` around asynchronous loads and `WW.oneAtATime` for writes. Reuse DOM helpers, design tokens, actual buttons with accessible labels and focus/error helpers. Wire scripts, drawer, refresh/state events, tests and both guides. Existing task-row semantics are in the deferred review below. |
| Service and IPC | Add the service method to the appropriate planner mixin and expose only intended methods through `PUBLIC_METHODS`. Validate the sender against the exact local page and main frame. For a new native IPC handler update the preload, expected bridge surface in `tests/main.test.js` and the UI harness stub. Main-to-renderer events go through the preload event allowlist. Maintain context isolation, sandbox and CSP, keep Node integration disabled, and keep application source within its packaging boundaries. The package test prohibits child process use in `src/`. Image files resolve by managed IDs. |
| Settings and statistics | Add defaults, validation, nested merging or normalization, bilingual UI, data-format documentation and tests. Existing saved choices are retained. Photo settings also use `DEFAULT_ALERT_BACKGROUND` and `RULES`. Statistics definitions in `STATS_CHARTS`, `CHARTS_DEF` and builders have matching order and wording, with both guides and UI expectations updated. In the hand-off the Manage list had 18 items (13 sections and 5 KPIs). |
| Alert changes | Use `alert-view.js` and `alert.css` for rendering. Check `alert.js`, the isolated preload and `alert-window.js` action vocabulary and `handleAlertAction` for behaviour. Settings preview reuses the view without live actions. The UI check uses `data-action` and `data-option`. |
| Time and UI testing | Use fixed clocks. `tests/helpers.js` includes constant prayer times and a fixture range through 31 December 2027, so extend the table before relying on later dates. Fake Electron in `tests/main.test.js` can drive hidden startup, load failure, window, tray and power events. The separate Playwright harness drives a real `PlannerService` with a fake renderer API and deterministic time. `ONLY` filters steps and `SHOT_DIR` enables captures. Run one UI harness per working copy and keep the served UI files stable during that run. The reference reported 92 steps, a historical count. |

### Project release and pending validation

- A user-visible release historically uses a patch bump for a fix and a minor bump for a feature. `node tools/set-version.js X.Y.Z` updates version-bearing manifests, documentation examples, site landing pages and other references, and prepares a changelog section. Fill it, update the numbered Windows acceptance checklist, both guides and `docs/DATA_FORMAT.md` as applicable. Regenerate affected guide pages with `python3 tools/build-site.py` and run `tests/version.test.js`. The historical hand-off describes uploading changed-file packages in order and confirming which version numbers were published before assigning another. The source workflow constructs a draft release and checks version and hashes. Current publication and signing status require owner confirmation.
- The owner’s log evidenced installed versions 1.5.1 and 1.6.0. This is independent of the 1.6.1 code version or release publication. The hand-offs called for the real Windows acceptance checks around login and sleep, fullscreen alerts and audio, tray colours, multimonitor performance, image dialogs, timer continuity during sleep and GPU recovery. The latest hand-off points to checklist items 44–55. section 9 records the Phase 1 test coverage.
- **Deferred review items**. Improve real-button semantics for task rows, Upcoming and statistics cards where applicable, check contrast of opacity-based status states, consider larger touch targets, add loading/busy feedback for Statistics, and improve the Playwright-missing message. Recheck each against the code before scheduling. A full-day cache, a worker for exceptionally large plans, and embedded ASAR integrity validation were ideas in the hand-off. The source packages Electron fuses. The hand-offs recorded Pages and private vulnerability reporting as owner follow-ups; their present status requires separate evidence. Signing is no longer planned (owner decision, 19 November 2026); `docs/CODE_SIGNING_POLICY.md`, the Windows warning pages and the "not signed yet" wording were not touched.
- **Guide media**. The hand-offs reported that older screenshots lagged newer UI features. If refreshing them, use `tools/make-screenshots.js` and `tools/shots-to-webp.py`, copy the chosen images to `docs/images` and `site/assets/screens`, then rebuild the affected guide pages. Confirm the images and current docs before replacing assets.

### Established Arabic terminology

Use the exact strings from `src/core/i18n-ar.js` when they already exist. The reference glossary included Zone = المنطقة · Planning Day = اليوم المُخطَّط · Routine = روتين · Reminder = تذكير · Full-Screen Alert = تنبيه ملء الشاشة · Snooze = تأجيل · Got It = تمام · Mark as Done = تحديد كمنجزة · Free Time = الوقت الفارغ · Pause = إيقاف مؤقت · Resume = استئناف · Undo = تراجع · Pomodoro = بومودورو · Focus Time = وقت التركيز · Short Break = استراحة قصيرة · Long Break = استراحة طويلة · Round = جولة · Picture = صورة · Solid Color = لون واحد · Background Blur = تغبيش الخلفية · Darken = تغميق · Glass = زجاج · Next Prayer = الصلاة القادمة · Tray Icon = أيقونة منطقة الإشعارات · Monochrome Icon = أيقونة أحادية اللون · Open Log Folder = فتح مجلد السجل · Try Again = حاول تاني. Prayers: الفجر، الظهر، العصر، المغرب، العشاء.

## 12. WaqtWise 1.7.0 — own alert sounds and a sound for each task

Requested and approved by the owner on 19 November 2026 (preflight approved: all proposals accepted). Goal: tell tasks apart by ear when away from the screen.

### Decisions

1. Per-task sounds list all eight built-in sounds (`bell`, `alarm`, `rising`, `pulse`, `chime`, `pop`, `ding`, `sparkle`), Off and the person's own. The Settings → Full-Screen Alert list stays the four alert sounds + own + Off (a done sound is still rejected there; an existing test depends on it).
2. Several alerts arriving together: the first newly arrived task decides the sound (`ringId` in `src/main/alert-window.js`); a later arrival rings with its own sound.
3. Removing a sound that tasks or Settings use asks first (`getSoundUsage`); afterwards tasks ring with the Settings sound and a Settings alert sound that was the removed one becomes `bell`.
4. Version 1.7.0 (minor, feature). The owner confirmed on 20 November 2026 that 1.7.0 is published.
5. UI: a row in the task form under Alert Background (select + Preview); Settings → Sounds has a **My Sounds** row (Add Sounds, list with Preview/Remove). Only Sage-style existing controls were reused; no mockup was made.

### Behaviour and paths

- **Library.** `settings.customSounds = [{ id, name }]` (max 20, id = 16–40 hex). Files are copies in `userData/sounds/<id>.snd` made by `src/main/sound-files.js` (extensions mp3/wav/ogg/m4a/flac, ≤ 10 MB, magic-byte check; names are the file name without extension). IPC in `src/main/main.js`: `add-custom-sounds` (opens the file dialog, up to the remaining free slots), `remove-custom-sound` (removes the list entry then the file), `custom-sound-data` (main window, Preview) and `alert-sound` (alert page only); both data calls return bytes only for ids in the list. Preload: `addCustomSounds`, `removeCustomSound`, `getCustomSoundData` (main), `getSound` (alert).
- **Per task.** `reminders.sound`: `default` | built-in id | `off` | library id. Validated in `src/core/tasks.js`, kept in `src/core/data.js`, set by `src/main/planner/task-form.js` (an invalid value in a form becomes `default`), carried by `src/core/reminders.js` and the snooze item in `src/core/reminder-engine.js`. Like `background` it travels with `reminders`, so the This/Following/All scopes and per-occurrence overrides apply.
- **Which sound rings.** `PlannerService.alertSoundFor(choice)` (`src/main/planner/custom-sounds.js`) → `resolveAlertSound`: the task choice if known, else the Settings sound if known, else `bell`. `buildAlertItems` adds `soundId` to every alert item; the Settings preview, routine and Pomodoro alerts have none and use the Settings sound. When `soundId` differs from the Settings sound the alert payload's `sound` is `{ ...config.sound, id, fallbackId }`; otherwise the payload is unchanged.
- **Playback.** `src/renderer/sounds.js` plays a library id by fetching its bytes (`alertApi.getSound` on the alert page, `api.getCustomSoundData` in the main window), decoding with Web Audio (no CSP change), caching the decoded buffer, repeating with a 1.2 s gap if Repeat is on. A sound that cannot be read or decoded rings with `fallbackId` (the Settings sound) or `bell`. Volume, repeat and stop-after stay global.
- **Data compatibility.** No `version`/`formatVersion` change. Missing fields load as before (`customSounds: []`, `reminders.sound` absent = default). Restoring resets an `alertSound` that is not in the list to `bell` (`src/main/planner/data-transfer.js`).
- **Texts.** New English texts and Arabic translations in `src/core/i18n-ar.js` (e.g. Add Sounds = إضافة أصوات, My Sounds = أصواتي, Alert Sound = صوت التنبيه). The Sounds intro text was reworded to mention own files.
- **Docs.** CHANGELOG 1.7.0, both user guides, `docs/DATA_FORMAT.md`, `docs/ACCEPTANCE_CHECKLIST.md` item 57, site pages regenerated (`tools/build-site.py`), versions set with `tools/set-version.js 1.7.0` (also touched `package-lock.json`, `release.yml`, issue template, PUBLISHING and Windows warning pages: version strings only).

### Verification (Node 22.23.5, Linux, no Windows)

- Baseline at intake: `node --test` 560 tests, 553 pass, 0 fail, 7 skipped (Adhan not installed here).
- After the change: `node --test` **571 tests, 564 pass, 0 fail, 7 skipped** (same 7 Adhan skips; `REQUIRE_ADHAN=1` with `npm ci` was not run). New: `tests/custom-sounds.test.js` (10 tests: settings and task validation, sound resolution, service add/remove and per-task independence, alert items, engine items, old data, import retention, sound files, alert window first-arrival rule) and one IPC test in `tests/main.test.js`. Updated expectations: `tests/main.test.js` (preload surface), `tests/alert-settings.test.js` (`soundId` in the item).
- `tools/ui-check.js`: **94 steps passed** (two new: task form Alert Sound; Settings My Sounds add, list, preview, remove with question). Harness stubs for the new bridge functions are in `tools/ui-harness.js`. Chromium/Playwright were available in this environment.
- Failures found and fixed while working: the alert payload changed shape for every alert (now unchanged when the sound equals Settings); two stale test expectations.
- `tests/version.test.js` and `tests/docs.test.js` pass; site rebuilt.

### Owner acceptance on Windows (20 November 2026) — checklist item 57

Owner-reported: item 57 passed ("كله تمام"). No details were given per sub-point, so nothing below is recorded as measured by me. What had been listed as unverified before this report:

Real audio output of each format on the owner's PC, the native file dialog, copying large files, multi-display alerts, repeat/stop-after with a long file, Arabic RTL layout by eye (only the English UI was screenshot-checked by the harness), tray/fullscreen/sleep behaviour unchanged but not re-run, installer build. Owner follow-ups still open: items 44–56 of the checklist (blank-window incident on 1.6.x, tray, fullscreen, Pomodoro after sleep). 1.7.0 is published (owner, 20 November 2026).

### Known limits

- Per-task sound applies to the full-screen alert only; Done, routine and Pomodoro sounds are unchanged.
- A removed sound leaves its id in tasks until they are edited; it resolves to the Settings sound meanwhile.

## 13. WaqtWise 1.7.1 — one missed-reminders list and a steadier splash

Requested by the owner on 19 November 2026; preflight approved with all recommendations (owner: "موافق"). Version 1.7.1 (patch, fixes): the owner confirmed 1.7.0 is published and uploads 1.7.1 on top. The 1.7.1 package is a change-only ZIP on top of 1.7.0 (upload the 1.7.0 package first).

### Missed reminders: one list

- **Cause (from code, not reproduced on Windows).** The bell list (`missedReminders` in `data.json`) was always one list, deduplicated by task and date. The duplicates were in what was shown: at every start the engine reported only the newly missed ones, each made its own Windows toast and its own in-app "You missed N reminders" window; events queued while the page was not ready were not merged.
- **Now.** `announceMissed(items, { toast })` in `src/main/main.js` adds to the bell, then always works from the whole list (`service.getMissed()`). The engine's `onMissed` and the closed-alert path (`onAbandoned`, `toast: false`) both use it. `sendToWindow('missed', all)` sends the whole list; while the page is not ready only the newest `missed` event is kept (`pendingEvents`). `WW.showMissed` (`src/renderer/app.js`) keeps one dialog and redraws it (closes the old one) with the full list; lines show `whenLabel` (for example "Yesterday, 9:30 AM").
- **Windows notification.** Made only when no window is open or about to be shown (`windowIsOpen()` = `showOnReady`, false while hidden in the tray); it is built from `PlannerService.missedSummary()` (the whole list, oldest first, `src/main/planner/missed-alerts.js`) with `formatMissedNotification`, and the previous one (`missedToast`) is `close()`d first. A toast left in the Windows notification area by an earlier run cannot be removed by the app (Electron has no tag or replace for `toastXml`; not verified in source here). `announceMissed` is exported for tests.

### Splash

- **Causes found in the code (unverified on Windows):** entrance animation from `opacity:0` (first frame looked empty); the 222 KB `logo-large.png` loaded after the first draw; the window was 1100×860 and then `maximize()` re-laid the page out (the splash uses `vh`); theme and language were applied only after the data loaded; the 3 s counted from script start, not from the window being visible; the window was created after the rest of the start.
- **Changes.** `styles.css`: `#splash .splash-*` have `animation: none` (the first-run welcome keeps its own). `index.html`: logo preload, `width/height`, `decoding="sync"`, i18n scripts moved into `<head>`, new `splash-boot.js` right after the splash markup. `splash-boot.js` reads `window.api.boot` and sets theme, `lang`, `dir` and the splash texts (keeping the English text on `data-t-key` for `WW.applyLanguage`). `preload.js`: `bootInfo()` reads `--ww-theme=` and `--ww-lang=` from the process arguments (only `light|dark|system`, two letters) and exposes `api.boot`; `main.js` passes them with `webPreferences.additionalArguments` in `createWindow` (so a recovery window gets them too). `createWindow` uses the primary display's `workArea` as its size and position. `showWhenLoaded()` shows a new window only when it has drawn (`ready-to-show`) and finished loading (`did-finish-load`), once (`winState.shown`), or after 3 s anyway. In `app.js` the 3 s count from the first moment `document.visibilityState` is `visible` (fallback 5 s, `window.WW_SPLASH_FALLBACK_MS`). In `whenReady`, `createWindow` now runs right after the service, sound and picture helpers exist; `pruneBackgroundImages()`, `registerIpc()`, tray and engines follow (nothing from the page is handled before `registerIpc()` ends).
- **Known side effect.** The window's restored (un-maximized) size is now the work-area size, not 1100×860.
- A hidden start with Windows (`--hidden`) still creates no window until it is opened; the splash then runs when it is first shown.

### Verification (Node 22.23.5, Linux, no Windows)

- Baseline (1.7.0 state): `node --test` 571 tests, 564 pass, 0 fail, 7 skipped (Adhan); `tools/ui-check.js` 94 steps.
- After: `node --test` **584 tests, 577 pass, 0 fail, 7 skipped** (same Adhan skips). New: `tests/splash.test.js` (3), `tests/missed-list.test.js` (1), and in `tests/main.test.js`: preload `boot` parsing, window size and arguments, show only when drawn and loaded, the 3 s late show, theme passed to a new window, four missed-list tests. The fake Electron now has `workArea`, `Notification.close` and fires `did-finish-load` with `ready-to-show` (a test can set `keepLoading`). `tools/ui-check.js`: **95 steps passed** (new: the missed list is one window with everything). `tests/version.test.js` and `tests/docs.test.js` pass; site rebuilt.
- Failures while working: all main tests broke until the fake displays had `workArea` and the load event; one placeholder test and one ordering expectation fixed.

### Owner acceptance on Windows (20 November 2026) — checklist item 58

Owner-reported: item 58 passed and the app runs with no problems ("كله تمام"). 1.7.1 was uploaded and tested by the owner on Windows; the owner did not report whether the old toasts in the notification area remain, so that stays a known limit, not a defect. What had been listed as unverified before this report:

The empty window before the splash, the jump or distortion, the 3 s on screen, a start after a PC restart or a full close, light/dark and Arabic first frame, `visibilitychange` of a hidden window (assumed hidden until shown; the 5 s fallback covers a wrong assumption), the notification area (Action Center) behaviour and whether `close()` removes a toast, and the maximize behaviour with the larger starting size. If the empty window still appears, collect `waqtwise.log` (times of "Window created", "Window ready to show", "Page loaded") before restarting.

### Remaining

Open: checklist items 44–56 (the blank-window incident on 1.6.x, tray, fullscreen, Pomodoro after sleep). Items 57 and 58 are closed by the owner's Windows test. 1.7.0 is published; 1.7.1 was handed to the owner for upload and its publication status was not confirmed. Known limit: a Windows notification left by an earlier run cannot be removed by the app.

## 14. WaqtWise 1.7.2 — full-screen alert without a black screen or a stuttering sound

Requested by the owner (25 November 2026 log, dictated report): after pictures were added as the alert background (1.4.0) the full-screen alert shows an all-black screen for 1–5 seconds before it appears, and the sound stutters during that time. Preflight approved with all recommendations; after the first 1.7.2 build the owner reported the empty screen got longer and sent a second log (`waqtwise_1.log`, 1.7.2 sessions of 29 November to 5 December); the second round of fixes (below) was approved ("موافق") and is **folded into 1.7.2**, which is not published yet (owner, 29 November 2026). Package: on top of 1.7.1.

### Cause (from the two logs and the code)

- First log: on the owner's PC a new window takes 0.3 s (warm) up to 5 s (cold) to ready-to-show, 1.3–8 s (up to 20 s) to finish loading its page, 2.2–10 s to be ready. The alert opened a **new** window at the moment it was due, showed it while its page was loading (the empty screen) and started the sound then (the stutter).
- Second log (1.7.2, first build): of 26 alerts shown, **20 were fast** (painted after a median of 0.16 s, 0.1–0.28 s, from a ready window); **6 came via the 2.5 s timeout after 2.6–9.4 s**, plus two at 1–1.8 s. All slow ones were the first alert after sleep/resume or after 1–2 hours without an alert; alerts 10 minutes apart were fast. The earlier idea that a hidden page does not run `requestAnimationFrame` is **refuted** by the log (20 hidden pages reported "painted").
- Two causes seen in the timings (inferred, not measured stage by stage): (a) in three slow cases the main process itself was blocked for 1.2–2.9 s at the moment of the alert (and the 2.5 s timer fired 3–6 s late), most likely the synchronous `readFileSync` of the picture from a cold, slow disk (the app is installed on D:; the single-picture cache had gone stale); this also freezes the tray and timers; (b) in three others the page did not report "painted" within 2.5 s: the idle ready window's memory came back slowly from disk. Windows made ready after a slow alert took 2–24 s to become ready.
- Measured here in headless Chromium without GPU (environment-specific): the picture shows in 0.18–0.35 s even at 3840×2160; 100 % blur at 4K costs about 0.9 s.

### Changes

- `src/main/alert-window.js`: a **pool of ready windows** (`prepare()`, `prepareLater()`, `prepared()`, `dispose()`): hidden windows, one per screen the alert covers, whose page has loaded and waits. `show()` takes them (a new one only when none is ready), sends the content at once if the page is ready, places a window again only when its screen's bounds changed. A window is shown by `showWin()` when the page says the alert is painted (`painted(webContents, detail)`, IPC `alert-painted`, detail `with|later|none`) or after `SHOW_FALLBACK_MS` = 2500 ms. After an alert closes the next windows are made ready after `PREPARE_AGAIN_MS` = 2000 ms; `dispose()` at quit. New: `warm({ url })` (sends `alert-warm` to the ready windows, never while an alert is on screen) and `refresh()` (sends the content again). Payload has `sinceArrivalMs`. `owns()` includes ready windows. Timings go to the log through the `info` callback (never task text).
- `src/core/reminder-engine.js`: a second timer `WARM_LEAD_MS` = 30 s before the next full-screen alert calls `deps.onUpcomingAlert(target, items)` (once per alert, `warmedFor`); `upcomingAlertItems(target)`.
- `src/main/main.js`: `warmAlert(targetMs, items)` (exported for tests): makes sure the windows exist, `service.prepareAlertPictures(items)`, reads the first picture with `backgrounds.load()` (non-blocking), `alertManager.warm({ url })`, logs "Alert warmed" (items, picture, read, windows, readMs). The same wake-up (`warm({})`) on every system event (resume, unlock). `alertPictureWithoutWaiting(imageId)` is the alert's `getBackground`: the picture if in memory, else `null` now and a background read, then `alertManager.refresh()`. `PREPARE_FIRST_MS` = 20 s after start; IPC `alert-painted` takes the detail; `dispose()` at `before-quit`. `src/main/alert-preload.js`: `painted(detail)`, `onWarm(cb)`.
- `src/main/backgrounds.js`: up to `CACHE_MAX` = 3 full pictures in memory (`cached`, `load` (async, shared), `dataUrl` (blocking, uses the cache)); `remove` forgets one. `src/main/planner/alert-background.js`: `prepareAlertPictures(items)` chooses the picture of each coming alert in advance (kept 10 minutes) and `takeAlertPicture(item)` makes `buildAlertItems` use that choice (also with "random").
- `src/renderer/alert.js`: the alert (text and buttons, solid color) is drawn and reported first (`reportPainted`), the sound starts then (`pendingRing`, at the latest `SHOW_FALLBACK_MS − sinceArrivalMs` after the render); the picture is decoded afterwards (`decodePicture`, `pictureFollows`) and the alert is drawn again with it, fading in (`fadePicture`, CSS `.alert-picture.entering`); a picture warmed in advance (`onWarm`) is in the first drawing, no fade. `src/renderer/alert-view.js` reuses the picture element for the same url and fades a new one in.
- Cost: one extra hidden window per screen the alert covers, kept while the app runs; up to three pictures in memory. If memory matters, a setting to turn the ready windows off is the next step.

### Verification (Node 22.23.5, Linux, no Windows)

- Baseline (1.7.1 state): `node --test` 584 tests, 577 pass, 0 fail, 7 skipped (Adhan); `tools/ui-check.js` 95 steps. First 1.7.2 build: 594 tests, 587 pass; 96 steps.
- Final 1.7.2: `node --test` **601 tests, 594 pass, 0 fail, 7 skipped** (same Adhan skips). New: `tests/alert-ready.test.js` (8), `tests/alert-warm.test.js` (6: engine warning timer, picture cache and async read, advance choice of the picture, warm/refresh/painted detail) and two main tests (windows made ready and used; warm flow with the picture in the first drawing) plus one for "only an alert page can say painted". Expectations changed: the picture test now expects the first drawing without picture and a second with it; preload surface (`onWarm`, `painted`). `tools/ui-check.js`: **96 steps passed** (the picture step now checks: reported before the decode, the picture fades in, the same element after a redraw, a warmed picture in the first frame without fade). `tests/version.test.js` and `tests/docs.test.js` pass; site rebuilt.

### Not verified (needs Windows) — checklist item 59

Whether the black screen and the stutter are gone after sleep or long idle, the real delay until the alert and the sound, whether "Alert warmed" appears 30 seconds before and `afterMs` stays small, the look of the picture fading in after the alert, several screens and plugging a screen, the memory of the ready windows and cached pictures, and quitting from the tray with ready windows. Owner question not answered yet: is D: (where the app is installed) an HDD or external drive; a faster disk would help further. A cheaper blur (render from a smaller copy) is not done: it changes the look and is only worth it if the log shows the picture drawing itself is slow.

### Remaining

Open: checklist items 44–56 and 59. 1.7.2 was handed to the owner for upload; its publication is not confirmed. The owner asked to study the splash and the opening and closing of the app (when the splash appears, re-splash after a notification or sleep, faster open and close); the study and a proposal for 1.7.3 were delivered in the chat (analysis of `waqtwise.log`: no window re-creation inside a session in 52 sessions; first open after each boot or notification click creates the window; proposals: prepare the main window hidden after login, skip the splash when it is ready, no minimum for notification or tray opens, log lines for why a window was created and why a session ended) and the owner moved this work to after the alert fix, its questions are still unanswered.

## Appendix A. Complete archive inventory

The paths below are relative to the archive root. The inventory below is the 1.6.2 archive (241 files and 17 explicit directory entries); 1.7.0 adds `src/core/custom-sounds.js`, `src/main/planner/custom-sounds.js`, `src/main/sound-files.js` and `tests/custom-sounds.test.js` (245 files); 1.7.1 adds `src/renderer/splash-boot.js`, `tests/splash.test.js` and `tests/missed-list.test.js` (248 files); 1.7.2 adds `tests/alert-ready.test.js` and `tests/alert-warm.test.js` (250 files), including hidden configuration, tests and assets.

```text
.github/
.github/ISSUE_TEMPLATE/
.github/ISSUE_TEMPLATE/bug_report.yml
.github/ISSUE_TEMPLATE/config.yml
.github/ISSUE_TEMPLATE/feature_request.yml
.github/dependabot.yml
.github/pull_request_template.md
.github/workflows/
.github/workflows/build.yml
.github/workflows/lockfile.yml
.github/workflows/pages.yml
.github/workflows/release.yml
.github/workflows/test.yml
.github/workflows/ui-check.yml
.gitignore
CODE_OF_CONDUCT.md
CONTRIBUTING.md
LICENSE
NOTICE.md
PRIVACY.md
README.ar.md
README.md
SECURITY.md
THIRD_PARTY_NOTICES.md
build/
build/icon-256.png
build/icon.ico
build/icon.png
build/installer.nsh
docs/
docs/ACCEPTANCE_CHECKLIST.md
docs/CHANGELOG.md
docs/CODE_SIGNING_POLICY.md
docs/DATA_FORMAT.md
docs/DEVELOPMENT.md
docs/PUBLISHING.md
docs/TODO.md
docs/UI_REVIEW.md
docs/USER_GUIDE.ar.md
docs/USER_GUIDE.md
docs/WINDOWS_WARNING.ar.md
docs/WINDOWS_WARNING.md
docs/images/
docs/images/daily-arabic-top.webp
docs/images/daily-arabic.webp
docs/images/daily-dark-top.webp
docs/images/daily-light-top.webp
docs/images/daily-light.webp
docs/images/free-list.webp
docs/images/fullscreen-alert.webp
docs/images/logo.png
docs/images/menu.webp
docs/images/routines.webp
docs/images/settings-daily-view.webp
docs/images/settings-fullscreen.webp
docs/images/settings-prayer-times.webp
docs/images/social-preview.png
docs/images/statistics-top.webp
docs/images/statistics.webp
docs/images/task-details.webp
docs/images/task-form-prayer.webp
docs/images/task-form-relative.webp
docs/images/task-form-repeat.webp
docs/images/task-form.webp
docs/images/welcome.webp
package-lock.json
package.json
site/
site/app.js
site/ar.html
site/assets/
site/assets/icon-256.png
site/assets/logo.png
site/assets/screens/
site/assets/screens/daily-arabic-top.webp
site/assets/screens/daily-arabic.webp
site/assets/screens/daily-dark-top.webp
site/assets/screens/daily-light-top.webp
site/assets/screens/daily-light.webp
site/assets/screens/free-list.webp
site/assets/screens/fullscreen-alert.webp
site/assets/screens/menu.webp
site/assets/screens/routines.webp
site/assets/screens/settings-daily-view.webp
site/assets/screens/settings-fullscreen.webp
site/assets/screens/settings-prayer-times.webp
site/assets/screens/statistics-top.webp
site/assets/screens/statistics.webp
site/assets/screens/task-details.webp
site/assets/screens/task-form-prayer.webp
site/assets/screens/task-form-relative.webp
site/assets/screens/task-form-repeat.webp
site/assets/screens/task-form.webp
site/assets/screens/welcome.webp
site/assets/social-preview.png
site/code-signing.html
site/config.js
site/favicon.ico
site/guide-ar.html
site/guide.html
site/index.html
site/licenses.html
site/notice.html
site/privacy.html
site/security.html
site/style.css
site/windows-warning-ar.html
site/windows-warning.html
src/
src/core/
src/core/WORLD_CITIES_SOURCE.md
src/core/alert-background.js
src/core/cities.js
src/core/custom-sounds.js
src/core/data.js
src/core/free-tasks.js
src/core/i18n-ar.js
src/core/i18n.js
src/core/index.js
src/core/layout.js
src/core/limits.js
src/core/pomodoro.js
src/core/prayer-adapter.js
src/core/prayer-trends.js
src/core/random-notes.js
src/core/recurrence.js
src/core/reminder-engine.js
src/core/reminders.js
src/core/routine-engine.js
src/core/routine-stats.js
src/core/routines.js
src/core/settings.js
src/core/snooze.js
src/core/stats.js
src/core/task-info.js
src/core/tasks.js
src/core/time.js
src/core/world-cities.json
src/core/world.js
src/core/zones.js
src/main/
src/main/alert-preload.js
src/main/alert-window.js
src/main/backgrounds.js
src/main/icon.ico
src/main/logger.js
src/main/main.js
src/main/planner/
src/main/planner/alert-background.js
src/main/planner/custom-sounds.js
src/main/planner/data-transfer.js
src/main/planner/day-view.js
src/main/planner/free-tasks.js
src/main/planner/history.js
src/main/planner/missed-alerts.js
src/main/planner/pomodoros.js
src/main/planner/routines.js
src/main/planner/settings-categories.js
src/main/planner/task-form.js
src/main/planner/undo.js
src/main/planner/util.js
src/main/preload.js
src/main/recovery.js
src/main/service.js
src/main/sound-files.js
src/main/store.js
src/main/taskbar-theme.js
src/main/toast.js
src/main/tray-icon-black.png
src/main/tray-icon-black@1.5x.png
src/main/tray-icon-black@2x.png
src/main/tray-icon-black@3x.png
src/main/tray-icon-white.png
src/main/tray-icon-white@1.5x.png
src/main/tray-icon-white@2x.png
src/main/tray-icon-white@3x.png
src/main/tray-icon.png
src/main/tray-icon@1.5x.png
src/main/tray-icon@2x.png
src/main/tray-icon@3x.png
src/main/tray.js
src/renderer/
src/renderer/alert-view.js
src/renderer/alert.css
src/renderer/alert.html
src/renderer/alert.js
src/renderer/app.js
src/renderer/city-picker.js
src/renderer/dom.js
src/renderer/fonts-arabic/
src/renderer/fonts-arabic/LICENSE-IBMPlexSansArabic.txt
src/renderer/fonts-arabic/ibm-plex-sans-arabic-bold.woff
src/renderer/fonts-arabic/ibm-plex-sans-arabic-regular.woff
src/renderer/fonts-arabic/ibm-plex-sans-arabic-semibold.woff
src/renderer/form.js
src/renderer/free.js
src/renderer/index.html
src/renderer/logo-large.png
src/renderer/logo.png
src/renderer/pomodoro.js
src/renderer/routines.js
src/renderer/settings.js
src/renderer/sounds.js
src/renderer/splash-boot.js
src/renderer/stats.js
src/renderer/styles.css
tests/
tests/a11y.test.js
tests/alert-background.test.js
tests/alert-settings.test.js
tests/alert-ready.test.js
tests/alert-warm.test.js
tests/alerts.test.js
tests/backups.test.js
tests/city-week.test.js
tests/custom-sounds.test.js
tests/docs.test.js
tests/dst-child.js
tests/dst.test.js
tests/free-tasks.test.js
tests/hardening.test.js
tests/helpers.js
tests/history.test.js
tests/i18n.test.js
tests/lateness.test.js
tests/missed-list.test.js
tests/logger.test.js
tests/main.test.js
tests/packaging.test.js
tests/performance.test.js
tests/pomodoro.test.js
tests/prayer-adapter.test.js
tests/prayer-trends.test.js
tests/random-notes.test.js
tests/recurrence.test.js
tests/reminder-engine.test.js
tests/reminders.test.js
tests/reset-history.test.js
tests/review-batch1.test.js
tests/routines.test.js
tests/save-status.test.js
tests/service.test.js
tests/splash.test.js
tests/stats.test.js
tests/store-resilience.test.js
tests/task-info.test.js
tests/task-relative.test.js
tests/taskbar-theme.test.js
tests/tasks.test.js
tests/toast.test.js
tests/tray-menu.test.js
tests/ui-style.test.js
tests/undo-snooze-hint.test.js
tests/version.test.js
tests/world-cities.test.js
tests/zone-fold.test.js
tests/zones.test.js
tools/
tools/build-site.py
tools/build-world-cities.py
tools/copy-fonts.js
tools/i18n-scan.js
tools/make-screenshots.js
tools/set-version.js
tools/shots-to-webp.py
tools/ui-check.js
tools/ui-harness.js
tools/ui-seed.js
```
