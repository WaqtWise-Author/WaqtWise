# What Changed in Each Version

The version number is in `package.json` (`version`). The installer file is named after it: `WaqtWise-Setup-<version>.exe`.
Before a release: raise the number, add a section here, then build ("Build Windows installer" on GitHub).

## Next version (not released yet)

Fixed
- When WaqtWise opens with reminders missed while the computer was off, the minimize, restore and close buttons no longer stand out: they keep the color of the splash while it is there, and darken together with the page when the list appears. The same when the window comes back from the tray.
- Dial: the three window buttons stood in a white box over the splash.

## 1.13.0

Changed
- **Statistics starts with the important charts only**: Completion Rate, Current Streak and Done on Time at the top, then Done vs Planned, By Zone, Needs attention and the month as a heat map. All the others are one click away in **Manage**.
- After the update a list of charts you never changed becomes this short one, once. If you added, removed or moved a chart yourself, your list stays as it is.
- **Manage** has two buttons: **Default Charts** brings the short list back, **Show All** shows every chart.

Fixed
- The button that closes **Manage** read "منجزة" (a finished task) in Arabic.

## 1.12.0

New
- **A clock for every time field** (the start time and the backup start time of a task, From and To of a routine), in the look of the theme: choose the hour on its face, then the minute; drag for any minute, or use − and +. You can also type the time: 9:30, 930, 9:30 pm or 21:30. The task window has one field in place of three lists, and in Arabic the routine window says ص and م.
- **Delete** beside every automatic copy (Settings → Backup).
- **Erase the Completion History** (Settings → Backup → Start Again): erases what was done and not done on the days before today, with the statistics, streaks and lateness of tasks and routines and the missed reminders. The statistics start again from today. Your tasks, routines, settings and what you ticked today stay; you can also choose to delete the old tasks that do not repeat. A copy is saved first, and restoring it brings everything back, the statistics too.

Changed
- WaqtWise keeps one daily copy in place of seven: the new one takes the place of the one before it, after it is safely saved. **After the update the older daily copies are deleted**; the copies made before a restore stay.
- If the data file is ever lost or damaged and the app starts empty, the last daily copy is put aside under its own name, so a new one never replaces it.

Fixed
- Dial: the chosen days in the routine window and in Settings could not be read.

## 1.11.0

New
- **Light and dark with the sun** (Settings → Themes → Light or Dark): **Automatic** is light from sunrise to sunset in your city and dark at night, **Follow Windows** does as Windows is set, and **Manual** stays on Light or Dark. It works in every theme. Nothing changes until you choose it.
- The sun and moon button at the top of the window is a choice by hand: when it ends *Automatic* or *Follow Windows* a message says so, with a button to go back.
- **A calendar of the app's own** in every date field (Daily View, the task window, Statistics): it has the colors, letters and shapes of the theme, light or dark, starts the week on your day, and reads right to left in Arabic. Click its title to choose a month or another year. Typing a date works as before.

Changed
- Daily View: the date and the two arrows around **Today** stand in one row over the seven days, exactly as wide as they are, in every theme.

Fixed
- Sky at night: the arrows, *Today*, the date, the periods of Statistics and the close button of the task window were as dark as the sky behind them. They are white there now.

Documents
- The guides, the README and the website show the five themes and the new look of the Daily View, with new pictures.

## 1.10.0

New
- **A full backup in one zip file** (Settings → Backup): tasks, free tasks, routines, statistics and every setting, with the sounds and pictures you added inside it. On another computer, or after reinstalling Windows, one file brings everything back.
- **Restore from a File** first shows what is in the backup (its date, and how many tasks, sounds and pictures) and asks. A damaged file is refused and nothing changes. Backups from older versions (`.json`) still open; they have no sounds and pictures in them.
- The copies WaqtWise makes by itself are listed apart, under **Automatic Copies**, so they are not mistaken for the files you saved.

Changed
- **The Free To-Do List is a simple checklist** in two columns, *To Do* and *Finished*. Type and press Enter to add, tick to finish, click a name to change it, drag to reorder. The number beside its name in the menu, scheduling, priority, category and duration are gone. Notes you already wrote stay.
- Restoring a backup brings back every setting, also *Start with Windows* and the daily update check.
- The name and icon of the app are gone from the bar at the top of the window.

