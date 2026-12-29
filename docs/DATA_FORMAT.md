# WaqtWise Backup File Format

A full backup (Settings -> Backup, since 1.10.0) is one zip file:

- `data.json`: the JSON below;
- `sounds/<id>.snd`: the sounds in `settings.customSounds`, as they were added;
- `pictures/<id>.jpg`: the pictures in `settings.alertBackground.images` (their small copies are made again on restore).

Only files with an id from `data.json` are read; everything is checked (CRC, kind of file, size) before anything is replaced. A sound or
picture that was already missing when the backup was made is left out of the list on restore. Everything may also stand inside one folder in
the zip. Backups of 1.9.1 and older are the JSON alone (`.json`) and still open: the sounds of this computer stay then. Version 1:

```json
{
  "app": "waqtwise",
  "formatVersion": 1,
  "exportedAt": "2026-10-04T10:00:00.000Z",
  "settings": {},
  "categories": [{ "id": "cat-work", "name": "Work", "color": "#3b82f6" }],
  "tasks": [],
  "freeTasks": [],
  "routines": [],
  "statsHistory": { "through": null, "days": {} }
}
```

- `formatVersion` is checked on import. A file with a NEWER version than the app understands is refused with a
  friendly message; older versions will be converted step by step by future versions of the app.
- Import replaces the planner data and settings from the export. A setting that is
  not in the file (`startWithWindows` and `autoUpdateCheck` included) stays as it is. The reminder and routine
  engine state of this computer is kept. Invalid tasks or categories are skipped and reported.
- Task definitions save their input duration. End times, zones, occurrences and
  prayer times are derived for the live planner. `statsHistory` separately keeps
  the measurements of finished days.

## Task

```json
{
  "id": "uuid",
  "title": "Gym",
  "start": { "mode": "fixed", "time": "09:00" },
  "durationMinutes": 60,
  "date": null,
  "recurrence": {
    "startDate": "2026-10-02", "frequency": "weekly", "interval": 1, "weekdays": [5],
    "end": { "type": "never" }
  },
  "reminders": { "enabled": true, "offsets": [15, 0] },
  "priority": "Medium",
  "categoryId": "cat-health",
  "notes": "",
  "exceptions": ["2026-11-13"],
  "additions": ["2026-11-14"],
  "overrides": { "2026-10-09": { "start": { "mode": "fixed", "time": "08:00" } } },
  "completions": { "2026-10-02": true }
}
```

- `start`: `{ "mode": "fixed", "time": "HH:MM" }` (24-hour),
  `{ "mode": "prayer", "prayer": "fajr|dhuhr|asr|maghrib|isha", "direction": "before|after", "minutes": 10 }`, or
  `{ "mode": "task", "taskId": "...", "point": "start|end", "direction": "before|after", "minutes": 15, "fallbackTime": "HH:MM" }`
  (starts relative to another task's start or end on the same date; `fallbackTime` is used, with a warning,
  on days when that task has no occurrence).
- `continuedFrom` (optional): the id of the task this one was split from by a "This and following" edit.
  Tasks that follow the original keep following the later part through this link.
- `date`: the calendar date of the start time for one-off tasks; `null` for repeating tasks.
- `recurrence`: `null` for one-off tasks. `frequency` is `daily`, `weekly`, `monthly` or `yearly`; see
  `src/core/recurrence.js` for every field (weekday lists, monthly modes, yearly modes, end rules).
- `exceptions`, `additions`, `overrides` and `completions` are keyed by occurrence date (`YYYY-MM-DD`).

## Full-Screen Alert Buttons

`settings.alertAppearance.buttons` = `{ snooze, open, done }` (true/false, all true by default) chooses which of the buttons **Snooze**, **Open Task** and **Mark as Done** the full-screen alert shows. **Got It** has no switch and is always shown, so the alert can always be closed (Enter and Esc also close it). The choice is for every task. The "Details Shown" choices (`show`: time, duration, zone, category, priority, and `notes.show`) work the same way. Older files without `buttons` get all three.

## One Note at Random

`settings.alertSoundStopMinutes` (1.5.0): 0 (the repeating alert sound plays until a button is pressed) or 1 to 10 (it stops by itself after that many minutes; the alert stays).

