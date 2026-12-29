'use strict';

// The full-screen reminder windows.
//
// When tasks start, one borderless window covers each screen (or only the main one, if chosen in
// Settings), above other windows. All windows show the same thing: the first task in the queue in
// full, and a line such as "2 more tasks starting now". Clicking a button on any screen acts on the
// current task and moves everything on to the next one. When the queue is empty the windows close.
//
// A window is ready before it is needed (1.7.2): the page of a new window can take seconds to load on a slow or idle PC
// (seen in waqtwise.log), and an alert must not wait for that. prepare() makes a hidden window per screen, whose page has
// loaded and waits; show() takes those windows (a new one is made only when none is ready). A window is shown when its page
// says it has drawn the alert, picture included (or after SHOW_FALLBACK_MS, so an alert is never lost), and the sound
// starts then, so no empty screen is seen and the sound does not stutter while the page is still loading.
//
// The Electron pieces are passed in (not imported), so this can be tested without Electron.

const GUARD_FIRST_MS = 1500; // buttons and keys ignored at first, so typing cannot dismiss it by accident
const GUARD_NEXT_MS = 700; // shorter pause when the next task comes up
const SHOW_FALLBACK_MS = 2500; // a window whose page has not reported its first full picture by now is shown anyway
const PREPARE_AGAIN_MS = 2000; // after an alert closes, the next window is made ready again after this pause

const ACTIONS = ['dismiss', 'snooze', 'done', 'open'];