Fixed
- A sound you removed can come back with an automatic copy that still uses it (before, only its name came back).

## 1.9.1

Improved
- Settings → Full-Screen Reminder → Ready-Made Looks: in Sky, Desk, Dial and Columns the first button is **The Theme’s Look**, which gives the reminder back to the theme.

Fixed
- When WaqtWise was behind another window, the click that brought it to the front was sometimes lost: a page in the list, or a task, did not open until the second click.
- Choosing another day while the page was being refreshed no longer brings you back to today.
- Desk: a double click on *Mark as Done* beside the day could mark the next task too, and on *Duplicate* made two copies.
- Desk: the details beside the day jumped back to the top every 30 seconds while you were reading or using the keyboard, and *Not Done* could be missing after the window was hidden.
- Desk: the month at the side follows *First Day of the Week* at once.
- Desk: with *Light or Dark* on System, the full-screen reminder was light even when Windows was dark.
- Sky, Desk, Dial and Columns: the ready-made look **Dark** for the full-screen reminder can be chosen.
- Columns: the end time (when it is switched on) and *next day* are shown, a task made from a short free time is not longer than that time, and the line of now is there in a short gap too.
- Sky: the sky has the right colors as soon as the window comes back, no stars stand over a morning in the task form, the selected missed reminder is marked when you use the keyboard, and in Arabic a zone's row begins with its first task.
- Sky, reminder over your picture: near Fajr the sun was outside the screen on 16:10, 3:2 and 5:4 screens.
- Sky and Dial: on 5:4 and 4:3 screens the reminder shows the whole task name and every button when the snooze choices are open.
- Settings → Sounds says where the sound of the Windows notifications is.

## 1.9.0

New
- **Themes (Settings → Themes).** A theme changes the look of every page and window at once. **Breeze** is the look WaqtWise always had and stays the default. **Sky** is new: the sky of the moment at the top of every page, your day as a line from Fajr to Fajr with the sun or the moon at now, the current zone open and the others as lines that open, the pages as a row at the top, and suns in Statistics that stand higher the more you finished. Each theme works in light and dark, in English and Arabic.
- In Sky, **Add a Task to This Zone** starts a task inside that zone.
- **Desk**, a third theme: a quiet, compact list. The pages and a month calendar at the side, the day as one list, and the chosen task's details beside it instead of in a window. The zones are a table with the days in Statistics.
- **Dial**, a fourth theme: the day around a 24-hour clock with noon at the top, the zones as a ring, the tasks inside it and the hand at now. The clock is beside the New Task form too, and Statistics has a ring for each zone and each day.
- **Columns**, a fifth theme: five full-height columns in strong colors. The free time between the tasks is a button that starts a task exactly there.
- The full-screen reminder follows the theme only while you have not changed its look.
- **Your picture with the theme's look** (Settings → Full-Screen Reminder → Background → **Look With a Picture**): the reminder can keep your own picture and be arranged by the theme. Sky draws the way of the sun over it, Desk puts the words on a glass panel at the side with the day under them, Dial draws the ring of zones around a glass circle, and Columns has a panel in the color of the zone. Blur, darkening and glass are still yours. Nothing changes until you choose it.

Improved
- **Settings is divided into pages** with a list at the side, instead of one very long page: Themes and General, then Prayer Times, Days & Tasks and Categories, then the three pages about reminders, then Updates and Data. Every setting is still there. *Application* is gone: its settings are in General, Days & Tasks and Updates; what the Daily View shows is in Days & Tasks; Open Log Folder is in Updates.

Fixed
- The first-start screen ("Let's Set Up Your Day") covers the window again, with the logo beside the choices.
- The box where you type your city looks like the other boxes.
- Statistics in Arabic: the percentages of *Completion Trend* are inside the chart, and the times in *Lateness by Zone and Category* no longer run into the text beside them.
- Settings → Full-Screen Reminder: with your own picture and a glass panel, the small preview showed the picture behind the glass mirrored. It now looks like the real reminder, in every theme.
- The full-screen reminder in Arabic: the dots and tails under the last line of the task name and of the notes were cut off.
- The sample of the full-screen reminder in Settings writes its duration in Arabic when the app is in Arabic.