`settings.alertBackground` (1.4.0) = `{ mode: "color"|"images", images: [{ id, name }], pick: "fixed"|"random", fixedId, blur: 0-100, dim: 0-80, panel: "none"|"glass", glassBlur: 0-100, glassDim: 0-80, position: "center"|"bottom", style: "own"|"theme", useFor: "all"|"chosen", routines: "default"|"color" }` (`blur`, `dim`, `glassBlur` and `glassDim` in steps of 10; `glassDim` and `routines` since 1.5.0: how dark the glass panel is, and whether routine alerts follow the setting or keep the solid color; `style` since 1.9.0: with a picture, the person's own colors, font and text position (as before, also in files without it) or the arrangement of the theme; at most 20 pictures; `id` is 16 to 40 letters `a-f` and digits). The pictures themselves are copies (made smaller, JPEG) in the `backgrounds` folder next to `data.json` (`<id>.jpg` and a small `<id>-thumb.jpg`); they are in a full backup (see the top), and a picture whose file is missing is simply not shown. Older files get the solid color. A task's own choice is `reminders.background` = `"default"` (as in Settings), `"image"` or `"color"` (it can differ per occurrence like the other reminder options).

`settings.customSounds` (1.7.0) = `[{ id, name }]`, at most 20: the sounds the person added (Settings → Sounds → My Sounds). `id` is 16 to 40 hex characters; `name` is the file name without its extension. The audio files are copies kept in the app's data folder (`sounds/<id>.snd`) and are in a full backup (see the top). A file stays while the settings or an automatic copy point to it. `settings.alertSound` is a built-in alert sound or an `id` from this list (an id that is not in the list becomes `bell`). A file without `customSounds` loads with an empty list.

`reminders.sound` (1.7.0), per task and per occurrence like the other reminder options: `"default"` (the sound in Settings; also when the field is missing), a built-in sound (`bell`, `alarm`, `rising`, `pulse`, `chime`, `pop`, `ding`, `sparkle`), `"off"`, or the `id` of one of the person's sounds. It applies to the full-screen alert only. A sound that is no longer in the list rings with the Settings sound.

In the task form, with the full-screen alert on, **Show One Note at Random** is saved as `reminders.randomNotes` (true/false; it can differ per occurrence like the other reminder options). The notes are split on `;` or `؛`, blanks are dropped, and the full-screen alert shows one message. Every message is shown once before any is repeated (never the same one twice in a row), and the same message stays when the alert is only shown again on the same day; after **Snooze** the alert comes back with a different message. With only one message the notes are shown as written. Everywhere else (details, edit form) the notes are shown whole. What was shown last is kept in `data.json` as `noteRotation` (`{ taskId: { sig, dateKey, index, used } }`); it is not part of the export file, and it starts over when the notes are changed.

## Saved statistics (`statsHistory`)

`{ through: 'YYYY-MM-DD', days: { 'YYYY-MM-DD': [[taskId, dateKey, title, categoryId, minutes, done, startMs, zone, completedMs], ...] } }` keeps the numbers of finished days, so the past stays fixed when tasks are edited or deleted. It is part of the export file. On import, a file that has it **replaces** the saved statistics on this computer (they belong to the imported tasks); an older file without it leaves them as they are. `completedMs` (the moment the task was ticked, or `null`) is the 9th item; rows saved by older versions have 8 items and the app then reads the tick time from the task. Damaged days are skipped.

`since` (`'YYYY-MM-DD'`, since 1.12.0, only there after **Erase the Completion History**) is the first day that counts: days before it are never worked out again from the tasks, for tasks and for routines. Restoring an automatic copy with another `since` than this computer has brings the statistics of the copy; otherwise the statistics of this computer stay.

## Routine

A routine repeats several times a day inside a time window (for example
"every 2 hours 30 minutes, 08:00 to 20:00"). It lives in `routines` and has no task
zone. The **Routines** statistics card derives its results from scheduled slots
and saved completions. A file without `routines` loads with an empty list.

```json
{ "id": "…", "title": "Drink water", "notes": "", "categoryId": null,
  "from": "08:00", "to": "20:00", "everyMinutes": 150, "weekdays": [0, 1, 2, 3, 4, 5, 6],
  "alerts": { "notification": true, "fullScreen": false }, "randomNotes": false, "quietAfterPrayerMinutes": 0, "notifyBeforeMinutes": 0, "skipDuringTasks": [], "enabled": true,
  "completions": { "2026-10-19": [480, 630] }, "createdAt": "2026-10-13T08:00:00.000Z" }
```

`from` and `to` are 24-hour clock times (if `to` is earlier than `from` the window runs past midnight); the times are `from`, `from + everyMinutes`, … up to and including `to`. `weekdays` are the days the window starts on (0 = Sunday). `quietAfterPrayerMinutes` (0 to 60, 0 = off): a time that falls from a prayer's call until that many minutes later rings when that period ends. `notifyBeforeMinutes` (0 to 120): the notification comes that many minutes before each time (the full-screen alert stays exact). `skipDuringTasks`: ids of tasks (up to 20); a time that falls while one of them is running does not ring. `randomNotes`: the full-screen alert shows one of the notes (separated by `;`) each time. `completions` lists, for each date, the times already ticked as minutes after midnight (kept for 400 days). `routineState` (what already rang, snoozed reminders) is only in `data.json`, not in the export file.

## Removed: Pomodoro (1.3.0 to 1.7.3)

Files made by these versions can have `pomodoros`, `pomodoroLog`, `settings.alertBackground.pomodoro` and the id `pomodoro` in `settings.statsCharts`. They are ignored when a file is loaded or imported, without a warning, and are not written again. Everything else in the file is kept.

## Free Task

The Free To-Do list is a checklist of tasks that have no time. It has no reminders, no zone and no statistics. A file without `freeTasks` (made by an older version) loads with an empty list.

```json
{ "id": "…", "title": "Renew ID", "notes": "", "priority": "Low|Medium|High", "categoryId": null,
  "durationMinutes": null, "done": false, "createdAt": "2026-10-13T08:00:00.000Z" }
```

`priority`, `categoryId` and `durationMinutes` (`null` or 1 to 10080) are from 1.9.1 and older: they are kept, but the app does not show them any more. The order of the list is the order shown.

## Full-Screen Alert

- Each task's `reminders` object may contain `"fullScreen": true` (missing means off). Single-occurrence edits in
  `overrides` can carry their own `reminders`, so one day can differ.
- `settings.autoUpdateCheck` (default `false`): ask GitHub once a day for a newer version. The time of the last check is in `update.json` in the data folder (`{ "checkedAt": milliseconds }`), not in the export file.
- `settings.look` (`"breeze"`, `"sky"`, `"desk"`, `"dial"` or `"columns"`, default `"breeze"`): the theme. `settings.theme` is light or dark: `"system"` (as Windows, the default), `"sun"` (light from sunrise to sunset; since 1.11.0, an older version reads it as `"system"`), `"light"` or `"dark"`. A file without `look`, or with an unknown one, gets `"breeze"`.
- `settings.alertOwnLook` (true/false, default false, since 1.9.1): a ready-made look was chosen for the full-screen reminder, so no theme draws it even when its colors are the default ones (*Dark*). A file without it gets false.
- `settings` contains `trayIcon` (`"normal"` or `"monochrome"`, default `"normal"`: the icon near the clock; a file without it gets `"normal"`), `fullScreenAlerts`, `fullScreenDefaultForNewTasks`, `alertScreens` (`"all"` or `"main"`) and
  `alertAppearance` (colors as `#rrggbb`, `fontFamily`, `alignment`, and the groups `name`, `notes` and `show`).
  Missing or invalid values are replaced by the defaults when a backup is imported.

## Settings Added in This Version

- `lateAfterMinutes` (0-10080, default 60): a done task is *late* when it was ticked more than this many minutes after its start time. It only affects the lateness charts in Statistics.
- `statsCharts` (list of chart ids, in the order shown): the charts of Statistics and of Prayer Times & Zones. `statsShort` (true, since 1.13.0): a file without it is from an older version, and a full `statsCharts` in its old default order is replaced once by the short default list; any other list is kept.
- `taskInfo` (object of 14 true/false keys): which details each task row shows in the Daily View. Keys: `time`, `endTime`, `duration`, `priority`, `category`, `status`, `conflicts`, `repeat`, `startRule`, `reminders`, `fullScreen`, `notes`, `continues`, `backupStart`. Default: all on except `endTime`, `repeat`, `startRule`, `reminders`, `fullScreen`, `notes`. It only changes how rows look; no task data changes.
- `collapseZones` (true/false, default true): Daily View shows a zone with no tasks, and on today a zone that is over with all tasks done, as one line. Only changes how the page looks.
- `showPageScrollbar` and `showListScrollbars` (true/false, default false): show the scroll bar of the main window, and the ones of the windows, menus and lists inside the app. Only change how the page looks; a file without them gets false.
- `countryCode` (two capital letters, or null): the country of the city in use. `"EG"` with `useCustomCity` false means Egypt's built-in list (`cityName`); another country means a city chosen from the world list and kept in `customCity`; null means a city typed in by hand. Files from older versions with a typed-in city get null.

`settings.useCustomCity` (true/false) and `settings.customCity` (`null` or `{ "name", "latitude", "longitude", "timeZone" }`,
the time zone being an IANA name such as `Asia/Riyadh`). An invalid city is dropped when a backup is imported.
`settings.language` (`"en"` or `"ar"`) is the language of the app. Task titles, notes and category names you typed are never translated; the built-in category names, zone names and all other texts are translated when shown.

`settings.weekStart` (6, 0 or 1) is also used to count the weeks of tasks that repeat every 2 or more weeks.

## Local Saved Data File

`data.json` stores the planner data, including `statsHistory`, and local state.
Current exports also include `statsHistory`. See [Saved statistics](#saved-statistics-statshistory)
for its structure and how import handles older exports. Restoring one of the
local backups retains the current accumulated statistics (unless the history was erased in between, see `since`) and the current reminder
and routine engine state. Automatic copies of `data.json` are kept in the
`backups` folder next to it (`data-YYYY-MM-DD.json`: only the newest; `before-import-*.json`,
`before-restore-*.json`, `before-reset-*.json` and `before-damage-*.json`: the last 5 of each). `before-damage` is the last daily copy,
renamed when the data file was lost or damaged and the app started empty. Import, restore and erasing the history stop if the required safety copy cannot be saved.
Safety copies capture the current in-memory data. A genuinely empty planner can import without a safety copy.
Sound and picture files are retained while current settings or a recoverable local backup references them.
The `logs` folder next to it holds the diagnostic log (`waqtwise.log`, rotated to `waqtwise.log.1` and `.2`; 256 KB each at most).
It records app events only (start-up, page loading, sleep / wake, renderer crashes and repairs), never planner data; it is not part of the
export file and is not data the app reads.

## Limits

Numbers are checked when a task is saved and when a data file is loaded (a task or a part that fails is skipped with a message, never trusted): task duration 1 to 10080 minutes (7 days); "minutes before or after a prayer or task" and reminder times 0 to 10080; "every N" 1 to 999; "after N occurrences" 1 to 9999; at most 20000 tasks and 5000 free tasks per file; a title of at most 200 characters. `data.json` in a backup (and an older `.json` backup) is at most 32 MiB, measured in UTF-8 bytes, for saving and restoring. The limits are in `src/core/limits.js`.


## State.json (Reminder Bookkeeping)

Next to `data.json` the app keeps `state.json`: the small reminder bookkeeping (`delivered`, `snoozed`, `lastTickAt`), written about once a minute. Before this, the whole data file was rewritten every minute. Every full save writes it too, and when the app starts the content of `state.json` is used for `reminderState` (the copy inside `data.json` is the fallback if the small file is missing or damaged). It is not part of the export file and is not copied into the daily backups; deleting it is harmless (a reminder may be shown a second time at most).

## Limits (Checked When Saving and When Reading a File)

- A task title: at most 200 characters (a longer one in an old file is shortened, the task is kept). Notes: at most 20000 characters (cut, not refused).
- One task keeps at most 3660 dates in each of `exceptions`, `additions`, `overrides`, `completions` and `completedAt` (about 10 years); the newest are kept.
- A task lasts at most 7 days. `data.json` has `version`: a file with a higher number than the app knows is refused (never opened and overwritten).
