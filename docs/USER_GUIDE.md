# WaqtWise User Guide

**Languages:** English · [العربية](USER_GUIDE.ar.md)

This guide explains what WaqtWise is, how its system works, and every feature you can use. Nothing here needs
technical knowledge. Questions that are not answered here: see [FAQ and troubleshooting](#14-faq-and-troubleshooting).

**Contents**
1. [What WaqtWise is](#1-what-waqtwise-is)
2. [Install](#2-install)
3. [First start](#3-first-start)
4. [The idea: five zones](#4-the-idea-five-zones)
5. [The Daily View](#5-the-daily-view)
6. [Tasks](#6-tasks)
7. [Free To-Do list](#7-free-to-do-list)
8. [Reminders and full-screen alerts](#8-reminders-and-full-screen-alerts)
9. [Statistics](#9-statistics)
10. [Settings, section by section](#10-settings-section-by-section)
11. [Your data, backups and privacy](#11-your-data-backups-and-privacy)
12. [Background running, tray and Windows start](#12-background-running-tray-and-windows-start)
13. [Updating and uninstalling](#13-updating-and-uninstalling)
14. [FAQ and troubleshooting](#14-faq-and-troubleshooting)
15. [Keyboard and accessibility](#15-keyboard-and-accessibility)

---

## 1. What WaqtWise Is

WaqtWise is a free Windows app that plans your day around the five daily prayer times. Instead of a plain hour
grid, your day is split into **five zones** (Fajr to Dhuhr, Dhuhr to Asr, Asr to Maghrib, Maghrib to Isha, Isha to
Fajr). You add tasks, and each task lands in the right zone by itself, so you always see how much room you have
before the next prayer.

- Works **without internet**. Prayer times are calculated on your computer. Only updates use the internet, when you ask for them.
- Everything stays **on your computer**. No account, no sign-in, no tracking. See [PRIVACY](../PRIVACY.md).
- English and Arabic (full right-to-left), five themes (Breeze, Sky, Desk, Dial and Columns), each in light and dark. Light and dark can change
  by themselves at sunrise and sunset.
- Free and open source under the GNU GPL v3 or later. See [NOTICE](../NOTICE.md).

![The Daily View](images/daily-light-top.webp)

## 2. Install

**You need:** Windows 10 or 11 (64-bit). No administrator rights are needed.

1. Open the [latest release](../../../releases/latest) and download **WaqtWise-Setup-&lt;version&gt;.exe**.
2. Double-click it. Windows may show a blue screen, **"Windows protected your PC"** (SmartScreen). This is
   expected for a new, free app that is not signed yet. Click **More info**, then **Run anyway**. The full
   explanation, and how to check that your download is genuine, is in [WINDOWS_WARNING](WINDOWS_WARNING.md).
3. Click **Next**, choose where to install (the suggested place is fine), click **Install**, then **Finish**.
4. A shortcut is placed on the Desktop and in the Start menu.

## 3. First Start

A welcome screen asks for your **country** and then your **city**. Choose the country, type a few letters of the
city, and click it. Click **Start Planning**. You can change this later in Settings.

![Welcome screen](images/welcome.webp)

- The list covers about 30,000 cities of 15,000 people or more in 209 countries. The prayer-time method that is
  usual in your country is chosen for you.
- Check the prayer times at the top of each zone against a timetable you trust. If one differs by a few
  minutes, add or subtract minutes for that prayer in Settings → Prayer Times. You can also choose another
  calculation method.
- Your city is not listed? Use **Custom City…** and type its name, latitude, longitude and time zone.

## 4. The Idea: Five Zones

| Zone | From | To |
| --- | --- | --- |
| 1 | Fajr | Dhuhr |
| 2 | Dhuhr | Asr |
| 3 | Asr | Maghrib |
| 4 | Maghrib | Isha |
| 5 | Isha | Fajr (next morning) |

Each zone has its own colour. A task belongs to the zone where it **starts**. The *Planning Day* starts at Fajr:
if it is 1 a.m., you are still in the previous day's last zone, and the app shows that day.

## 5. The Daily View

The main screen shows one day: the zones from top to bottom, with tasks inside them.

- **Top of the page:** the date (also in the Hijri calendar), and a strip of seven days to move between days (the chosen day stays in the middle).
  Over it, the date field opens a calendar in the look of your theme (click the month's name to choose another month or year; you can
  also type the date), and the two arrows around **Today** move one day; holding one keeps going.
- **Top bar:** the light/dark button, the missed-reminders bell and **+ New Task**.
- **Right Now** (Breeze): the zone you are in, the time until the next prayer, how much of the day is done, and the task in progress.
  The other themes show the same in their own way (see [Themes](#themes)).
- **Each zone:** its start and end time, a time bar that shows the tasks and the free space, the planned time,
  the free time left, and the zone's completion ring.
- **Each task row:** a tick box (click to mark done), the title, and small details (time,
  duration, priority, category, repeat, and so on). **Click a task** to see its details; **Edit Task** opens the
  form.
- **Free time:** on today, when no task is running, the *In Progress* card says how long you are free before the next task or zone.
- **Undo:** after you delete a task, a free task or a routine, an **Undo** button appears for 8 seconds.
- **Conflicts:** if two tasks overlap, both show a *conflict* tag. Nothing is blocked; you decide.
- **Shorter view:** a zone with no tasks, or a finished zone in the past, shrinks to one line. Click it to
  open it, and use the arrow in its band to hide it again. A zone that is over with something not done stays
  open and says "N not done". When you open today, the view scrolls to the zone happening now.
  You can turn this off in Settings → Days & Tasks.
- **Details you want:** Settings → Days & Tasks chooses which details each row shows.

![A full day](images/daily-light.webp)

![The calendar of the date field, here in the Sky theme](images/calendar.webp)

## 6. Tasks

Click **+ New Task**. Fill in:

![The task form](images/task-form.webp)

- **Title** (up to 200 characters) and optional **notes**.
- **Start Time** (three ways):
  - **Fixed Time**: for example 9:00 AM. A click on the time opens a clock: choose the hour, then the minute (drag for any minute, or
    use − and +), and AM or PM. You can also type it: 9:30, 930, 9:30 pm or 21:30.
  - **Relative to Prayer**: for example "10 minutes after Asr".
  - **Relative to Task**: for example "15 minutes after the end of *another task*". If that task is not on the
    day, a **backup start time** you choose is used and a warning is shown.

  ![Relative to prayer](images/task-form-prayer.webp)
  ![Relative to task](images/task-form-relative.webp)
- **Duration** in hours and minutes; the form shows the end time and the zone the task falls in.
- **Date** and **Repeat**: none, daily, weekly (choose weekdays, every N weeks), monthly (a day of the month,
  the last day, the Nth weekday such as "first Friday", the last working day, or chosen weekdays), or yearly. A
  repeat ends **never**, on a **date**, or after **N times**.

  ![Repeat options](images/task-form-repeat.webp)
- **Category** (defaults: Work, Study, Worship, Personal, Health; you can add your own) and **Priority**
  (High, Medium, Low).
- **Reminders** and the **Full-Screen Alert** (see [section 8](#8-reminders-and-full-screen-alerts)).

**Changing a repeating task.** The app asks whether the change applies to this occurrence only, this and the
following ones, or all of them. Deleting works the same way. You can also skip one date without touching the rest.

**Marking done.** Click the box on the task row. A task on a day that has not come yet (tomorrow or later) cannot be ticked: its box is greyed out. Tasks later today can be ticked. The app remembers when you ticked it; it is used for the
"done on time" statistics. Completed occurrences get no reminders.

**Tasks that follow other tasks.** If you delete a task that others follow, the app warns you; the followers keep
the times they have now as fixed times. Marking a task done does not move the tasks after it.

![Task details](images/task-details.webp)

## 7. Free To-Do List

A simple checklist for things that have no time. Open the menu and choose **Free To-Do List**.

- Type a task and press **Enter** to add it.
- Tick it when it is done: it moves from **To Do** to **Finished**. **Clear Finished** empties that column.
- Click a name to change it (Enter saves, Esc leaves it as it was).
- Point at a task to see its two buttons: drag the dots to change the order (or use the up and down arrow keys on
  them), and ✕ deletes it. **Undo** shows for a few seconds after a delete.
- What you did not finish stays for the next day.

![Free To-Do list](images/free-list.webp)

### Routines

For things that repeat **several times a day**, such as drinking water, stretching or a short break. Open the menu
and choose **Routines**, then **Add Routine**.

- Choose the window with **From** and **To** (for example 8:00 AM to 8:00 PM; a window may run past midnight).
- Choose **Repeat Every** with separate boxes for hours and minutes (at least 5 minutes). The first time is the
  start time, and the next ones follow at that distance while they are inside the window. A line under the boxes
  lists the times that will ring.
- Choose **On These Days**: any days of the week you like.
- Choose how it reminds you: a **notification**, a **full-screen alert**, or **both**. The switches in
  Settings → Reminders still apply. Snooze and Mark as Done work on the full-screen alert as usual.
- **Notification comes before the time by**: a number of minutes (0 = at the exact time, up to 120). Only the notification comes early; the full-screen alert always comes at the exact time.
- **Stay silent while these tasks are running**: choose one or more of your tasks. A time that falls while one of them is running (from its start until its end) does not ring. A task that is already ticked as done is not counted as running.
- **Stay Quiet During Prayer**: if a time falls from the call to prayer until the number of minutes you choose after it, it rings when that quiet period ends instead (a time that falls outside prayer rings at its own time).
- Tick **Show One Note at Random** to have the full-screen alert show a different note each time it rings: write several notes separated by `;`, and none repeats until all have been shown. (A notification never shows notes.)
- Each routine card shows today at a glance: how many times are done, silent, missed and still coming, a progress bar, and a timeline of the day. On the timeline a filled dot is a time you ticked, an orange ring a time that passed, a grey ring a time still to come, and a dotted dot a time that stayed silent because one of your chosen tasks was running; the chosen tasks are drawn as bands under the line. Click **Silent During N Tasks** to list them, and **Show All Times** to see every time as a button. Tick a time (a dot or a button) when you have done it; a time that has not come yet cannot be ticked. **Pause** stops a routine without
  deleting it. A time that passes while the computer is off or asleep is simply skipped.

Routines are kept apart from your tasks: they do not appear in the five zones, but **Statistics** has a **Routines** card (it counts only times that have passed, on the days the routine applies, since the routine was made; add it with **Manage** if you updated from an older version). They are saved with your data and travel with export, import and backups.

![Routines](images/routines.webp)

## 8. Reminders and Full-Screen Alerts

**Reminders (notifications).** New tasks have a reminder switched on. With no times added, it reminds you
**10 minutes before** (change this in Settings). You can add several reminders to one task, for example
1 hour before and at the start. Click a notification to open WaqtWise on the Daily View.

**Missed reminders.** If the computer was off or asleep, the bell lists what you missed. A reminder up to 2
minutes late is still shown normally.

**Full-screen alert.** For tasks you must not miss, switch on **Full-Screen Alert at the Start Time**. At exactly
the start time the whole screen (all screens, if you have several) shows the task until you press a button:

![Full-screen alert](images/fullscreen-alert.webp)

- **Got It** (always there), **Snooze**, **Open Task**, **Mark as Done**. The small arrow beside **Snooze** opens more choices: 5, 15 or 30 minutes, 1 hour, or **After the Next Prayer**.
- **One note at random:** write several notes separated by `;` (for example `Drink water; Stretch; Breathe`)
  and tick *Show One Note at Random*. Each alert shows one note, and all are used before any repeats.
- **Your own sounds and a sound for each task**: Settings → Sounds → **My Sounds** → **Add Sounds** opens the Windows file dialog; choose MP3, WAV, OGG, M4A or FLAC files (up to 10 MB each, 20 sounds at most). WaqtWise keeps its own copy, so a sound stays even if you move the original file. Your sounds appear in the Full-Screen Alert list beside the built-in ones; **Preview** and **Remove** are next to each one. In the task form, under the full-screen switch, **Alert Sound** = *As in Settings*, any built-in sound, *Off*, or one of yours, so you can tell tasks apart by ear. Each task keeps its own choice. If several alerts arrive together, the first task decides the sound. If a sound is removed, its tasks ring with the Settings sound. Your sounds are part of a full backup (Settings → Backup).
- **The sound**: Settings → Sounds → Full-Screen Alert. With **Repeat the Sound** on, **Stop the Sound After** can stop it by itself after 1 to 10 minutes (or *Never*, until a button is pressed); only the sound stops, the alert stays on the screen.
- A few presses right after it appears are ignored on purpose, so typing cannot close it by accident.
- If it is more than 15 seconds late (for example after sleep), the task goes into the missed list instead.
- Look, colours, fonts, size and buttons: Settings → Full-screen reminder (with ready-made looks and a
  **Preview Full Screen** button).
- **A picture behind it** (Settings → Full-screen reminder → **Background**): choose **Pictures** instead of
  **Solid Color**, then **Add Pictures** from your computer (JPG, PNG or WebP, up to 20). A copy, made smaller, is kept
  with your data, so a picture stays even if you move or delete the file. Then choose:
  - **Which Picture**: **One Fixed Picture** (click the one to show) or **Random Each Time** (never the same twice in a row).
  - **Background Blur** (0 to 100%) and **Darken** (0 to 80%), in steps of 10, so the text stays easy to read.
  - **Text Panel**: **None** (the text sits on the picture) or **Glass** (a frosted panel, with its own **Glass Blur** and **Glass Darken**, 0 to 80%).
  - **Text Position**: **Center** or **Bottom** (with a dark fade at the bottom).
  - **Look With a Picture** (in every theme except Breeze): **My Colors and Font**, or **The Theme’s Look**: the theme sets
    the colors, the font and the place of the text over your picture, and the blur, the darkening and the glass are still
    yours. Sky draws the way of the sun, Desk a panel at the side with the day under the text, Dial the ring of zones
    around the text, and Columns a panel in the color of the zone. Change a color or the font, and your own look is back.
  - **Use Pictures For**: **Every Reminder**, or **Only Tasks I Choose**. Each task can also choose for itself in its
    form, under the full-screen switch: **Alert Background** = *As in Settings*, *Picture* or *Solid Color*.
    **Routine Alerts**: **Follow This Setting** or always **Solid Color**. The small preview and **Preview Full Screen** show the result.
  - Your pictures are part of a full backup (Settings → Backup).

![Full-screen alert settings](images/settings-fullscreen.webp)

Programs running in exclusive full-screen (some games and videos) can hide every other window. Use the
program's windowed or borderless mode if the alert does not appear on top.

## 9. Statistics

Open **Statistics** from the menu. Choose **Day, Week, Month, Year** or **Custom** and move between periods
with the arrows.

![Statistics](images/statistics.webp)

At first the page shows the important ones: Completion Rate, Current Streak, Done on Time, Done vs Planned, By Zone,
Needs attention and Calendar Heat Map. **Manage** adds, removes and reorders them; **Default Charts** there brings these
back, and **Show All** shows every chart:

| Chart | What It Shows |
| --- | --- |
| Completion Rate | Share of counted tasks that are done |
| Tasks Done | How many were done out of how many |
| Current Streak | Days in a row with at least 70% done |
| Planned Time | Total Time of the Counted Tasks |
| Done on Time | Share of done tasks that were not late |
| Done vs Planned | One bar per day, done against planned |
| By Zone | Share done in each of the five zones |
| Calendar Heat Map | Every day as a colour; click a day to open it |
| Completion Trend | How the rate moves, with a smoothed line |
| By Category | Share done and planned time for each category |
| Needs attention | Tasks not done and already past their time |
| Most Late Tasks | Which tasks are done late and by how much on average |
| Lateness by Zone and Category | Average delay in each |
| Lateness Over Time | Average delay per day, week or month |
| Routines | For each routine: the share of its times done, the current streak, the last days as small squares, and the time you miss most often |

Statistics of days that are over are saved, so editing or deleting a task later does not change the past.
A task counts as **late** if you tick it more than a chosen time after its start (Settings → Days & Tasks →
Late Tasks). Tasks ticked in very old versions have no tick time and are not counted for lateness.

### Prayer Times & Zones

Open **Prayer Times & Zones** from the menu to view January through December. Use the arrows to move into past or future periods. Week and Month show daily values. Year shows seven-day averages, with the last point covering the remaining days. Custom accepts up to 800 days. Times follow the same city and clock settings as Daily View. Only Free Time uses the current task schedule. Use Manage on this page to hide or reorder its two charts.

| Chart | What It Shows |
| --- | --- |
| Prayer Time Over Time | A line chart: at what time one prayer (choose it) falls on each day of the range, with the earliest, the latest and the change |
| Zone Length Over Time | A line chart: how long one zone (choose it) lasts on each day, as **Total Length** (prayer to prayer) or **Free Time** (minus your tasks) |

## 10. Settings, Section by Section

Open the menu → **Settings**. The list at the side opens one page at a time, in four groups: the app, planning, reminders, and updates
and data. On a narrow window the list is above the page.

| Section | What you can change |
| --- | --- |
| **Themes** | **Breeze** (the original look), **Sky**, **Desk**, **Dial** or **Columns**, and **Light or Dark**: automatic with the sun, as Windows, or by hand. See below. |
| **General / اللغة** | **Language**: English or العربية, applied immediately. Your own text (task names, notes, your categories) is never translated. Numbers always use 0123456789. Also **Start with Windows**, the background message, **Tray Icon** (the normal colored icon near the clock, or a monochrome one that is white on a dark taskbar and black on a light one and follows Windows by itself) and **Scroll Bars** (two switches, one for the main window and one for the windows, menus and lists inside the app; both are hidden by default and scrolling always works). |
| **Prayer Times** | Country and city (or a custom city), calculation method (12 are offered), minutes to add or subtract for each prayer, and the Hijri date adjustment. |
| **Reminders & Notifications** | Windows notifications on/off, a sound, the default reminder time (10 minutes before), the snooze length, an optional notification at the start of each zone, and a **Send a Test Notification** button. |
| **Days & Tasks** | First day of the week, working days (used by "last working day" repeats) and **late tasks** (after how long a ticked task counts as late). For the **Daily View**: which details each task row shows (with *Show Everything*, *Standard* and *Name Only* presets and a live preview), and whether empty and finished zones are collapsed. |
| **Full-Screen Reminder** | Whether new tasks get it, which screens, colours, font, name and note sizes, details and buttons shown, and ready-made looks. |
| **Sounds** | The sound for finishing a task and for the full-screen alert (or off), and **My Sounds**: your own sound files. |
| **Categories** | Add, rename, colour or delete categories. Deleting one also clears it from tasks. |
| **Updates** | The version, **Check for Updates** and the daily check (see section 13), and **Open Log Folder**. |
| **Backup** | Save a full backup, restore one from a file, the automatic copies, and erasing the completion history. |

![Prayer time settings](images/settings-prayer-times.webp)
![Daily View settings](images/settings-daily-view.webp)

### Themes

A theme changes the look of every page and window at once. Your tasks, calculations and settings stay the same, and you
can change the theme whenever you like. Each one works in light and dark, in English and Arabic.

**Light or Dark** (under the themes):

- **Automatic**: light from sunrise to sunset in your city, and dark at night. Today's two times are written under the
  choice. It changes within a minute, also when the computer was asleep at that time. The minutes you add to Maghrib in
  Settings → Prayer Times do not move the sunset.
- **Follow Windows**: as the app mode of Windows is set. This is how WaqtWise starts.
- **Manual**: always **Light** or always **Dark**. The sun and moon button at the top of the window chooses by hand too; when
  that ends one of the other two, a message offers to go back.

![Themes, and Light or Dark](images/settings-themes.webp)

The five themes:

- **Breeze** is the look WaqtWise always had, and the one it starts with.
- **Sky** shows the sky of the moment at the top of every page: morning, noon, afternoon, sunset or night, by the zone
  you are in. In the Daily View your day is a line from Fajr to the next Fajr, with the sun (or the moon) at now and the
  time left until the next prayer. The zone happening now is open under it; the other zones are lines, and a click opens
  one. **Add a Task to This Zone** starts a task inside that zone. The pages are a row at the top (on a narrow window, the
  menu button). In Statistics, **Done vs Planned** is drawn as suns: the higher the sun, the more you finished.

![The Sky theme](images/daily-sky.webp)

- **Desk** is a quiet, compact list for work. The pages and a month calendar stand at the side; a click on a day opens it.
  The day is one list, zone after zone, with a **+** on each zone. A click on a task shows its details beside the list
  instead of in a window (**Esc** closes them), and at first the task happening now is shown there. In Statistics, the
  zones are a table with the days.

![The Desk theme](images/daily-desk.webp)

- **Dial** draws the day around a 24-hour clock, with noon at the top. The outer ring is the five zones, the inner one your
  tasks, and the hand is at now. Beside it are the zones as buttons: choose one there or on the clock to see its tasks. Under
  them come the next task and what you missed today. In Statistics there is a ring for each zone and for each day.

![The Dial theme](images/daily-dial.webp)

- **Columns** gives each zone a column in a strong color, and the zone happening now a wider one with a line at the time. The
  free time between the tasks is a button (**+ 45m free**): click it and the new task starts exactly there. In a narrow
  window the zones stand one under the other, the one happening now first. In Statistics the bars show how much of each
  zone you finished, and the striped part was not done.

![The Columns theme](images/daily-columns.webp)

The full-screen reminder follows the theme only while you have not changed its look (**Ready-Made Looks → The Theme’s Look**
brings the theme back). Once you change one of its colors,
its font or its background, your own look is used in every theme. With a picture of yours you can choose **The Theme’s
Look** (Settings → Full-screen reminder → Background → **Look With a Picture**): the picture stays, and the theme arranges
the rest.

**A city that is not in the list.** Settings → Prayer Times → City → **Custom City…**: type the name, latitude,
longitude and time zone (for example `Asia/Riyadh`; a button fills in this computer's time zone), then **Save
city**. The start and end of each zone are shown in that city's time zone, while your tasks keep using this
computer's clock. Very far north or south places where the sun does not rise or set cannot be used; the app says so.

**Tasks that repeat every 2 or more weeks** count their weeks from the first day of the week chosen in Settings.
Changing it can move such tasks to other weeks.

## 11. Your Data, Backups and Privacy

- Everything is stored **only on your computer**, in the app's data folder
  (`%APPDATA%\WaqtWise`, files `data.json` and `state.json`). WaqtWise uses the internet only for updates, and only
  when you ask (see section 13).
- **Save a full backup** (Settings → Backup → **Save Backup…**): one zip file with everything: tasks, free tasks,
  routines, statistics, settings, and the sounds and pictures you added. Keep it on another disk or in the cloud.
- **Restore from a file** (**Choose File…**): choose a backup from anywhere on your computer. WaqtWise checks it and
  shows what is in it; after you press **Restore**, it replaces everything in the app. A damaged file changes nothing.
  Backups of version 1.9.1 and older (`.json`) open too, but they have no sounds and pictures in them.
- **Automatic copies:** WaqtWise also makes copies by itself: one a day, which takes the place of the one before it,
  and one before you restore a backup or erase the history (the last 5 of each kind). They are on the same page, each with
  **Restore** and **Delete**, so a restore can be undone. They are not the files you saved, and they are lost with the
  computer: save a full backup too.
- **Start again** (Settings → Backup → **Erase History…**): erases what was done and not done on the days before today, the
  statistics, streaks and lateness that came from it (tasks and routines), and the missed reminders. The statistics start
  from today. Your tasks, routines, free tasks and settings stay, and so does what you ticked today. If you have old tasks
  that do not repeat, you can choose to delete them too. A copy is saved first: **Restore** it to bring everything back.
- If saving ever fails (disk full, file locked) a red banner stays at the top with **Try Again** and
  **Export a Copy**.
- **If the window ever stays empty:** WaqtWise repairs the window's page by itself (after sleep, a long idle time or a
  start with Windows), and if the first load gets no answer it shows an error with **Try Again**. A small log of what
  happened (never your tasks or notes) is kept in `%APPDATA%\WaqtWise\logs`; open it from Settings → Updates →
  **Open Log Folder**.

More: [PRIVACY](../PRIVACY.md) and the technical [data format](DATA_FORMAT.md).

## 12. Background Running, Tray and Windows Start

- Closing or minimizing the window **keeps WaqtWise running in the tray** (small icons near the clock; you may
  need the small arrow). This is what lets reminders appear when the window is closed. The app tells you the
  first time.
- Click the tray icon to open the window. Right-click for the menu: the **next prayer** and the time until it (a line of information, such as *Next Prayer: Fajr in 5h 12m*), **Pause Reminders**, **Pause Routines**, **Pause All**, **Open / Show**, **Hide / Minimize** and **Exit**. The two pauses are separate: **Pause Reminders** silences the notifications and full-screen alerts of the tasks in the zones, and **Pause Routines** silences the routines. Each one lasts **30 minutes, 1 hour, 2 hours, until the next prayer, or until the next Fajr** (from Isha until Fajr the next prayer *is* Fajr, so only **Until the Next Fajr** is offered). Whatever falls inside a pause is skipped (it does not come back later and is not added to the missed reminders). The tray icon's tooltip and the menu show when each pause ends; choose **Resume Reminders** or **Resume Routines** to end it earlier. **Pause All** pauses both together with the same choices (it becomes **Resume All** while both are paused). The pause is not saved: closing the app ends it.
  **Exit** stops the app, and reminders stop too.
- Settings → General → **Start with Windows** starts it when you log in, quietly in the tray.
- The window always opens maximized. A change of your computer's time zone is noticed within about a minute.

## 13. Updating and Uninstalling

- **Update from inside WaqtWise** (in versions after 1.7.3): Settings → Updates → **Check for Updates**. If there is a newer
  version, its number and what is new are shown. Press **Download the Update** (you can keep working meanwhile), then
  **Restart and Update**: WaqtWise closes, updates and opens again. Your tasks and settings are kept. Nothing is downloaded
  or installed until you press the button; an update that was downloaded and not installed is offered again after the next check.
- **Check once a day** (off at first): WaqtWise asks GitHub by itself once a day and shows a notification when there is a newer version.
  It still downloads nothing by itself. With this off, WaqtWise uses the internet only when you press the buttons.
- **Update by hand:** download the newer installer from the [releases page](../../../releases) and run it. This is the way
  from 1.7.3 or earlier.
- **Uninstall:** Windows Settings → Apps → WaqtWise → Uninstall. It asks whether to delete your data too;
  choose **No** to keep it for a later reinstall.

## 14. FAQ and Troubleshooting

**Is it really free? Is there an account or ads?** Free, open source, no account, no ads, no tracking.

**Why does Windows warn me when I install?** The installer is not signed yet. See
[WINDOWS_WARNING](WINDOWS_WARNING.md).

| Problem | What to try |
| --- | --- |
| No notifications appear | Settings → Reminders → **Send a Test Notification**. If nothing shows: Windows Settings → System → Notifications, make sure notifications are on and WaqtWise is allowed, and turn off Focus assist / Do not disturb. |
| Clicking a notification does not open WaqtWise | Please [report it](../../../issues/new/choose). |
| The full-screen alert is hidden by a game or video | The program runs in exclusive full-screen. Use its windowed or borderless mode. |
| The window disappeared | It is in the tray. Click the tray icon. |
| The update check or download fails | Check the internet connection and try again later. A company network may block GitHub. You can always download the installer from the [releases page](../../../releases). |
| After Windows starts, the window only flashes in the taskbar | Click it. If it keeps happening, please report it. |
| Prayer times look wrong | Check the city and calculation method, then adjust minutes for the prayer that differs. |
| A task shows "Backup Start Time" | It follows another task that is not on that day. Change the task it follows, or accept the backup time. |
| I cannot find my small town | Choose a larger town nearby, or use **Custom City…** with exact coordinates. |
| City names are only in English | Yes, the city list is English only for now. Country names follow the app language. |
| Everything is gone after reinstalling Windows | Import your exported backup file (Settings → Backup → Restore from a File). Save a backup regularly. |

## 15. Keyboard and Accessibility

- In a date field, **Space** or **Alt + Down** opens the calendar: the arrow keys choose a day, Page Up and Page Down the month, Enter takes
  it and Esc closes it. You can also type the date.
- In a time field, **Alt + Down** opens the clock: the arrow keys change the hour, Enter goes on to the minute and then closes it, and Esc
  brings back the time it had.
- Tab stays inside dialogs; Enter and Space work on every list item; Enter on the tick button only ticks.
- Focus stays on the same task when the day is redrawn.
- Text is never smaller than 12 px, contrast follows common guidelines, and the whole app mirrors for Arabic.
- It follows Windows text-size settings (125% and 150% were checked).

---

*Found a mistake, or something missing in this guide? Please [open an issue](../../../issues/new/choose).*