## 1.8.0

New
- **Update from inside WaqtWise (Settings → Application → Updates).** **Check for Updates** asks GitHub for the newest version and shows what is new; **Download the Update** and **Restart and Update** are separate buttons, so nothing is downloaded or installed without you. Your tasks and settings stay.
- **Check once a day** is a switch beside it, off at first: a notification tells you when there is a newer version.
- WaqtWise uses the internet for this only, and only when you ask. Nothing about you or your computer is sent. Importing a backup never switches the daily check on.
- This version has to be installed by hand once; the ones after it can come from the button.

Improved
- **A clearer Monochrome Icon near the clock** (Settings → Application → Tray Icon): a ring in five parts, one for each zone, with clock hands inside. In the earlier one the clock hand ran into the W at small sizes. The Normal Icon is unchanged.

Removed
- **Pomodoro is gone** (new in 1.3.0): its page in the menu, the timer at the top of the window and in the tray, its alerts, its card in Statistics and its choice under Full-Screen Reminder → Background.
- The other Statistics cards stay as you chose and ordered them.
- Saved data: the Pomodoros and their focus time are not kept. They leave `data.json` at the first save after the update; the daily copies in the `backups` folder still have them until those are replaced (7 days). Older files and exports load as before (see `docs/DATA_FORMAT.md`).

## 1.7.3

New
- **Scroll bars are hidden, and you choose which ones to see (Settings → Application → Scroll Bars).** One switch is for the scroll bar of the main window, the other for the ones of the windows, menus and lists inside the app. Both are off at first, also after an update. Only the bar is hidden: the mouse wheel, the touchpad and the keyboard still scroll.
- **Prayer Times & Zones is a page of its own in the menu.** The two charts *Prayer Time Over Time* and *Zone Length Over Time* moved there from Statistics. It shows the whole year at first, and past or future weeks, months, years or a range of up to 800 days.

Improved
- **Faster**: the Daily View, the yearly free-time chart, the background check for reminders and saving do less work. The app's own data file is smaller because it is written without extra spaces; exported backups look the same as before.
- Electron 45.6.1.

Fixed
- **The window buttons darken with the page.** When a window opened inside the app, everything behind it went dark except the minimize, restore and close buttons, which stayed bright. They now take the same shade, in the light and the dark theme, and go back to normal when it closes. Scroll bars that are switched on darken too.
- In the task form, a late preview no longer clears the message that says why a task could not be saved.
- The average time of Isha in the yearly chart is right when it falls after midnight on some days.
- Saved data: no format change. Two new settings, `showPageScrollbar` and `showListScrollbars` (see `docs/DATA_FORMAT.md`).

## 1.7.2

Fixed
- **No black screen before a full-screen alert, and no stuttering sound.** `waqtwise.log` showed that on a slow or idle PC a new window takes 1 to 8 seconds (sometimes more) to load its page. A full-screen alert opened a new window at the moment it was due, was shown while its page was still loading (an empty screen), and started its sound at the same time (so it stuttered). Now:
  - The alert windows are made ready in advance, hidden, a little after the app starts (and again after each alert closes), so an alert does not wait for a window to load. This keeps one extra hidden window for each screen the alert covers (about the memory of one more small window).
  - The window is shown when the alert (its text and buttons) has been drawn, not when the picture is ready; if that takes more than 2.5 seconds it is shown anyway, so an alert is never lost.
  - The picture follows: it is decoded after the alert is on screen and fades in. Nothing waits for it, so there is no empty screen even when the PC is slow.
  - **A little before the alert (30 seconds) the app gets ready:** the picture of the coming alert is chosen (the alert then uses this choice, also with "random"), read from disk without freezing the app, and handed to the ready window, which wakes up and decodes it; the same wake-up happens after the PC wakes from sleep or is unlocked. `waqtwise.log` showed that the alerts that were slow came first after a long idle time or after sleep (2.6 to 9.4 seconds), when the idle window's memory and the picture file had to come back from a slow disk, and that the app itself froze for 1 to 3 seconds while the picture was read.
  - The app no longer freezes while the picture is read (the tray, timers and reminders keep running); up to three pictures are kept in memory.
  - The sound starts when the alert is on screen (at the latest 2.5 seconds after it was due).
  - A redraw of the alert (for example when the first pause for the buttons ends) keeps the same picture instead of building it again.
