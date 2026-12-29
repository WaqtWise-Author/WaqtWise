'use strict';

// The Desk theme: the parts of the pages that it arranges in its own way (its colors and shapes are in look-desk.css).
// The day is one list, a line for each task under a line for each zone, and the chosen task stays open beside it.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T } = WW;
  const { band, dayOf } = WW.art;
  const i18n = window.WWI18n;

  // ---- The month at the side ------------------------------------------------------------------------------------------

  const pad = (n) => String(n).padStart(2, '0');
  let month = null; // { y, m } on screen (m: 0 to 11)
  let monthFor = null; // the day it was opened for: another day brings its own month

  function calendar() {
    const { dayKey, todayKey, settings } = WW.state;
    const box = h('div', { class: 'desk-cal', role: 'group', 'aria-label': T('Calendar') });
    if (!dayKey) return box;
    if (monthFor !== dayKey) { monthFor = dayKey; month = { y: Number(dayKey.slice(0, 4)), m: Number(dayKey.slice(5, 7)) - 1 }; }
    const step = (n) => {
      const d = new Date(Date.UTC(month.y, month.m + n, 1));
      month = { y: d.getUTCFullYear(), m: d.getUTCMonth() };
      const fresh = calendar();
      box.replaceWith(fresh);
      fresh.querySelector(`[data-step-month="${n}"]`).focus();
    };
    const arrow = (n, label) => h('button', { class: 'desk-cal-step', type: 'button', 'data-step-month': String(n), 'aria-label': label, title: label, onclick: () => step(n) }, WW.icon(WW.arrowIcon(n < 0 ? 'prev' : 'next'), 16, 2));
    const first = settings.weekStart || 0;
    const blanks = (new Date(Date.UTC(month.y, month.m, 1)).getUTCDay() - first + 7) % 7;
    const days = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
    const cells = [0, 1, 2, 3, 4, 5, 6].map((i) => h('span', { class: 'desk-cal-wd', title: i18n.weekdayLong((first + i) % 7), text: i18n.getLanguage() === 'ar' ? 'حنثرخجس'[(first + i) % 7] : i18n.weekdayShort((first + i) % 7).slice(0, 2) }));
    for (let i = 0; i < blanks; i += 1) cells.push(h('span'));
    for (let d = 1; d <= days; d += 1) {
      const key = `${month.y}-${pad(month.m + 1)}-${pad(d)}`;
      const on = key === dayKey && WW.state.view === 'daily';
      cells.push(h('button', {
        class: `desk-cal-day${on ? ' on' : ''}${key === todayKey ? ' today' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-current': key === todayKey ? 'date' : null,
        'aria-label': `${d} ${i18n.monthLong(month.m)}`, text: String(d), onclick: () => WW.showDay(key),
      }));
    }
    box.append(h('div', { class: 'desk-cal-head' }, h('b', { text: `${i18n.monthLong(month.m)} ${month.y}` }), arrow(-1, T('Previous Month')), arrow(1, T('Next Month'))),
      h('div', { class: 'desk-cal-grid' }, cells));
    return box;
  }

  // ---- The chosen task, beside the day ----------------------------------------------------------------------------------

  const roomBeside = window.matchMedia('(min-width: 1181px)');
  const occ = (t) => `${t.taskId}@${t.dateKey}`;
  const pane = { host: null, box: null, chosen: null, shown: null, last: '', closed: false }; // chosen: what the person clicked; shown: what is on screen

  function markRow() {
    document.querySelectorAll('#view .task[data-occ]').forEach((row) => row.classList.toggle('sel', !pane.closed && row.getAttribute('data-occ') === pane.shown));
  }
  function closePane() {
    const row = Array.from(document.querySelectorAll('#view .task[data-occ]')).find((x) => x.getAttribute('data-occ') === pane.shown);
    Object.assign(pane, { closed: true, chosen: null, shown: null, box: null, last: '' });
    if (pane.host) { clear(pane.host); pane.host.hidden = true; }
    markRow();
    if (row) row.focus({ preventScroll: true });
  }

  // The pane is made again with the page (every 30 seconds): how far it was scrolled and the button that had the keyboard.
  function remember() {
    const { host, box } = pane;
    if (!host || !box || !box.isConnected) return null;
    const top = host.scrollTop;
    const el = box.contains(document.activeElement) ? document.activeElement : null;
    return () => {
      if (!pane.host || !pane.host.isConnected || !pane.box) return;
      pane.host.scrollTop = top;
      const again = el && (el.isConnected ? el : el.id && pane.box.querySelector(`#${el.id}`));
      if (again) again.focus({ preventScroll: true });
    };
  }

  // Asked for by WW.openTaskDetails: a place with the same parts as a dialog, or null for the usual window.
  function details({ d, taskId, dateKey, quiet }) {
    if (WW.state.view !== 'daily' || !pane.host || !pane.host.isConnected || !roomBeside.matches || document.querySelector('.overlay')) return null;
    const key = `${taskId}@${dateKey}`;
    const t = WW.state.day.zones.flatMap((z) => z.tasks).find((x) => occ(x) === key);
    if (quiet && (key !== pane.wanted || pane.closed)) return null; // another task was chosen in the meantime
    if (!t) return null; // a task of another day (from the bell, for example) opens in the window
    const now = JSON.stringify([d, t.leftLabel, t.overdue, i18n.getLanguage()]);
    if (quiet && now === pane.last && pane.box && pane.box.isConnected) return null; // nothing changed: the keyboard stays where it is
    const byKeyboard = !quiet && document.activeElement && document.activeElement.matches('.task:focus-visible');
    if (!quiet) pane.chosen = key;
    const putBack = pane.shown === key ? remember() : null; // the same task with a new time: the reader stays at the same line
    const head = t.leftLabel ? `${T('In Progress')}, ${T('{time} left', { time: t.leftLabel })}` : t.overdue ? T('Not Done') : '';
    const body = h('div', { class: 'desk-pane-body' });
    const footer = h('div', { class: 'desk-pane-foot' });
    const box = h('div', { class: 'desk-pane-box' },
      h('div', { class: 'desk-pane-head' },
        h('div', {}, head ? h('p', { class: `desk-pane-state ${t.leftLabel ? 'live' : 'late'}`, text: head }) : null, h('h2', { text: d.title })),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': T('Close'), title: T('Close'), onclick: closePane }, WW.icon('close', 17, 2))),
      body, footer);
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePane(); } });
    Object.assign(pane, { closed: false, shown: key, wanted: key, box, last: now });
    pane.host.hidden = false;
    clear(pane.host).appendChild(box);
    markRow();
    if (putBack) queueMicrotask(putBack); // when its text and buttons are in
    if (byKeyboard) setTimeout(() => { const edit = footer.querySelector('#details-edit'); if (edit) edit.focus(); }, 0);
    return { box, body, footer, close: closePane };
  }

  // After the day is drawn: the task the person chose, or (today) the one in progress, or the next one.
  function fillPane(data) {
    const tasks = data.zones.flatMap((z) => z.tasks);
    const chosen = tasks.find((t) => occ(t) === pane.chosen);
    const pick = chosen || (data.isCurrentDay ? tasks.find((t) => t.inProgress) || tasks.find((t) => !t.done && !t.overdue) : null);
    if (!pick || pane.closed || !roomBeside.matches) {
      if (!pane.closed) Object.assign(pane, { box: null, shown: null, last: '' });
      clear(pane.host);
      pane.host.hidden = true;
      return;
    }
    pane.wanted = occ(pick);
    if (pane.shown !== pane.wanted) { clear(pane.host); pane.last = ''; }
    markRow();
    WW.openTaskDetails({ taskId: pick.taskId, dateKey: pick.dateKey, quiet: true });
  }
  roomBeside.addEventListener('change', () => { if (WW.look() === 'desk' && WW.state.view === 'daily' && WW.state.day && pane.host) fillPane(WW.state.day); });

  // ---- Daily View ---------------------------------------------------------------------------------------------------------

  function zone(z, data, parts) {
    const over = data.isCurrentDay && z.isPast && z.taskCount > 0 && z.doneCount === z.taskCount && !z.continued.length;
    const empty = z.taskCount === 0 && !z.continued.length;
    const open = !empty && parts.isOpen(data, z, !(WW.state.settings.collapseZones && over));
    const name = h('span', { class: 'desk-zone-name' }, WW.zoneIcon(z.index, 20), h('h2', { class: 'zone-name', text: z.name }));
    return h('section', { class: `zone z${z.index} ${z.isCurrent ? 'current' : ''} ${open ? '' : 'folded'}`, 'aria-label': z.name },
      h('div', { class: 'desk-zone', title: `${z.startLabel} – ${z.endLabel}` },
        empty ? name : h('button', {
          class: 'desk-zone-fold', type: 'button', 'data-zone-toggle': String(z.index), 'aria-expanded': String(open), 'aria-label': T(open ? 'Hide {zone} zone' : 'Show {zone} zone', { zone: z.name }),
          onclick: () => parts.setOpen(data, z, !open),
        }, name, WW.icon(open ? 'chevron-up' : 'chevron-down', 15, 2.2)),
        z.isCurrent ? h('span', { class: 'desk-left', text: T('{time} left', { time: z.minutesLeftLabel }) }) : null,
        parts.chips(z, data),
        h('span', { class: 'desk-zone-side' },
          h('span', { class: 'zone-range', text: `${z.startLabel} – ${z.endLabel}` }),
          h('span', { class: 'desk-free', title: `${T('Total')} ${z.totalLabel}, ${T('Scheduled')} ${z.scheduledLabel}`, text: T('{free} free', { free: z.freeLabel }) }),
          h('span', { class: 'desk-count', 'aria-label': T('{done} of {total} done', { done: z.doneCount, total: z.taskCount }), text: `${z.doneCount}/${z.taskCount}` }),
          h('button', { class: 'desk-add', type: 'button', 'aria-label': T('Add a task to {zone}', { zone: z.name }), title: T('Add a Task to This Zone'), onclick: () => WW.addToZone(z, data) }, WW.icon('plus', 16, 2.2)))),
      open ? parts.tasks(z) : null);
  }

  function day(data, parts) {
    pane.host = h('aside', { class: 'desk-pane', 'aria-label': T('Task Details'), hidden: !pane.box || pane.closed });
    if (pane.box && !pane.closed) pane.host.appendChild(pane.box); // the same one, so it does not blink when the day is drawn again
    if (WW.state.day !== pane.day && pane.day && pane.day.planningDayKey !== data.planningDayKey) Object.assign(pane, { closed: false, chosen: null });
    pane.day = data;
    queueMicrotask(() => { if (pane.host.isConnected) fillPane(data); });
    const facts = [T('{done} of {total} done', { done: data.doneCount, total: data.taskCount }), data.freeHint].filter(Boolean);
    return [
      h('div', { class: 'day-head desk-head' },
        h('div', { class: 'day-info' },
          h('h1', { class: 'day-title', text: data.dateTitle }),
          h('div', { class: 'day-sub' }, data.hijri ? h('span', { class: 'hijri', text: data.hijri }) : null, h('span', { text: data.planningLine }), facts.map((x) => h('span', { class: 'desk-fact', text: x })))),
        h('div', { class: 'desk-days' }, parts.weekStrip, parts.actions)),
      h('div', { class: 'desk-band', role: 'img', 'aria-label': data.zones.map((z) => `${WW.arrowHead(z.name)} ${z.startLabel}`).join(T(', ')) }, band(dayOf(data))),
      h('div', { class: 'desk-body' }, h('div', { class: 'desk-list' }, data.zones.map((z) => zone(z, data, parts))), pane.host)];
  }

  // ---- Statistics ---------------------------------------------------------------------------------------------------------

  // "By Zone" as a table: how many tasks were done in each zone on each day (or month) of the range.
  function zonesTable(data) {
    const { items, unit } = data.bars;
    if (unit === 'zone' || items.length > 14) return null;
    const most = Math.max(1, ...items.flatMap((it) => it.zones.map((z) => z.done)));
    return h('section', { class: 'stats-card zones-card desk-table-card', 'aria-label': T('By Zone') },
      h('h2', { text: T('By Zone') }), h('div', { class: 'sub', text: T('Tasks done in each zone. Darker = more.') }),
      h('table', { class: 'desk-table' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: T('Zone') }), items.map((it) => h('th', { scope: 'col', title: it.title, text: it.label })), h('th', { scope: 'col', text: T('Done') }), h('th', { scope: 'col', text: '%' }))),
        h('tbody', {}, data.zones.map((z, i) => h('tr', { class: `z${z.index}` },
          h('th', { scope: 'row' }, h('span', { class: 'zone-label' }, WW.zoneIcon(z.index, 18), z.name)),
          items.map((it) => {
            const c = it.zones[i];
            const share = c.done / most;
            return h('td', { title: T('{title}: {done} of {total} done', { title: it.title, done: c.done, total: c.total }) },
              h('span', { class: `desk-cell${share > 0.55 ? ' strong' : ''}`, style: { background: c.done ? `color-mix(in srgb, var(--accent) ${Math.round(18 + share * 82)}%, var(--surface-2))` : 'var(--surface-2)' }, text: c.total || !it.future ? String(c.done) : '' }));
          }),
          h('td', { class: 'desk-of', text: T('{done} of {total}', { done: z.done, total: z.total }) }), h('td', { class: 'desk-pct', text: `${z.pct}%` }))))));
  }

  // ---- The task form: the day under it, with a mark where the task starts ---------------------------------------------------

  function formHead(dialog) {
    const note = h('p', { class: 'desk-form-note', 'aria-live': 'polite' });
    const picture = h('div', {});
    dialog.box.classList.add('desk-dialog');
    dialog.footer.before(h('div', { class: 'desk-form-day' }, note, picture));
    return (placement) => {
      const { day: data } = WW.state;
      if (!data) return;
      clear(picture).appendChild(band(dayOf(data, placement || undefined)));
      note.textContent = placement ? T('Falls in {zone}, {range}', { zone: placement.zoneName, range: placement.rangeLabel }) : '';
    };
  }

  WW.layouts.desk = { topNav: 'side', navFoot: calendar, leftInRow: true, day, details, remember, statsCards: { zones: zonesTable }, formHead };
})();
