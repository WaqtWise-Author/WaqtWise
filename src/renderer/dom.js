'use strict';

// Tiny helpers for building the screens. Text is always added as text (never as HTML),
// so a task title can never break the page.

(function () {
  const WW = (window.WW = window.WW || {});

  // Languages: T('English text', { params }) gives the sentence in the language chosen in Settings.
  const i18n = window.WWI18n;
  WW.T = i18n.t;
  WW.TP = i18n.tp;
  // "Fajr → Dhuhr" -> "Fajr" (also for the Arabic arrow)
  WW.arrowHead = (name) => String(name).split(/ [→←] /)[0];
  WW.isRtl = () => i18n.isRtl();
  // 'prev' / 'next' arrows point the other way when the screen reads right to left.
  WW.arrowIcon = (which) => ((which === 'prev') === !i18n.isRtl() ? 'left' : 'right');

  // Applies a language to the whole page: text direction, the language of the page, and the fixed texts.
  WW.applyLanguage = function applyLanguage(code) {
    const language = i18n.setLanguage(code);
    document.documentElement.lang = language;
    document.documentElement.dir = i18n.isRtl() ? 'rtl' : 'ltr';
    // The English text is kept on the element the first time, so the language can be switched back and forth.
    const key = (el, name, current) => {
      if (el.dataset[name] === undefined) el.dataset[name] = current;
      return el.dataset[name];
    };
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = i18n.t(key(el, 'tKey', el.textContent));
    for (const el of document.querySelectorAll('[data-t-title]')) el.title = i18n.t(key(el, 'tTitleKey', el.title));
    for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', i18n.t(key(el, 'tLabelKey', el.getAttribute('aria-label') || '')));
    const title = document.querySelector('title[data-t]');
    if (title) document.title = i18n.t(title.dataset.tKey);
    return language;
  };

  // h('div', { class: 'x', onclick: fn, dataset: {a: 1} }, 'text', childNode, [more])
  WW.h = function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key === 'style') Object.assign(el.style, value);
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
      else if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected') el[key] = value;
      else el.setAttribute(key, value === true ? '' : value);
    }
    const add = (child) => {
      if (Array.isArray(child)) child.forEach(add);
      else if (child === null || child === undefined || child === false) return;
      else el.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
    };
    children.forEach(add);
    return el;
  };

  // Small line icons (trusted constant markup, never built from user text).
  const ICONS = {"menu": "<path d=\"M4 7h16M4 12h16M4 17h16\"/>", "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>", "moon": "<path d=\"M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z\"/>", "bell": "<path d=\"M6 9a6 6 0 0 1 12 0c0 6 2 7.5 2 7.5H4S6 15 6 9z\"/><path d=\"M10 20a2 2 0 0 0 4 0\"/>", "plus": "<path d=\"M12 5v14M5 12h14\"/>", "left": "<path d=\"M15 6l-6 6 6 6\"/>", "right": "<path d=\"M9 6l6 6-6 6\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7.5V12l3 2\"/>", "calendar": "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15\" rx=\"2.5\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/>", "gear": "<path d=\"M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z\"/><path d=\"M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z\"/>", "export": "<path d=\"M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14\"/>", "import": "<path d=\"M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19h14\"/>", "grip": "<path d=\"M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01\"/>", "close": "<path d=\"M6 6l12 12M18 6L6 18\"/>", "check": "<path d=\"M5 12.5l4.5 4.5L19 7.5\"/>", "chart": "<path d=\"M5 20V11M12 20V4M19 20v-6\"/>", "chevron-down": "<path d=\"M6 9l6 6 6-6\"/>", "chevron-up": "<path d=\"M6 15l6-6 6 6\"/>", "warn": "<path d=\"M12 3l10 18H2L12 3z\"/><path d=\"M12 10v5M12 18.2v.1\"/>"};
  WW.icon = function icon(name, size, strokeWidth) {
    const span = document.createElement('span');
    span.style.display = 'inline-flex';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = `<svg width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth || 1.8}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
    return span;
  };
  WW.iconNames = Object.keys(ICONS);

  // One small sign for each of the five zones (trusted constant markup). They are drawn in the zone's own colour.
  const ZONE_ICONS = {
    // 1 Fajr to Dhuhr: a simple sunrise
    1: '<path d="M5.5 16a6.5 6.5 0 0 1 13 0z" fill="currentColor" stroke="none"/><path d="M3 19.5h18"/><path d="M12 4.5v2.5M5.2 8.7l1.7 1.7M18.8 8.7l-1.7 1.7"/>',
    // 2 Dhuhr to Asr: the sun high up
    2: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    // 3 Asr to Maghrib: a leaning sun, lower than noon
    3: '<circle cx="15" cy="13" r="4" fill="currentColor" stroke="none"/><path d="M15 5.2v2M7.2 13h2M9.5 7.5l1.4 1.4M20.5 7.5l-1.4 1.4"/><path d="M3 20.5h18"/>',
    // 4 Maghrib to Isha: the sun touching the horizon
    4: '<path d="M6 17a6 6 0 0 1 12 0z" fill="currentColor" stroke="none"/><path d="M3 17h18M6 20.5h12"/>',
    // 5 Isha to Fajr: a crescent and a small four-point star
    5: '<path d="M15.5 4.5a8 8 0 1 0 4 14.2 8.4 8.4 0 0 1-4-14.2z" fill="currentColor" stroke="none"/><path d="M18.6 2l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1z" fill="currentColor" stroke="none"/>',
  };
  WW.zoneIcon = function zoneIcon(index, size) {
    const span = document.createElement('span');
    span.className = 'zone-icon';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = `<svg width="${size || 24}" height="${size || 24}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ZONE_ICONS[index] || ''}</svg>`;
    return span;
  };

  WW.clear = function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  };

  // Calls the planner service in the main process. Error messages are cleaned up for people.
  WW.call = async function call(method, ...args) {
    try {
      return await window.api.call(method, ...args);
    } catch (error) {
      const raw = String((error && error.message) || error);
      if (method !== 'getSaveStatus' && WW.refreshSaveBanner) WW.refreshSaveBanner();
      throw new Error(raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '').replace(/^Error: /, ''));
    }
  };

  // Only the newest screen may draw. Every screen (Daily, Free, Routines, Statistics, Settings) takes a number
  // before it asks the main process for its data, and draws only if no other screen was asked for in the meantime.
  // So a slow answer can never paint an old screen over the one the person moved to.
  let viewSeq = 0;
  WW.nextView = () => ++viewSeq;
  WW.isLatestView = (seq) => seq === viewSeq;

  // Runs `fn` once at a time: a second click while the first is still working does nothing, and the given buttons
  // stay disabled until it has finished (so a double click cannot save, duplicate or delete twice).
  // `buttons` is a list of buttons, or a function that returns it.
  WW.oneAtATime = function oneAtATime(fn, buttons) {
    let running = false;
    return async (...args) => {
      if (running) return undefined;
      running = true;
      const list = ((typeof buttons === 'function' ? buttons() : buttons) || []).filter(Boolean);
      const was = list.map((b) => b.disabled);
      list.forEach((b) => { b.disabled = true; });
      try {
        return await fn(...args);
      } finally {
        running = false;
        list.forEach((b, i) => { if (b.isConnected) b.disabled = was[i]; });
      }
    };
  };

  // Keeps Tab inside `box` (a dialog, the side menu): from the last control it goes back to the first, and the other way round.
  WW.keepTabInside = function keepTabInside(box, event) {
    const isTab = event.key === 'Tab';
    if (!isTab) return;
    const items = Array.from(box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!box.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  // The box at the top of a form that lists what is wrong. A screen reader reads it out when it changes, and the field
  // it is about (when there is one) is marked as invalid and points to it.
  let errorBoxCount = 0;
  WW.errorBox = function errorBox() {
    errorBoxCount += 1;
    return WW.h('div', { class: 'errors', id: `form-errors-${errorBoxCount}`, role: 'alert', tabindex: '-1', hidden: true });
  };
  // messages: a list of texts (empty hides the box). field (optional): the input the first message is about.
  WW.showFormErrors = function showFormErrors(box, messages, field) {
    WW.clear(box);
    box.hidden = messages.length === 0;
    messages.forEach((m) => box.appendChild(WW.h('div', { text: m })));
    for (const el of box.parentNode ? box.parentNode.querySelectorAll('[aria-invalid="true"]') : []) {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    }
    if (field && messages.length) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', box.id);
    }
  };

  WW.debounce = function debounce(fn, ms) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  };

  // The one on/off switch used for every single yes/no choice (Settings and the task form).
  // options: { id, onToggle } - onToggle runs after onChange (the task form redraws itself there).
  WW.onOffSwitch = function onOffSwitch(label, checked, onChange, hint, options) {
    const { h, T } = WW;
    const opts = options || {};
    const state = h('span', { class: 'onoff-state', text: checked ? T('On') : T('Off') });
    const input = h('input', {
      type: 'checkbox', class: 'onoff', role: 'switch', 'aria-label': label, checked, ...(opts.id ? { id: opts.id } : {}),
      onchange: (e) => { state.textContent = e.target.checked ? T('On') : T('Off'); onChange(e.target.checked); },
    });
    return h('div', { class: 'onoff-field' },
      h('label', { class: 'onoff-row' }, input, h('span', { class: 'onoff-label', text: label }), state),
      hint ? h('p', { class: 'hint', text: hint }) : null);
  };

  // action (optional): { label, onClick, ms } adds a button to the message, which stays for `ms` (default 4.5 seconds).
  WW.toast = function toast(message, kind, action) {
    const root = document.getElementById('toast-root');
    const el = WW.h('div', { class: `toast ${kind || ''} ${action ? 'has-action' : ''}` }, WW.h('span', { text: message }));
    if (action) {
      el.appendChild(WW.h('button', {
        type: 'button', class: 'toast-action', text: action.label,
        onclick: () => { el.remove(); action.onClick(); },
      }));
    }
    root.appendChild(el);
    setTimeout(() => el.remove(), action && action.ms ? action.ms : 4500);
  };

  // A message about something just deleted, with an Undo button for 8 seconds. `undoId` comes from the delete call.
  WW.toastUndo = function toastUndo(message, undoId, after) {
    const T = WW.T;
    if (!undoId) { WW.toast(message); return; }
    WW.toast(message, '', {
      label: T('Undo'),
      ms: 8000,
      onClick: async () => {
        try {
          await WW.call('undoDelete', { id: undoId });
          WW.toast(T('Restored'));
          if (after) after();
        } catch (error) {
          WW.toast(error.message, 'error');
        }
      },
    });
  };

  // ---- Modal dialogs ---------------------------------------------------------------------------------

  // Opens a dialog. Returns { close, body, footer }.
  WW.openDialog = function openDialog({ title, wide, onClose }) {
    const root = document.getElementById('dialog-root');
    const previousFocus = document.activeElement;
    const body = WW.h('div', { class: 'dialog-body' });
    const footer = WW.h('div', { class: 'dialog-footer' });
    const closeBtn = WW.h('button', { class: 'icon-btn', 'aria-label': WW.T('Close'), text: '✕' });
    const box = WW.h(
      'div',
      { class: `dialog ${wide ? 'wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      WW.h('div', { class: 'dialog-header' }, WW.h('h2', { text: title }), closeBtn),
      body,
      footer
    );
    const overlay = WW.h('div', { class: 'overlay' }, box);
    let closed = false;

    function close(result) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (previousFocus && previousFocus.focus) previousFocus.focus();
      if (onClose) onClose(result);
    }
    function onKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        return;
      }
      // Tab stays inside the dialog.
      WW.keepTabInside(box, event);
    }
    closeBtn.addEventListener('click', () => close());
    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener('keydown', onKey, true);
    root.appendChild(overlay);
    // Keyboard focus moves into the dialog (unless the dialog puts it on a field itself a moment later).
    setTimeout(() => { if (!closed && !box.contains(document.activeElement)) { const f = box.querySelector('input, select, textarea') || box.querySelector('.dialog-footer .btn.primary') || closeBtn; if (f) f.focus({ preventScroll: true }); } }, 0);
    return { close, body, footer, box };
  };

  // The main process darkens the window buttons together with the page (Windows draws them above it). Watching the place
  // where every dialog is put means that no dialog has to remember to say so.
  // While the splash covers the page no dialog can be seen (the missed reminders open behind it at the start), so none is counted:
  // hideSplash in app.js tells again when the splash leaves.
  const dialogRoot = document.getElementById('dialog-root');
  WW.tellDimmed = () => {};
  if (dialogRoot && window.api && window.api.pageDimmed) {
    let told = null;
    WW.tellDimmed = () => {
      const seen = document.querySelector('#splash:not(.hide)') ? 0 : dialogRoot.childElementCount;
      if (seen !== told) window.api.pageDimmed(told = seen);
    };
    new MutationObserver(WW.tellDimmed).observe(dialogRoot, { childList: true });
    WW.tellDimmed();
  }

  // A small question with buttons. choices: [{ label, value, kind }]. Resolves to the chosen value or null.
  WW.ask = function ask({ title, message, choices }) {
    return new Promise((resolve) => {
      let answered = false;
      const dlg = WW.openDialog({
        title,
        onClose: () => {
          if (!answered) resolve(null);
        },
      });
      dlg.body.appendChild(WW.h('p', { class: 'dialog-message', text: message }));
      for (const choice of choices) {
        dlg.footer.appendChild(
          WW.h('button', {
            class: `btn ${choice.kind || ''}`,
            text: choice.label,
            onclick: () => {
              answered = true;
              dlg.close();
              resolve(choice.value);
            },
          })
        );
      }
    });
  };

  // "This occurrence only / This and following / All occurrences" chooser.
  WW.askScope = function askScope({ title, verb, allowThis }) {
    return new Promise((resolve) => {
      let answered = false;
      const dlg = WW.openDialog({
        title,
        onClose: () => {
          if (!answered) resolve(null);
        },
      });
      const options = [
        { value: 'this', label: WW.T('This occurrence only'), disabled: allowThis === false },
        { value: 'following', label: WW.T('This and following occurrences') },
        { value: 'all', label: WW.T('All occurrences') },
      ];
      let chosen = options.find((o) => !o.disabled).value;
      dlg.body.appendChild(WW.h('p', { class: 'dialog-message', text: WW.T('{verb} which occurrences of this repeating task?', { verb: WW.T(verb) }) }));
      for (const option of options) {
        dlg.body.appendChild(
          WW.h(
            'label',
            { class: `choice ${option.disabled ? 'disabled' : ''}` },
            WW.h('input', {
              type: 'radio',
              name: 'scope',
              disabled: option.disabled,
              checked: option.value === chosen,
              onchange: () => (chosen = option.value),
            }),
            WW.h('span', { text: option.label })
          )
        );
      }
      if (allowThis === false) {
        dlg.body.appendChild(WW.h('p', { class: 'hint', text: WW.T('The repeat pattern can only be changed for all or following occurrences.') }));
      }
      dlg.footer.appendChild(WW.h('button', { class: 'btn', text: WW.T('Cancel'), onclick: () => dlg.close() }));
      dlg.footer.appendChild(
        WW.h('button', {
          class: 'btn primary',
          text: verb === 'Delete' ? WW.T('Delete') : WW.T('Save'),
          onclick: () => {
            answered = true;
            dlg.close();
            resolve(chosen);
          },
        })
      );
    });
  };

  // Things drawn as a <div role="button"> (upcoming and missed reminders, late tasks, "continues from") work with Enter and
  // Space like a real button. A task row has its own handler.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const el = event.target;
    if (event.defaultPrevented || !el || !el.matches || !el.matches('div[role="button"]:not(.task)')) return;
    event.preventDefault();
    el.click();
  });
})();