- `waqtwise.log` now has timings for each full-screen alert ("Alert warmed" 30 seconds before, then when its windows were opened, from ready windows or new ones, and when each was shown, how, and whether the picture was already there). It never has the text of a task.
- Saved data: no format change.

## 1.7.1

Fixed
- **Missed reminders are one list.** Opening the app again, with reminders still not opened or marked as read, no longer makes another list on top of the earlier one. The missed-reminders window shows everything that is waiting (new and old) and is redrawn when more arrive, never opened twice. Older ones say which day (for example "Yesterday, 9:30 AM").
- **One Windows notification for missed reminders.** It lists everything that is waiting, and replaces the earlier one while the app runs. While the window is open, or about to be shown, no Windows notification is made because the window shows the list. A notification left in the Windows notification area by an earlier run of the app is not removed by the app.
- **A steadier splash screen.** The logo and slogan are on screen, complete and still, from the first moment the window appears: no fading or sliding in, no empty window first, and no jump when the window is maximized. The saved theme and language are used from the first frame, so the splash no longer changes to them after loading. The 3 seconds count from the moment the window is visible. The window is created as soon as the data is open, before the rest of the start.
- Saved data: no format change.

## 1.7.0

New
- **Your own alert sounds.** Settings → Sounds → My Sounds → **Add Sounds** opens the Windows file dialog. Choose MP3, WAV, OGG, M4A or FLAC files (up to 10 MB each, 20 sounds at most). WaqtWise keeps its own copy, so a sound stays even if you move or delete the original. Preview and Remove are next to each sound. Your sounds appear in the Full-Screen Alert sound list beside the built-in ones. The built-in sounds are unchanged.
- **A sound for each task.** With the full-screen alert on, the task form has an **Alert Sound** choice: As in Settings (the default), any of the eight built-in sounds, Off, or one of your own sounds, with a Preview button. Each task keeps its own choice, so you can tell tasks apart by ear. It follows the usual This / Following / All scopes. If several tasks arrive together, the first one decides the sound.
- If a sound is removed, tasks that used it ring with the Full-Screen Alert sound from Settings. Removing a sound that is in use asks first.
- Saved data: no format change. Tasks and settings without the new fields load as before. Your sound files are not part of an export or a backup; import and restore keep the sound list of this computer.

## 1.6.2

Fixes
- Import and restore stop before replacing existing data if their safety copy cannot be saved. Safety copies capture current planner data, including edits still in memory.
- Background pictures remain available while a local backup references them, including after import and restart.
- A delayed Pomodoro check pauses at the correct prayer deadline when prayer came before the end of the part.
- Portable backup export and import use the same 32 MiB limit. An oversized export leaves the destination file untouched.

## 1.6.1

Fixes
- **The empty, unresponsive window after a start with Windows.** Found from the log: at login the window's page took 10 to 20 seconds to load (and once 76 seconds, then failed) because Windows and the disk were busy with startup, and the program is installed on a slower drive. Opening the window from the "missed reminders" notification during that time showed an empty window. Now:
  - **A start with Windows no longer creates the window at all.** The reminders, alerts, tray and notifications work exactly as before; the window is created the first time you open it (tray, notification, shortcut), so nothing competes with Windows while it starts.
  - **A window is never shown before its page has drawn something.** If you open it too early it appears as soon as it is ready; if that takes more than 20 seconds the page is repaired automatically (a reload, then a new window).
  - A slow start is not mistaken for a hang: while the page is still starting, a hang is given 60 seconds instead of 15 before it is repaired.
- The log now also records when you open the window or click a notification (and the state of the page then), and when a repair is not started because the app is closing.

## 1.6.0

