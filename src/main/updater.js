'use strict';

// Updates from the project's GitHub releases (Settings -> Application -> Updates).
//
// This is the only file of the app that uses the network, and only when the person asks: by pressing Check for Updates, or
// by switching on the automatic check (off at first), which asks at most once a day. Finding, downloading and installing are
// three separate steps, each with its own button. The library (electron-updater) is loaded at the first check, compares the
// download with the SHA512 checksum of the release, and refuses a file that does not match.
//
// state: { status, version, notes, percent, problem }
//   status: 'idle' | 'unsupported' | 'checking' | 'current' | 'error' | 'available' | 'downloading' | 'ready'
//   problem: '' | 'offline' | 'failed' (with 'error'), 'download' (with 'available'), 'install' (with 'ready')

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_NOTES = 4000;
const NO_INTERNET = /net::ERR_(INTERNET_DISCONNECTED|NAME_|ADDRESS_|CONNECTION_|NETWORK_|TIMED_OUT|PROXY_|DNS_)|ENOTFOUND|ETIMEDOUT|ECONN(RESET|REFUSED|ABORTED)|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH/;

function problemOf(error) {
  return NO_INTERNET.test(String((error && error.message) || '')) ? 'offline' : 'failed';
}

// GitHub gives the release notes as HTML. They are shown as plain text only, up to the line that separates the notes from the
// part about the installer and its checksum (see .github/workflows/release.yml).
function notesText(html) {
  if (typeof html !== 'string') return '';
  const text = html.split(/<hr\b/i)[0]
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/<li\b[^>]*>\s*(<p>)?/gi, '\n• ')
    .replace(/<(br|\/p|\/h\d|\/ul|\/ol)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .split('\n').map((line) => line.trim()).filter(Boolean).join('\n');
  return text.length > MAX_NOTES ? `${text.slice(0, MAX_NOTES)}…` : text;
}

function createUpdater({
  load = () => require('electron-updater').autoUpdater,
  supported, // false: this copy was not installed (a development run), so there is nothing to replace
  isAutomatic,
  now = () => Date.now(),
  readLast, writeLast, // when the last check was made (kept between runs)
  onChange = () => {},
  onFound = () => {}, // the automatic check found a new version
  log = () => {},
}) {
  let lib = null;
  let busy = null; // the check that is running
  let asked = false; // the person pressed the button: this check shows its progress and its problems
  let installing = false;
  let state = { status: 'idle', version: '', notes: '', percent: 0, problem: '' };

  function set(patch) {
    state = { ...state, ...patch };
    onChange(state);
    return state;
  }

  function library() {
    if (lib) return lib;
    lib = load();
    lib.autoDownload = false;
    lib.autoInstallOnAppQuit = false;
    lib.allowPrerelease = false;
    lib.allowDowngrade = false;
    lib.disableWebInstaller = true;
    const note = (m) => log('Update:', String(m).slice(0, 300));
    lib.logger = { info() {}, debug() {}, warn: note, error: note };
    // The library sends a random id of its own that stays the same for each computer. It is replaced: nobody is counted.
    lib.requestHeaders = { 'x-user-staging-id': '00000000-0000-0000-0000-000000000000' };
    lib.on('download-progress', ({ percent }) => {
      const whole = Math.min(100, Math.max(0, Math.floor(percent) || 0));
      if (state.status === 'downloading' && whole !== state.percent) set({ percent: whole });
    });
    // Problems while checking or downloading also reject their promise; this one is for an installer that does not start.
    lib.on('error', () => {
      if (!installing) return;
      installing = false;
      set({ problem: 'install' });
    });
    return lib;
  }

  async function runCheck() {
    const before = state;
    if (asked) set({ status: 'checking', problem: '' });
    try {
      const result = await library().checkForUpdates();
      if (!result) throw new Error('The update library is switched off');
      writeLast(now());
      if (!result.isUpdateAvailable) return set({ status: 'current', version: '', notes: '', problem: '' });
      const { version, releaseNotes } = result.updateInfo;
      set({ status: 'available', version: String(version), notes: notesText(releaseNotes), percent: 0, problem: '' });
      if (!asked) onFound(state.version);
      return state;
    } catch (error) {
      const problem = problemOf(error);
      log('Update check:', String((error && error.message) || error).slice(0, 300));
      if (problem !== 'offline') writeLast(now()); // with no internet the automatic check tries again within the hour
      return asked ? set({ status: 'error', problem }) : set(before);
    }
  }

  function check(quiet = false) {
    if (!supported) return Promise.resolve(quiet ? state : set({ status: 'unsupported' }));
    if (busy) {
      if (!quiet && !asked) {
        asked = true; // pressed while the automatic check was running
        set({ status: 'checking', problem: '' });
      }
      return busy;
    }
    if (state.status === 'downloading' || state.status === 'ready') return Promise.resolve(state);
    asked = !quiet;
    busy = runCheck().finally(() => { busy = null; });
    return busy;
  }

  return {
    getState: () => state,
    check: () => check(false),

    async automaticCheck() {
      if (!supported || !isAutomatic()) return;
      const last = readLast();
      if (last <= now() && now() - last < DAY_MS) return; // (a time in the future: the clock was wrong when it was written)
      await check(true);
    },

    async download() {
      if (state.status !== 'available' || busy) return state;
      set({ status: 'downloading', percent: 0, problem: '' });
      try {
        await library().downloadUpdate();
        return set({ status: 'ready', percent: 100 });
      } catch (error) {
        log('Update download:', String((error && error.message) || error).slice(0, 300));
        return set({ status: 'available', percent: 0, problem: 'download' });
      }
    },

    // Closes WaqtWise, runs the installer without its pages (the folder and the data stay), and starts WaqtWise again.
    install() {
      if (state.status !== 'ready' || installing) return state;
      installing = true;
      set({ problem: '' });
      try {
        library().quitAndInstall(true, true);
      } catch (error) {
        log('Update install:', String((error && error.message) || error).slice(0, 300));
        installing = false;
        set({ problem: 'install' });
      }
      return state;
    },
  };
}

module.exports = { createUpdater, notesText, problemOf, DAY_MS };