// getBackground(item): the picture behind an alert ({ url, blur, dim, panel, glassBlur, position }) or null for the solid color.
function createAlertManager({ BrowserWindow, screen, preloadPath, pagePath, getConfig, getBackground = () => null, onAbandoned = () => {}, log = () => {}, info = () => {} }) {
  let items = [];
  let windows = []; // the windows of the alert on screen
  let pool = []; // hidden windows made ready in advance: { win, displayId, createdAt }
  const meta = new Map(); // win -> { displayId, primary, shown }
  const readyWins = new WeakSet(); // windows whose page has loaded and asked what to draw
  let arrivedAt = 0; // when the tasks now on screen arrived
  let prepareTimer = null;
  let disposed = false;
  let guardMs = GUARD_FIRST_MS;
  let soundSeq = 0; // goes up each time new tasks arrive, so the page rings once per arrival
  let ringId = null; // the sound of the first task that arrived (its own, 1.7.0); null: the sound in Settings

  // "soundHere" is true for one window only (the first), so several screens do not ring at once.
  function payload(win) {
    const config = getConfig();
    return {
      items,
      // a reminder with a picture may be drawn in another way (the theme's), also in the moment before its picture is there
      appearance: (items.length && items[0].backgroundId && config.pictureAppearance) || config.appearance,
      snoozeMinutes: config.snoozeMinutes,
      language: config.language || 'en',
      guardMs,
      sound: ringId && !(config.sound && config.sound.id === ringId)
        ? { ...(config.sound || { volume: 0, repeat: false }), id: ringId, fallbackId: config.sound ? config.sound.id : 'bell' }
        : config.sound || { id: 'off', volume: 0, repeat: false },
      soundSeq,
      sinceArrivalMs: Math.max(0, Date.now() - arrivedAt), // the page starts the sound at the latest SHOW_FALLBACK_MS after the arrival
      soundHere: Boolean(win) && win === windows.find(alive),
      background: items.length ? getBackground(items[0]) : null,
    };
  }

  function alive(win) {
    return win && !win.isDestroyed();
  }

  function broadcast() {
    for (const win of windows) if (alive(win)) win.webContents.send('alert-render', payload(win));
  }

  function closeAll() {
    const open = windows;
    windows = [];
    items = [];
    guardMs = GUARD_FIRST_MS;
    soundSeq = 0;
    ringId = null;
    for (const win of open) {
      meta.delete(win);
      if (alive(win)) win.destroy();
    }
    if (open.length > 0) prepareLater(PREPARE_AGAIN_MS); // the next alert finds its windows ready
  }

  function targetDisplays() {
    const config = getConfig();
    return config.screens === 'main' ? [screen.getPrimaryDisplay()] : screen.getAllDisplays();
  }

  // One hidden window, with its page loading.
  function createWindow(display) {
    const config = getConfig();
    const { x, y, width, height } = display.bounds;
    const win = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      fullscreen: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      show: false,
      title: 'WaqtWise reminder',
      backgroundColor: config.appearance.windowColor || config.appearance.backgroundColor,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        autoplayPolicy: 'no-user-gesture-required', // the reminder sound must play without a click
      },
    });
    win.setMenuBarVisibility(false);
    win.setAlwaysOnTop(true, 'screen-saver'); // above ordinary windows and the taskbar
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.loadFile(pagePath);
    return win;
  }

  // Makes the windows ready in advance (hidden, page loaded), one for each screen the alert will cover.
  function prepare() {
    if (disposed || windows.length > 0) return;
    pool = pool.filter((entry) => alive(entry.win));
    const displays = targetDisplays();
    const wanted = new Set(displays.map((d) => d.id));
    for (const entry of pool.filter((e) => !wanted.has(e.displayId))) { // the screens changed: a window for a screen that is not used
      pool = pool.filter((e) => e !== entry);
      entry.win.destroy();
    }
    for (const display of displays) {
      if (pool.some((entry) => entry.displayId === display.id)) continue;
      const win = createWindow(display);
      const entry = { win, displayId: display.id, createdAt: Date.now(), bounds: JSON.stringify(display.bounds) };
      pool.push(entry);
      win.on('closed', () => { pool = pool.filter((e) => e !== entry); });
    }
  }

  function prepareLater(ms) {
    if (disposed) return;
    if (prepareTimer) clearTimeout(prepareTimer);
    prepareTimer = setTimeout(() => { prepareTimer = null; prepare(); }, ms);
    if (prepareTimer.unref) prepareTimer.unref();
  }

  // The window is shown (once): its page has drawn the alert, or the time ran out.
  function showWin(win, how) {
    const m = meta.get(win);
    if (!m || m.shown || !alive(win)) return;
    m.shown = true;
    win.show();
    if (m.primary) win.focus();
    info('Alert window shown', { how, afterMs: Math.max(0, Date.now() - arrivedAt), picture: m.picture || '' });
  }

  function openWindows() {
    const displays = targetDisplays();
    const primaryId = screen.getPrimaryDisplay().id;
    let fromPool = 0;
    let fresh = 0;

    for (const display of displays) {
      const entry = pool.find((e) => e.displayId === display.id && alive(e.win));
      let win;
      if (entry) {
        pool = pool.filter((e) => e !== entry);
        win = entry.win;
        fromPool += 1;
        if (entry.bounds !== JSON.stringify(display.bounds)) { // the screen was changed since the window was prepared
          const { x, y, width, height } = display.bounds;
          win.setBounds({ x, y, width, height });
        }
      } else {
        win = createWindow(display);
        fresh += 1;
      }
      meta.set(win, { displayId: display.id, primary: display.id === primaryId, shown: false });
      win.on('closed', () => {
        windows = windows.filter((w) => w !== win);
        meta.delete(win);
        // Closed some other way (for example Alt+F4) on the last remaining screen: the tasks still waiting
        // are handed over so they can be kept in the bell as "closed without a button".
        if (windows.length === 0 && items.length > 0) {
          const left = items;
          items = [];
          guardMs = GUARD_FIRST_MS;
          onAbandoned(left);
        }
      });
      windows.push(win);
      const timer = setTimeout(() => showWin(win, 'timeout'), SHOW_FALLBACK_MS);
      if (timer.unref) timer.unref();
      if (readyWins.has(win)) win.webContents.send('alert-render', payload(win)); // its page is waiting: tell it what to draw
    }
    info('Alert windows opened', { prepared: fromPool, new: fresh });
  }

  return {
    // Adds tasks that are starting now. Opens the windows if they are not open yet.
    show(newItems) {
      let added = 0;
      let firstSound = null;
      for (const item of newItems) {
        if (items.some((existing) => existing.id === item.id)) continue;
        items.push(item);
        added += 1;
        if (firstSound === null) firstSound = typeof item.soundId === 'string' ? item.soundId : '';
      }
      if (added === 0) return;
      soundSeq += 1;
      arrivedAt = Date.now();
      ringId = firstSound || null; // several tasks at once: the first one decides the sound
      if (windows.length === 0) {
        guardMs = GUARD_FIRST_MS;
        openWindows();
      } else {
        broadcast();
      }
    },

    // The page asks for what to draw (once it has loaded).
    sendTo(webContents) {
      if (!webContents || webContents.isDestroyed()) return;
      const win = windows.find((w) => alive(w) && w.webContents === webContents);
      if (win) {
        readyWins.add(win);
        webContents.send('alert-render', payload(win));
        return;
      }
      // A window made ready in advance: its page is loaded and waits. Nothing is sent until an alert needs it.
      const entry = pool.find((e) => alive(e.win) && e.win.webContents === webContents);
      if (entry) {
        readyWins.add(entry.win);
        info('Alert window ready in advance', { afterMs: Date.now() - entry.createdAt });
      }
    },

    // The page says it has drawn the alert: the window can be shown. detail: how the picture stood at that moment ("with": drawn,
    // "later": it follows when decoded, "none": solid color); it is only written to the log.
    painted(webContents, detail) {
      const win = windows.find((w) => alive(w) && w.webContents === webContents);
      if (!win) return;
      const m = meta.get(win);
      if (m && ['with', 'later', 'none'].includes(detail)) m.picture = detail;
      showWin(win, 'painted');
    },

    // A little before an alert is due: the ready windows are woken (their memory may have been moved to disk while they sat
    // idle, which is slow to bring back) and, with message.url, they decode the picture of the coming alert.
    warm(message) {
      if (disposed || windows.length > 0) return 0;
      let sent = 0;
      for (const entry of pool) {
        if (!alive(entry.win) || !readyWins.has(entry.win)) continue;
        entry.win.webContents.send('alert-warm', message && typeof message.url === 'string' ? { url: message.url } : {});
        sent += 1;
      }
      return sent;
    },

    // The content of the alert on screen changed (for example the picture was read): the pages are told again.
    refresh() {
      if (windows.length > 0) broadcast();
    },

    // Makes the windows ready in advance (see the top of this file).
    prepare,
    prepareLater,
    prepared: () => pool.filter((e) => alive(e.win)).length,

    owns(webContents) {
      return windows.some((win) => alive(win) && win.webContents === webContents)
        || pool.some((e) => alive(e.win) && e.win.webContents === webContents);
    },

    // The app is closing: nothing is made ready again.
    dispose() {
      disposed = true;
      if (prepareTimer) clearTimeout(prepareTimer);
      closeAll();
      for (const entry of pool) if (alive(entry.win)) entry.win.destroy();
      pool = [];
    },

    find(itemId) {
      return items.find((i) => i.id === itemId) || null;
    },

    // Takes a task off the queue. Closes everything when none are left.
    remove(itemId) {
      items = items.filter((i) => i.id !== itemId);
      guardMs = GUARD_NEXT_MS;
      if (items.length === 0) closeAll();
      else broadcast();
    },

    closeAll,
    isOpen: () => windows.length > 0,
    count: () => items.length,
    queue: () => items.slice(),
  };
}

function isValidAction(type) {
  return ACTIONS.includes(type);
}

module.exports = { createAlertManager, isValidAction, ACTIONS, GUARD_FIRST_MS, GUARD_NEXT_MS };