New
- **Tray icon style (Settings → Application → Tray Icon).** Choose **Normal Icon** (the colored icon, as before) or **Monochrome Icon**, a one-color icon that matches the other icons near the clock: **white on a dark taskbar, black on a light one**. It follows the Windows mode of the taskbar (the "Windows mode" in Settings → Personalization → Colors, which can differ from the app mode), and changes **by itself, without restarting WaqtWise**, when you switch Windows between light and dark. The setting is saved and exported with your other settings; the default is Normal.

## 1.5.1

Fixes
- **The window that stayed blank (or empty) after Windows sleep, a long idle time or a start with Windows.** The reminders ran in the background, but the window's page could have crashed, hung or failed to load, and opening the window showed the same broken page until the app was closed from the tray and started again. Now WaqtWise notices a crashed, hung (after 15 seconds) or failed page, also a page that does not answer a few seconds after wake or unlock, and repairs **only the page**: it reloads it, and if that does not help it opens a new window (at most 3 tries, with a wait between them). Your tasks, reminders, routines, Pomodoro and the tray are not touched, a window that was hidden in the tray stays hidden, and a healthy window is never reloaded just because the PC woke up. Opening a broken window from the tray first repairs it.
- **Start-up that never ends:** if the first load of the data gets no answer for 15 seconds, the window shows an error with **Try Again** instead of staying empty.
- Events waiting for the window (for example a click on a notification) are kept once, and only the newest 20.

New
- **Settings → Data → Open Log Folder.** A small log file (`%APPDATA%\WaqtWise\logs\waqtwise.log`, 3 files of at most 256 KB) records start-up, page loading, wake and lock, crashes and repairs. It holds no tasks, notes or other planner data. If the blank window ever comes back, send that file.

## 1.5.0

New
- **The alert sound can stop by itself** (Settings → Sounds → Full-Screen Alert): with **Repeat the Sound** on, **Stop the Sound After** 1 to 10 minutes (or Never). Only the sound stops; the full-screen alert stays until a button is pressed.
- **Glass Darken** for the glass panel of a full-screen alert with a picture (0 to 80%, steps of 10).
- **Routine Alerts** and **Pomodoro Alerts** (Settings → Full-Screen Reminder → Background): follow the picture setting, or always keep the solid color.
- **Tray menu**: the top line is now the **next prayer and the time until it** (for example *Next Prayer: Fajr in 5h 12m*) instead of the next task.

Fixes
- **Pause "Until the Next Prayer" after Isha**: from Isha until Fajr the next prayer is Fajr, so this choice is no longer offered then (only **Until the Next Fajr**). A pause whose end is not in the future is no longer started (it used to look as if nothing happened).

## 1.4.0

New
- **A picture behind the full-screen reminder** (Settings → Full-Screen Reminder → Background): choose **Pictures** instead of the solid color and add up to 20 pictures from your computer (JPG, PNG or WebP; a smaller copy is kept with your data). Show **one fixed picture** or a **random one each time**; **Background Blur** (0 to 100%) and **Darken** (0 to 80%) in steps of 10; the text on the picture or on a **glass panel** with its own **Glass Blur**; the text in the **center** or at the **bottom**. **Use Pictures For**: every reminder, or only the tasks you choose; each task can also choose in its form (**Alert Background**: As in Settings, Picture or Solid Color). Routines and Pomodoro follow the setting. Pictures are not part of the export file.

Fixes
- The details row (time, duration, zone ...) of the small preview in Settings → Full-Screen Reminder was unreadable (light pills); it now looks like the real alert.

## 1.3.0

New
- **Pomodoro** (menu -> Pomodoro): work in focused sessions with breaks in between. Make as many Pomodoros as you like, each with its own **Focus Time** (1 to 240 minutes) and **Short Break** (1 to 120 minutes), an optional **Long Break** after every few rounds (on or off), how you are told that a part is over (**Full-Screen Alert** or **Notification**, for each Pomodoro), and whether the timer **stops at prayer time** (for each Pomodoro; it then waits for you to resume it). The next part never starts by itself: you press **Start Break** or **Start Focus** when you are ready (after a focus part also **5 More Minutes of Focus**). The page shows the time left in a ring with Pause, Skip and Stop; the time left is also at the top of every screen and beside Pomodoro in the menu, and the tray menu can pause, resume or stop it. One Pomodoro runs at a time; the timer is not saved when the app closes.
- **Statistics: Pomodoro card** (on by default for new installs; add it with Manage after updating): the focus time of the range, the full sessions, a bar for each day and the time of each Pomodoro. Pomodoros and their focus time are saved with your data and travel with export, import and backups (`pomodoros`, `pomodoroLog`, see `docs/DATA_FORMAT.md`).

