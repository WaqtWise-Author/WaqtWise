'use strict';

// The calendar of every date field. The browser's own one cannot be styled, so it never looked like the theme: a click (or the keyboard)
// on any <input type="date"> opens this one instead. The field itself stays the browser's: typing in it works as before, and a chosen
// day arrives through the same `input` and `change` events.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T } = WW;
  const i18n = window.WWI18n;

  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (utc) => { const d = new Date(utc); return `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const utcOf = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const plusDays = (key, n) => keyOf(utcOf(key) + n * 86400000);
  // The same day of another month, or that month's last day.
  const plusMonths = (key, n) => {
    const [y, m, d] = key.split('-').map(Number);
    const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
    return keyOf(Date.UTC(y, m - 1 + n, Math.min(d, last)));
  };
  const isKey = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text || '');
  const allowed = (key) => key >= (open.input.min || '1000-01-01') && key <= (open.input.max || '9999-12-31');

  let open = null; // { input, box, day: the day the keyboard is on (its month is the one on screen), months: the twelve months are shown }

  function close(backToField) {
    if (!open) return;
    const { input, box } = open;
    open = null;
    input.removeAttribute('data-open');
    box.remove();
    if (backToField && input.isConnected) input.focus({ preventScroll: true });
  }

  function choose(key) {
    const { input } = open;
    if (!allowed(key)) return;
    close(true);
    if (input.value === key) return;
    input.value = key;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Under the field, at its beginning; above it when there is no room below; beside it when there is none above either. Always whole
  // inside the window.
  WW.placePop = function placePop(box, input) {
    const field = input.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: tall } = box;
    let left = i18n.isRtl() ? field.right - w : field.left;
    let top = field.bottom + 6;
    if (top + tall > innerHeight - 8) {
      top = field.top - 6 - tall;
      if (top < 38) {
        const sides = [field.right + 6, field.left - 6 - w].filter((x) => x >= 8 && x + w <= innerWidth - 8);
        if (sides.length) [left] = sides;
        top = innerHeight - tall - 8;
      }
    }
    box.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
    box.style.top = `${Math.max(38, Math.min(top, innerHeight - tall - 8))}px`; // 38: under the bar of the window
  };
  const place = () => WW.placePop(open.box, open.input);

  // Draws the month (or the twelve months). `focus`: a selector of what the keyboard goes to.
  function draw(focus) {
    const { box, day, months, input } = open;
    const [y, m] = day.split('-').map(Number);
    const chosen = input.value;
    const { todayKey, settings } = WW.state;
    const step = (n) => { open.day = plusMonths(day, months ? n * 12 : n); draw(`[data-step="${n}"]`); };
    const arrow = (n, label) => h('button', { class: 'date-pop-step', type: 'button', 'data-step': String(n), 'aria-label': label, title: label, onclick: () => step(n) }, WW.icon(WW.arrowIcon(n < 0 ? 'prev' : 'next'), 18, 2));
    const title = months ? String(y) : `${i18n.monthLong(m - 1)} ${y}`;
    clear(box).append(h('div', { class: 'date-pop-head' },
      h('button', { class: 'date-pop-title', type: 'button', 'aria-expanded': String(months), title: months ? T('Back to the Days') : T('Choose a Month'), onclick: () => { open.months = !months; draw('.date-pop-title'); } },
        h('span', { 'aria-live': 'polite', text: title }), WW.icon(months ? 'chevron-up' : 'chevron-down', 16, 2.2)),
      arrow(-1, months ? T('Previous Year') : T('Previous Month')), arrow(1, months ? T('Next Year') : T('Next Month'))));
    if (months) {
      box.append(h('div', { class: 'date-pop-months' }, Array.from({ length: 12 }, (x, i) => h('button', {
        type: 'button', class: chosen.startsWith(`${day.slice(0, 4)}-${pad(i + 1)}`) ? 'on' : '', 'data-month': String(i), tabindex: i === m - 1 ? '0' : '-1', text: i18n.monthLong(i),
        onclick: () => { open.day = plusMonths(day, i - (m - 1)); open.months = false; draw('[tabindex="0"][data-day]'); },
      }))));
    } else {
      const week = (settings && settings.weekStart) || 0;
      const firstOfMonth = `${day.slice(0, 8)}01`;
      const start = plusDays(firstOfMonth, -((new Date(utcOf(firstOfMonth)).getUTCDay() - week + 7) % 7));
      const names = [0, 1, 2, 3, 4, 5, 6].map((i) => (week + i) % 7);
      box.append(h('div', { class: 'date-pop-days' },
        names.map((d) => h('span', { class: 'date-pop-wd', title: i18n.weekdayLong(d), 'aria-hidden': 'true', text: i18n.getLanguage() === 'ar' ? 'حنثرخجس'[d] : i18n.weekdayShort(d).slice(0, 2) })),
        Array.from({ length: 42 }, (x, i) => { // always six weeks, so the calendar keeps its size from month to month
          const key = plusDays(start, i);
          const [ky, km, kd] = key.split('-').map(Number);
          return h('button', {
            type: 'button', 'data-day': key, tabindex: key === day ? '0' : '-1', disabled: !allowed(key), text: String(kd),
            class: `${km === m ? '' : 'out'} ${key === chosen ? 'on' : ''} ${key === todayKey ? 'today' : ''}`,
            'aria-pressed': String(key === chosen), 'aria-current': key === todayKey ? 'date' : null,
            'aria-label': `${i18n.weekdayLong(new Date(utcOf(key)).getUTCDay())} ${kd} ${i18n.monthLong(km - 1)} ${ky}`,
            onclick: () => choose(key),
          });
        })));
    }
    if (todayKey) box.append(h('div', { class: 'date-pop-foot' }, h('button', { class: 'btn small', type: 'button', text: T('Today'), disabled: !allowed(todayKey), onclick: () => choose(todayKey) })));
    const target = focus && box.querySelector(focus);
    if (target) target.focus({ preventScroll: true });
  }

  function show(input, byKeyboard) {
    close();
    const today = (WW.state && WW.state.todayKey) || keyOf(Date.now());
    let day = isKey(input.value) ? input.value : today;
    if (input.max && day > input.max) day = input.max;
    if (input.min && day < input.min) day = input.min;
    const box = h('div', { class: 'date-pop', popover: 'manual', role: 'dialog', 'aria-label': T('Calendar') });
    open = { input, box, day, months: false };
    input.setAttribute('data-open', '');
    (input.closest('.dialog') || document.body).appendChild(box); // inside the dialog of the field, so its Tab key reaches it
    box.showPopover(); // above everything, never cut by the edge of a dialog
    draw(byKeyboard ? '[tabindex="0"][data-day]' : null);
    place();
  }

  // Arrows, Home, End, Page Up and Page Down on the days; arrows on the months.
  function move(event) {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key] * (i18n.isRtl() ? -1 : 1);
    const onMonth = document.activeElement.dataset.month !== undefined;
    if (!onMonth && document.activeElement.dataset.day === undefined) return false;
    const { day } = open;
    const weekday = (new Date(utcOf(day)).getUTCDay() - ((WW.state.settings && WW.state.settings.weekStart) || 0) + 7) % 7;
    const next = onMonth
      ? { ArrowLeft: () => plusMonths(day, side), ArrowRight: () => plusMonths(day, side), ArrowUp: () => plusMonths(day, -3), ArrowDown: () => plusMonths(day, 3), PageUp: () => plusMonths(day, -12), PageDown: () => plusMonths(day, 12) }
      : { ArrowLeft: () => plusDays(day, side), ArrowRight: () => plusDays(day, side), ArrowUp: () => plusDays(day, -7), ArrowDown: () => plusDays(day, 7), Home: () => plusDays(day, -weekday), End: () => plusDays(day, 6 - weekday), PageUp: () => plusMonths(day, -1), PageDown: () => plusMonths(day, 1) };
    if (!next[event.key]) return false;
    const key = next[event.key]();
    if (onMonth || allowed(key)) { open.day = key; draw(onMonth ? '[tabindex="0"][data-month]' : '[tabindex="0"][data-day]'); }
    return true;
  }

  const dateField = (el) => (el && el.matches && el.matches('input[type="date"]') ? el : null);

  document.addEventListener('click', (event) => {
    const input = dateField(event.target);
    if (!input) return;
    event.preventDefault(); // the browser's calendar stays closed
    const box = input.getBoundingClientRect();
    const onField = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    const byKeyboard = event.detail === 0 && document.activeElement === input && event.clientX === 0 && event.clientY === 0; // Enter on the sign of the calendar
    if (!onField && !byKeyboard) return; // a click on the label of the field
    if (open && open.input === input) close();
    else show(input, byKeyboard);
  }, true);

  // On the window, before the dialogs: Escape closes the calendar and not the dialog behind it.
  window.addEventListener('keydown', (event) => {
    const input = dateField(event.target);
    const stop = () => { event.preventDefault(); event.stopPropagation(); };
    if (input && (event.key === ' ' || event.key === 'F4' || (event.altKey && event.key === 'ArrowDown'))) { stop(); show(input, true); return; }
    if (!open) return;
    if (event.key === 'Escape') { stop(); close(true); return; }
    if (open.box.contains(event.target)) {
      if (event.key === 'Tab') { event.stopPropagation(); WW.keepTabInside(open.box, event); } else if (move(event)) stop();
    } else if (input === open.input && event.key === 'ArrowDown') { stop(); draw('[tabindex="0"][data-day]'); } else if (!['Shift', 'Control', 'Alt'].includes(event.key)) close(); // typing in the field, or leaving it
  }, true);

  window.addEventListener('pointerdown', (event) => {
    if (open && !open.box.contains(event.target) && event.target !== open.input) close();
  }, true);
  window.addEventListener('blur', () => close());
  window.addEventListener('resize', () => close());
  window.addEventListener('scroll', () => { if (open) place(); }, true);

  WW.calendarOpen = () => open !== null;
})();
