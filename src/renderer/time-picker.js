'use strict';

// Every field with a time of the day: a text field that shows "9:30 AM" and opens the face of a clock. The clock asks for the hour,
// then for the minute; every choice is in the field at once. Typing works too: 9:30, 930, 9:30 pm, 21:30.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T } = WW;

  const DAY = 1440;
  const pad = (n) => String(n).padStart(2, '0');
  const toMinutes = (text) => { const [hh, mm] = text.split(':').map(Number); return hh * 60 + mm; };
  const toText = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  const hourOf = (minutes) => (Math.floor(minutes / 60) + 11) % 12 + 1; // 1 to 12
  const shown = (minutes) => `${hourOf(minutes)}:${pad(minutes % 60)} ${minutes < 720 ? T('AM') : T('PM')}`;

  // What the person typed, as minutes after midnight, or null. Without AM or PM: 0, 13 to 23 and a leading zero (08:00) are on the
  // 24-hour clock; any other hour stays in the half of the day the field is in.
  function read(typed, now) {
    const text = typed.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).trim().toLowerCase();
    const found = /^(\d{1,2})(?:\s*[:.]\s*(\d{1,2})|(\d{2}))?\s*(?:(am?|ص|صباحا)|(pm?|م|مساء))?$/.exec(text);
    if (!found) return null;
    let hour = Number(found[1]);
    const minute = Number(found[2] || found[3] || 0);
    if (hour > 23 || minute > 59) return null;
    const plain = !found[4] && !found[5];
    if (hour >= 1 && hour <= 12 && !(plain && found[1][0] === '0')) hour = (hour % 12) + ((plain ? now >= 720 : Boolean(found[5])) ? 12 : 0);
    return hour * 60 + minute;
  }

  let open = null; // { field, box, before: the time it had, part: 'hour' | 'minute', refresh }

  function close(backToField) {
    if (!open) return;
    const { field, box } = open;
    open = null;
    box.remove();
    if (backToField && field.input.isConnected) field.input.focus({ preventScroll: true });
  }

  function show(field, byKeyboard) {
    close();
    const { input } = field;
    const part = (name, label) => h('button', { class: 'time-part', type: 'button', 'data-part': name, onclick: () => choosePart(name), title: label });
    const half = (add, label) => h('button', { type: 'button', 'data-half': String(add), text: label, onclick: () => field.set((field.minutes % 720) + add) });
    const nudge = (n, sign, label) => h('button', { class: 'time-nudge', type: 'button', 'data-nudge': String(n), text: sign, title: label, 'aria-label': label, onclick: () => field.set((field.minutes + n + DAY) % DAY) });
    const hour = part('hour', T('Choose the Hour'));
    const minute = part('minute', T('Choose the Minute'));
    const halves = h('div', { class: 'time-half', role: 'group', 'aria-label': T('AM or PM') }, half(0, T('AM')), half(720, T('PM')));
    const knob = h('b'); // the number the hand is on
    const hand = h('div', { class: 'time-hand', 'aria-hidden': 'true' }, h('i', {}, knob));
    const numbers = h('div', { class: 'time-numbers', 'aria-hidden': 'true' });
    const face = h('div', { class: 'time-face', role: 'slider', tabindex: '0' }, hand, numbers);
    const box = h('div', { class: 'date-pop time-pop', popover: 'manual', role: 'dialog', 'aria-label': T('Clock') },
      h('div', { class: 'date-pop-head' }, h('div', { class: 'time-now', dir: 'ltr' }, hour, h('span', { text: ':' }), minute), halves),
      face,
      h('div', { class: 'date-pop-foot' }, nudge(-1, '−', T('One Minute Earlier')), nudge(1, '+', T('One Minute Later')),
        h('button', { class: 'btn small primary', type: 'button', text: T('OK'), onclick: () => close(true) })));

    function refresh() {
      const now = field.minutes;
      const onHour = open.part === 'hour';
      const value = onHour ? hourOf(now) : now % 60;
      hour.textContent = String(hourOf(now));
      minute.textContent = pad(now % 60);
      hour.setAttribute('aria-pressed', String(onHour));
      minute.setAttribute('aria-pressed', String(!onHour));
      for (const el of halves.children) {
        const on = Number(el.dataset.half) === (now < 720 ? 0 : 720);
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
      }
      const turn = value * (onHour ? 30 : 6);
      hand.style.transform = `rotate(${turn}deg)`;
      knob.style.transform = `rotate(${-turn}deg)`;
      knob.textContent = onHour ? String(value) : pad(value);
      for (const el of numbers.children) { // the ones the end of the hand covers
        const away = Math.abs(Number(el.dataset.n) * (onHour ? 30 : 6) - turn) % 360;
        el.classList.toggle('under', Math.min(away, 360 - away) < 15);
      }
      face.setAttribute('aria-label', onHour ? T('Hour') : T('Minute'));
      face.setAttribute('aria-valuemin', onHour ? '1' : '0');
      face.setAttribute('aria-valuemax', onHour ? '12' : '59');
      face.setAttribute('aria-valuenow', String(value));
      face.setAttribute('aria-valuetext', shown(now));
    }

    function choosePart(name) {
      open.part = name;
      clear(numbers).append(...Array.from({ length: 12 }, (x, i) => {
        const n = name === 'hour' ? i || 12 : i * 5;
        const el = h('span', { 'data-n': String(n), text: name === 'hour' ? String(n) : pad(n) });
        el.style.left = `${50 + 40.5 * Math.sin(i * Math.PI / 6)}%`;
        el.style.top = `${50 - 40.5 * Math.cos(i * Math.PI / 6)}%`;
        return el;
      }));
      refresh();
    }

    // A press or a drag on the face. A press beside a number means that number; a drag stops at every minute.
    let press = null;
    function take(event) {
      const r = face.getBoundingClientRect();
      const x = event.clientX - r.left - r.width / 2;
      const y = event.clientY - r.top - r.height / 2;
      if (Math.hypot(x, y) < r.width * 0.12) return false; // the middle points nowhere
      const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
      const now = field.minutes;
      if (open.part === 'hour') field.set((now < 720 ? 0 : 720) + (Math.round(turn * 12) % 12) * 60 + (now % 60));
      else {
        let m = Math.round(turn * 60) % 60;
        if (!press.moved && Math.abs(m - Math.round(m / 5) * 5) <= 1) m = (Math.round(m / 5) * 5) % 60;
        field.set(now - (now % 60) + m);
      }
      return true;
    }
    face.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      face.focus({ preventScroll: true });
      face.setPointerCapture(event.pointerId);
      press = { x: event.clientX, y: event.clientY, moved: false };
      press.took = take(event);
    });
    face.addEventListener('pointermove', (event) => {
      if (!press) return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) press.moved = true;
      if (press.moved) press.took = take(event) || press.took;
    });
    face.addEventListener('pointerup', () => {
      const took = press && press.took;
      press = null;
      if (took && open && open.part === 'hour') choosePart('minute');
    });
    face.addEventListener('pointercancel', () => { press = null; });

    open = { field, box, before: field.minutes, part: 'hour', refresh, choosePart, face };
    choosePart('hour');
    (input.closest('.dialog') || document.body).appendChild(box); // inside the dialog of the field, so its Tab key reaches it
    box.showPopover();
    WW.placePop(box, input);
    if (byKeyboard) face.focus({ preventScroll: true });
    else input.select(); // typing replaces the time
  }

  // value: "HH:MM". The element has a `value` too, always a real time. onChange gets the new one.
  WW.timePicker = function timePicker(value, onChange, options) {
    const { id, label } = options || {};
    const input = h('input', { type: 'text', class: 'time-input', id, 'aria-label': label || T('Time'), autocomplete: 'off', spellcheck: 'false', maxlength: '12' });
    const el = h('span', { class: 'time-field' }, input, WW.icon('clock', 18));
    const field = {
      input,
      minutes: toMinutes(value),
      set(minutes, typing) {
        const changed = minutes !== field.minutes;
        field.minutes = minutes;
        if (!typing) input.value = shown(minutes);
        if (open && open.field === field) open.refresh();
        if (changed && onChange) onChange(toText(minutes));
      },
    };
    Object.defineProperty(el, 'value', { get: () => toText(field.minutes) });
    input.value = shown(field.minutes);
    input.addEventListener('input', () => { const typed = read(input.value, field.minutes); if (typed !== null) field.set(typed, true); });
    input.addEventListener('blur', () => { input.value = shown(field.minutes); }); // what cannot be read goes back to the last time
    input.addEventListener('click', () => { if (open && open.field === field) close(); else show(field); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'F4' || (event.altKey && event.key === 'ArrowDown')) { event.preventDefault(); show(field, true); }
    });
    return el;
  };

  // On the window, before the dialogs: Escape closes the clock (and takes back what it chose), not the dialog behind it.
  window.addEventListener('keydown', (event) => {
    if (!open) return;
    const { field, box, face, before } = open;
    const stop = () => { event.preventDefault(); event.stopPropagation(); };
    if (event.key === 'Escape') { stop(); field.set(before); close(true); return; }
    if (event.target === face) {
      const onHour = open.part === 'hour';
      const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: onHour ? 3 : 5, PageDown: onHour ? -3 : -5 }[event.key];
      if (step) { stop(); field.set((field.minutes + step * (onHour ? 60 : 1) + DAY) % DAY); return; }
      if (event.key === 'Enter' || event.key === ' ') { stop(); if (onHour) open.choosePart('minute'); else close(true); return; }
    }
    if (box.contains(event.target)) {
      if (event.key === 'Tab') { event.stopPropagation(); WW.keepTabInside(box, event); }
    } else if (event.target === field.input && event.key === 'ArrowDown' && !event.altKey) { stop(); face.focus({ preventScroll: true }); } else if (event.key === 'Enter') { stop(); close(); } else if (!['Shift', 'Control', 'Alt'].includes(event.key)) close(); // typing in the field, or leaving it
  }, true);

  window.addEventListener('pointerdown', (event) => {
    if (open && !open.box.contains(event.target) && event.target !== open.field.input) close();
  }, true);
  window.addEventListener('blur', () => close());
  window.addEventListener('resize', () => close());
  window.addEventListener('scroll', (event) => { if (open && event.target !== open.field.input) WW.placePop(open.box, open.field.input); }, true);
})();