## 1.2.1

Fixes (from the review of 4 Nov 2026)
- **No double saves**: a quick double click on *Save*, *Duplicate*, *Delete* or *Mark as Done* (in the task form and the task details) does the job once; the buttons wait while it works. Holding Enter in the quick add of the Free To-Do list adds the task once.
- **No old screen over the new one**: when one screen (Free To-Do List, Routines, Statistics) is slow to load and you move to another one, the late answer is ignored instead of drawing the old screen.
- **Keyboard and screen readers**: the side menu keeps Tab inside while it is open and gives the focus back to the menu button when it closes; the missed-reminders list moves the focus into the list, says it is open, gives the focus back to the bell on Esc, and its items are real buttons; form problems are read out by screen readers, the empty title is marked and gets the focus; the page behind the start-up splash cannot be reached with Tab from the very first moment.
- **Full-screen alert**: it no longer collects size watchers when it redraws; it is marked as modal for screen readers; the arrow beside Snooze says which row it opens.
- **Safety**: the main window and the full-screen alert windows accept requests only from the top of their own page file (exact file, not a frame inside it and not another file of the same name).

## 1.2.0

New
- **Undo after delete**: deleting a task, a free task, a routine or the done free tasks shows an **Undo** button for 8 seconds. It works only until something else changes.
- **Paused banner**: while reminders or routines are paused from the tray, a bar at the top of the window says until when, with a **Resume** button.
- **Smart snooze**: the full-screen alert has a small arrow beside Snooze with more choices: 5 minutes, 15 minutes, 30 minutes, 1 hour, or **After the Next Prayer** (20 minutes after its call). The Snooze button itself still uses the length from Settings.
- **Free-time hint**: on today, when nothing is running, the *In Progress* card says how long you are free before the next task or zone ("You have 40 min free before Asr."), if it is at least 10 minutes.
- **Two new line charts in Statistics** (Statistics -> Manage -> *Prayer Time Over Time* and *Zone Length Over Time*; they are not shown until you add them): the first shows at what time one prayer (you choose it) falls on each day of the chosen range; the second shows how long one zone lasts on each day, as total length or as free time. Both show the earliest and latest value and how much changed; a range of more than 62 days is averaged by week, and one of more than 400 days by month.
- **Day arrows move one day**: the strip of days at the top of the Daily View now has the chosen day always in the middle with three days on each side; the arrows beside it go back or forward one day (not a week), and all the cards slide one place while the chosen one stays in the middle (the strip no longer depends on *First Day of the Week*); holding the button keeps going at a steady speed (faster after a few days) and stops when you let go. The keyboard works too (Enter or Space).
- **Side menu is shorter**: *Export Data…* and *Import Data…* (and their note) are only in Settings → Data now.
- **Settings → Sounds**: more room around the repeat switch and the hints, and wider spaces between words in hints.
- **Review fixes**: the two line charts are only worked out while they are shown (opening Statistics is quicker when they are not); the snooze choices row starts closed for each alert; holding a day arrow stops when the button is let go outside the window.
- **Version in Settings**: Settings -> Application shows the version of the app you are running.

## 1.1.0

