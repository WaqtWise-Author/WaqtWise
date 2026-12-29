'use strict';

// Settings -> Application -> Updates: the button that asks for a newer version, what was found, the download and the install.
// The steps are in src/main/updater.js; here only its state is shown.

(function () {
  const { h, T, clear } = window.WW;
  let state = { status: 'idle', version: '', notes: '', percent: 0, problem: '' };
  let box = null; // the one on screen

  const say = (text, isProblem) => h('p', { class: `update-status ${isProblem ? 'errors' : ''}`, text });

  // Every step answers with the new state; the states in between come through "update-changed".
  function button(id, label, step, primary) {
    return h('button', {
      class: `btn ${primary ? 'primary' : ''}`, type: 'button', id, text: label,
      onclick: async () => {
        try {
          show(await window.api[step]());
        } catch (error) {
          WW.toast(error.message, 'error');
        }
      },
    });
  }

  function parts() {
    const { status, version, notes, percent, problem } = state;
    const check = (label) => button('update-check', label, 'checkForUpdates');
    if (status === 'unsupported') return [say(T('Updates work only in the installed app.'))];
    if (status === 'checking') return [say(T('Checking…'))];
    if (status === 'current') return [say(T('You have the newest version.')), check(T('Check Again'))];
    if (status === 'error') {
      return [say(problem === 'offline' ? T('No internet connection. Connect and try again.') : T('Could not check for updates. Try again later.'), true), check(T('Check Again'))];
    }
    if (status === 'available') {
      return [
        say(T('WaqtWise {version} is available.', { version })),
        notes ? h('div', { class: 'update-notes', dir: 'ltr', tabindex: '0', role: 'region', 'aria-label': T('What Is New'), text: notes }) : null,
        problem ? say(T('The download did not finish. Check your internet connection and try again.'), true) : null,
        button('update-download', T('Download the Update'), 'downloadUpdate', true),
      ];
    }
    if (status === 'downloading') {
      return [
        say(T('Downloading WaqtWise {version}: {percent}%', { version, percent })),
        h('div', { class: 'meter', role: 'progressbar', 'aria-label': T('Download'), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent) },
          h('div', { style: { width: `${percent}%`, background: 'var(--accent)' } })),
        h('p', { class: 'hint', text: T('You can keep using WaqtWise while it downloads.') }),
      ];
    }
    if (status === 'ready') {
      return [
        say(T('WaqtWise {version} is ready to install.', { version })),
        problem ? say(T('The installer could not start. Try again, or download it from the website.'), true) : null,
        button('update-install', T('Restart and Update'), 'installUpdate', true),
        h('p', { class: 'hint', text: T('WaqtWise closes, updates and opens again. Your tasks and settings stay. To do it later, just leave this page; nothing is installed until you press the button.') }),
      ];
    }
    return [check(T('Check for Updates'))];
  }

  function show(next) {
    if (next) state = next;
    if (!box || !box.isConnected) return;
    // Keep the keyboard where it was: the button that was pressed is replaced by the next one.
    const hadFocus = box.contains(document.activeElement);
    box.setAttribute('aria-live', state.status === 'downloading' ? 'off' : 'polite'); // not every percent is read out
    clear(box).append(...parts().filter(Boolean));
    if (hadFocus) { const el = box.querySelector('button'); if (el) el.focus(); }
  }

  WW.updateBox = function updateBox() {
    box = h('div', { class: 'update-box', id: 'update-box', role: 'status' }, parts());
    if (window.api.getUpdateState) window.api.getUpdateState().then(show).catch(() => {});
    return box;
  };

  if (window.api && window.api.on) window.api.on('update-changed', show);
})();