New
- **Routines** (menu -> Routines): things that repeat several times a day inside a time window, for example "drink water every 2 hours 30 minutes from 8:00 AM to 8:00 PM". Each routine has its own start and end time (a window may run past midnight), a repeat distance given in hours and minutes (at least 5 minutes), the days of the week it applies to, and its own way of reminding: a notification, a full-screen alert, or both. The page shows today's times for each routine to tick off; a routine can be paused. A time missed while the computer was off is skipped. Routines have their own list outside the five task zones. The separate Routines statistics card is described below. They are saved with the data and travel with export, import and backups (`routines` in the file, see `docs/DATA_FORMAT.md`).
- **One note at random for routines**: write several notes separated by `;` and the full-screen alert shows a different one each time it rings, none repeating until all were shown (same as for tasks).
- **Statistics card for routines** (Statistics -> Manage -> *Routines*, on by default for new installs): for each routine the share of its times done in the chosen range, the current streak, the last days as small squares, and the time you miss most often. Only times that have passed count, on the days the routine applies, since the routine was made. Ticks are now kept for 400 days (were 60).
- **Stay Quiet During Prayer** (per routine): a time that falls from a prayer's call until 10 to 60 minutes after it rings when that period ends instead.
- **Notification a few minutes early** (per routine): the notification can come 0 to 120 minutes before each time (exact minutes, no hours). The full-screen alert stays on the exact time.
- **Silent while chosen tasks run** (per routine): choose tasks; a routine time that falls while one of them is running does not ring (a task already ticked as done does not count).
- **Tray pause: Until the Next Prayer and Pause All**: both pause menus now also offer **Until the Next Prayer** (before Until the Next Fajr), and a new **Pause All** item pauses reminders and routines together with the same five choices (**Resume All** once both are paused).
- **Tray menu**: right-click now shows the next task that has not started yet, **Pause Reminders** (the tasks in the zones) and **Pause Routines**, each for 30 minutes, 1 hour, 2 hours, or until the next Fajr (what falls inside is skipped, the tooltip shows when it ends, **Resume** ends it early; not saved when the app closes), then Open / Show, Hide / Minimize and Exit.
- **Roomier routine card**: a summary line (done, silent, missed, next), a progress bar, and a timeline of the day with the silent tasks drawn as bands; the long list of times and the silent tasks open on request (*Show All Times*, *Silent During N Tasks*).
- **Title Case** for buttons, headings, labels and menu items in the app, the guides and the website (full sentences keep normal capitals).
- **No ticking the future**: a task on a day that has not come yet (tomorrow or later) can no longer be marked done (its circle is greyed out and the app refuses); a routine time that has not come yet cannot be ticked either. Taking a tick back always works.
- Clicking a routine notification opens the Routines page. Notifications still have no buttons; Snooze, Mark as Done and Open routines are on the full-screen alert.

Fixed
- A long task name on the full-screen alert wraps onto the next line neatly and shrinks only if it still does not fit; the alert no longer shows a scroll bar.

Documents and website
- The Routines section in the user guide (English and Arabic), a Routines screenshot, and the data format.
- The website home page has the logo large in the middle of the top, and as the first picture among the screenshots.
- The **Run tests**, **Screen check** and **Publish website** workflows now also start by themselves on every push (the website only when the site or the documents change on `main`); **Build Windows installer** and **Release** stay manual.

## 1.0.0

The first public release. The work before it was numbered 0.x while the app was private; this section lists what changed since the last private version.

New
- **Daily View details** (Settings -> Daily View): choose which of 14 details each task row shows (start and end time, duration, priority, category, status, conflicts, repeat, what the start follows, reminders, full-screen alert, notes, "continues", backup-time warning), with three presets and a live preview.
- **Shorter Daily View**: a zone with no tasks, and (on today) a zone that is over with every task done, is shown as one line (click it to open; the arrow in its band hides it again). A zone that is over with something not done stays open and shows "N not done". Opening today scrolls to the zone happening now. Settings -> Daily View -> *Empty and Finished Zones*: Collapse (default) or Show in full.
- **Any country, any city**: Settings -> Prayer Times and the welcome screen have a country list, then a searchable list of that country's cities (about 30,000 cities of 15,000 people or more, 209 countries). The city's coordinates and time zone are saved, and the calculation method of the country is chosen for you (Umm al-Qura for Saudi Arabia, Turkey, North America, and so on); you can change it. Egypt keeps its own list. Country names follow the app language. City data: GeoNames (CC BY 4.0), see `src/core/WORLD_CITIES_SOURCE.md`.
- **Late Tasks** (Settings -> Application): set after how many hours and minutes a ticked task counts as late. Statistics has *Done on Time*, *Most Late Tasks*, *Lateness by Zone and Category* and *Lateness Over Time*.
- The window opens **maximized**.
- **Arabic font**: IBM Plex Sans Arabic is inside the app (English letters and numbers keep Plus Jakarta Sans).
- Start-up screen shows for 3 seconds and nothing skips it.

Public release (documents and website; the app itself is unchanged by this part)
- License: **GPL-3.0-or-later** (`LICENSE`, `NOTICE.md`, `THIRD_PARTY_NOTICES.md`); the license files ship inside the installer. The name, logo and icon are not licensed.
- New README (English and Arabic) with screenshots, and a full **user guide** in English and Arabic (`docs/USER_GUIDE.md`, `docs/USER_GUIDE.ar.md`) replacing `HOW_TO_INSTALL_AND_USE.md`. Developer notes moved to `docs/DEVELOPMENT.md`.
- `docs/WINDOWS_WARNING.md` (+ Arabic): why Windows SmartScreen warns about the unsigned installer, how to install anyway, how to check the SHA256 checksum.
- `PRIVACY.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue and pull-request templates, `docs/CODE_SIGNING_POLICY.md` (for the SignPath Foundation application) and `docs/PUBLISHING.md` (the owner's checklist).
- **Website** in `site/` (English and Arabic, no cookies or third-party content; for ordinary users only, so it has no release notes - they stay in this file): home page, guide pages built from the Markdown by `tools/build-site.py`. Manual workflows: **Publish website** (GitHub Pages) and **Release** (builds the installer, writes SHA256SUMS and creates a draft release).
- Screenshots of the real app with example data (`tools/make-screenshots.js`, `tools/shots-to-webp.py`) in `docs/images/` and `site/assets/screens/`.
- `tests/docs.test.js` checks the license files, links between documents, screenshots, the website and the workflows, and that the app code makes no network requests.

Look and feel
- One look for every screen (sizes, corners, switches, Settings rows, a section index that stays visible while scrolling). See `docs/UI_REVIEW.md`.
- One type scale: seven font sizes and four weights; nothing smaller than 12 px.
- Better contrast on the zone colors, the bell number, the error message and the tick.
- Keyboard: Tab stays inside dialogs; Enter and Space work on every list item; Enter on the tick button only ticks; focus stays on the same task when the day is redrawn.
- Arabic: taller lines and mirrored spacing.

Fixed
- The five-zone strip at the top of the Daily View no longer cuts off the name of a short zone (Maghrib): it goes on a second line.
- Full-screen reminder: a long title wraps onto more lines and, if it is still too tall, the letters get smaller until it fits (never below 24 px). There is no scroll bar next to the title, and the buttons always stay on the screen (checked at 1366 x 768).
- Opening WaqtWise after Windows started (from its shortcut or the tray) now brings the window to the front instead of only flashing in the taskbar.
- Minimizing no longer relies on cancelling the minimize (Windows ignores that); the window is hidden to the tray after it.
- A custom city many hours ahead of the computer no longer stops reminders for some hours each day.
- The window shows the new day after Fajr instead of yesterday.
- A data file that is busy for a moment (antivirus) is no longer treated as damaged; a file from a newer version is refused instead of overwritten.
- Task titles are limited to 200 characters; a task that lasts several days is listed on every day it runs.
- Deleting a category also clears it from the free list; copies and "Mark as Done" from an alert count in saved statistics.
- Prayer-time adjustments that put the prayers out of order are refused.
- A second launch that arrives while the app is starting is handled after it is ready.

Safety
- Browser permissions (camera, microphone, location, ...) are refused; stricter page security policy; the requests from the window are checked.
- An imported backup cannot switch on "Start with Windows"; limits on how many dates one task can hold.
- The packed app is built with Electron Fuses: it cannot be started as a plain Node program or with Node debugging switches.

Speed
- The small reminder bookkeeping is saved in `state.json` about once a minute instead of rewriting all the data.
- Repeat-after-N-times rules, overlap checks and date conversions are much cheaper; nothing is redrawn while the window is hidden in the tray.

## 0.7.0

Everything before this list (see the git history).
