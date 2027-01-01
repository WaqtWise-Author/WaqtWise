'use strict';

// WaqtWise - main screen logic (Daily View, navigation, bell, menu).

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T, TP, arrowHead } = WW;

  WW.state = { settings: null, categories: [], cities: [], countries: [], methods: [], dayKey: null, view: 'daily', day: null, zoneOpen: {} };

  const view = () => document.getElementById('view');
  const anyDialogOpen = () => document.querySelector('.overlay') !== null || WW.calendarOpen(); // the page is not redrawn under it

  // The page follows the saved choice; "system" leaves it to the Windows setting (see styles.css), and "sun" is light while the
  // sun is up in the city and dark after it has set. The main process says when that turns ('theme-changed').
  const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function sunTheme(theme) {
    if (theme !== 'sun') return theme;
    const { up } = WW.state.daylight || { up: null };
    if (up === null) return 'system'; // no sunrise or sunset today (very far north or south)
    return up ? 'light' : 'dark';
  }

  WW.themeNow = effectiveTheme;
  function effectiveTheme() {
    const saved = sunTheme(WW.state.settings && WW.state.settings.theme);
    if (saved === 'light' || saved === 'dark') return saved;
    return darkQuery && darkQuery.matches ? 'dark' : 'light';
  }

  function updateThemeButton() {
    const button = document.getElementById('theme-btn');
    if (!button) return;
    const dark = effectiveTheme() === 'dark';
    const label = T(dark ? 'Switch to Light Theme' : 'Switch to Dark Theme');
    clear(button).appendChild(WW.icon(dark ? 'sun' : 'moon'));
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  WW.applyTheme = function applyTheme(chosen) {
    const theme = sunTheme(chosen);
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    updateThemeButton();
  };

  // The same, after asking where the sun is (a new choice, another city, sunrise or sunset).
  WW.refreshTheme = async function refreshTheme() {
    if (WW.state.settings.theme === 'sun') WW.state.daylight = await WW.call('getDaylight');
    WW.applyTheme(WW.state.settings.theme);
  };

  // The parts that stick under the top bar need its real height (it wraps on narrow windows).
  function fitTopbar() {
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    document.documentElement.style.setProperty('--topbar-h', `${bar.offsetHeight}px`);
    document.documentElement.style.setProperty('--tools-w', `${bar.querySelector('.topbar-right').offsetWidth}px`); // the title of a page may stand beside them
  }

  // Settings -> General: the scroll bar of the main window, and the ones of windows, menus and lists (see styles.css).
  WW.applyScrollbars = function applyScrollbars(settings) {
    const root = document.documentElement;
    root.toggleAttribute('data-page-scrollbar', settings.showPageScrollbar === true);
    root.toggleAttribute('data-list-scrollbars', settings.showListScrollbars === true);
  };

  async function chooseTheme(theme) {
    try {
      WW.state.settings = await WW.call('saveSettings', { theme });
      await WW.refreshTheme();
      if (WW.state.view === 'settings') WW.renderSettings();
      return true;
    } catch (error) {
      WW.toast(error.message, 'error');
      return false;
    }
  }

  // The sun and moon button is a choice by hand. When it ends an automatic one, the person is told and can take it back.
  async function toggleTheme() {
    const before = WW.state.settings.theme;
    if (!await chooseTheme(effectiveTheme() === 'dark' ? 'light' : 'dark') || (before !== 'sun' && before !== 'system')) return;
    WW.toast(T('Light and dark are now set by hand.'), '', {
      label: before === 'sun' ? T('Back to Automatic') : T('Follow Windows'), ms: 8000, onClick: () => chooseTheme(before),
    });
  }

  // ---- Daily View ---------------------------------------------------------------------------------------------

  const SVG_NS = 'http://www.w3.org/2000/svg';

  // A ring showing "pct" percent. Built with SVG elements (no markup from data).
  function donut(size, radius, stroke, pct, color, numberSize) {
    const c = 2 * Math.PI * radius;
    const mid = size / 2;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('aria-hidden', 'true');
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `rotate(-90 ${mid} ${mid})`);
    [['var(--border)', c], [color, (c * pct) / 100]].forEach(([stroke_color, dash]) => {
      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', String(mid));
      circle.setAttribute('cy', String(mid));
      circle.setAttribute('r', String(radius));
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', stroke_color);
      circle.setAttribute('stroke-width', String(stroke));
      circle.setAttribute('stroke-dasharray', `${dash} ${c}`);
      g.appendChild(circle);
    });
    svg.appendChild(g);
    return h('div', { class: 'donut', style: { width: `${size}px`, height: `${size}px` } },
      svg, h('div', { class: 'donut-num', style: { fontSize: `${numberSize}px` }, text: `${pct}%` }));
  }

  const percent = (done, total) => (total ? Math.round((done / total) * 100) : 0);

  // The task row follows Settings -> Daily View: each piece of information is shown only when it is switched on there.
  // `info` may be passed in (the Settings preview does), otherwise the saved choice is used.
  function taskRow(t, info) {
    const show = info || (WW.state.settings && WW.state.settings.taskInfo) || {};
    const tags = [];
    if (show.category && t.categoryName) {
      tags.push(h('span', { class: 'tag pill' }, h('span', { class: 'dot', style: { background: t.categoryColor } }), t.categoryName));
    }
    if (show.status && t.overdue) tags.push(h('span', { class: 'tag late', text: T('Not Done') }));
    if (show.status && t.inProgress) tags.push(h('span', { class: 'tag live', text: t.leftLabel && WW.layout('leftInRow') ? T('{time} left', { time: t.leftLabel }) : T('In Progress') }));
    if (show.conflicts && t.overlaps) {
      const names = (t.conflictWith || []).map((n) => `“${n}”`).join(T(', '));
      tags.push(h('span', { class: 'tag warn conflict', title: T('Overlaps Another Task') },
        WW.icon('warn', 13, 2.6), names ? T('Conflict with {names}', { names }) : T('Conflict')));
    }
    if (show.backupStart && t.startWarning) tags.push(h('span', { class: 'tag warn', title: t.startWarning, text: T('⚠ Backup start time') }));
    if (show.continues && t.extendsPastZoneEnd) tags.push(h('span', { class: 'tag', title: T('Continues into the Next Zone'), text: T('→ Continues into next zone') }));
    if (show.repeat && t.repeatSummary) tags.push(h('span', { class: 'tag', title: T('Repeat'), text: `↻ ${t.repeatSummary}` }));
    if (show.startRule && t.startRuleLabel) tags.push(h('span', { class: 'tag', text: t.startRuleLabel }));
    if (show.reminders && t.reminderOffsets && t.reminderOffsets.length) {
      const labels = t.reminderOffsets.slice().sort((x, y) => y - x).map((n) => WW.offsetLabel(n)).join(T(', '));
      tags.push(h('span', { class: 'tag', title: T('Reminders') }, WW.icon('bell', 13, 2), labels));
    }
    if (show.fullScreen && t.hasFullScreen) tags.push(h('span', { class: 'tag', text: T('Full-Screen Alert') }));

    const check = h('button', {
      class: `check ${t.done ? 'on' : ''}`, type: 'button', disabled: Boolean(t.future && !t.done), title: t.future && !t.done ? T('This task is on a day that has not come yet') : null,
      'aria-label': T(t.done ? 'Mark "{title}" as not done' : 'Mark "{title}" as done', { title: t.title }), 'aria-pressed': String(t.done),
      onclick: async (event) => {
        event.stopPropagation();
        try {
          await WW.call('setDone', { taskId: t.taskId, dateKey: t.dateKey, done: !t.done });
          // A small sound when a task becomes done (not when the tick is taken back).
          if (!t.done && WW.state.settings) WW.sounds.play(WW.state.settings.doneSound, WW.state.settings.doneSoundVolume);
          WW.afterChange();
        } catch (error) {
          WW.toast(error.message, 'error');
        }
      },
    }, WW.icon('check', 15, 3.4));

    return h('div', {
      class: `task ${t.done ? 'done' : ''} ${t.overdue ? 'overdue' : ''} ${t.inProgress ? 'live' : ''}`, role: 'button', tabindex: '0', 'data-occ': `${t.taskId}@${t.dateKey}`,
      'aria-label': `${t.title}, ${t.startLabel}`,
      onclick: () => WW.openTaskDetails({ taskId: t.taskId, dateKey: t.dateKey }),
      onkeydown: (e) => {
        if (e.target !== e.currentTarget) return; // a key pressed on the tick button belongs to the button
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          WW.openTaskDetails({ taskId: t.taskId, dateKey: t.dateKey });
        }
      },
    },
      check,
      show.time || show.endTime
        ? h('div', { class: 'task-time' },
          show.time ? t.startLabel : t.endLabel,
          show.time && show.endTime ? h('small', { class: 'task-end', text: `– ${t.endLabel}` }) : null,
          show.time && t.afterMidnight ? h('small', { text: T('next day') }) : null)
        : null,
      h('div', { class: 'task-main' },
        h('div', { class: 'task-title', text: t.title, title: t.title }),
        tags.length ? h('div', { class: 'task-meta' }, tags) : null,
        show.notes && t.notesLine ? h('div', { class: 'task-notes', text: t.notesLine }) : null),
      show.duration ? h('div', { class: 'task-duration', text: t.durationLabel }) : null,
      show.priority ? h('span', { class: `prio ${t.priority}`, role: 'img', 'aria-label': T('{priority} priority', { priority: T(t.priority) }), title: T('{priority} priority', { priority: T(t.priority) }) }) : null);
  }

  WW.taskRow = taskRow;

  // Zones that can be folded into one line (Settings -> Daily View): a zone with nothing in it, and - on today - a zone
  // that is over with every task done. A zone that is over with something not done always stays open.
  function zoneKey(day, z) { return `${day.planningDayKey}#${z.index}`; }
  function isFoldable(day, z) {
    if (!(WW.state.settings && WW.state.settings.collapseZones)) return false;
    if (z.continued.length > 0) return false;
    if (z.taskCount === 0) return true;
    return Boolean(day.isCurrentDay && z.isPast && z.doneCount === z.taskCount);
  }
  function setZoneOpen(day, z, open) {
    WW.state.zoneOpen[zoneKey(day, z)] = open;
    const memory = { index: z.index, open };
    renderDay();
    const btn = view().querySelector(`.zone.z${memory.index} [data-zone-toggle]`);
    if (btn) btn.focus({ preventScroll: true });
  }

  function foldedZone(day, z) {
    const summary = z.taskCount === 0
      ? T('No tasks · {free} free', { free: z.freeLabel })
      : `✓ ${T('{done} of {total} done', { done: z.doneCount, total: z.taskCount })}`;
    return h('section', { class: `zone z${z.index} folded`, 'aria-label': z.name },
      h('button', {
        class: 'zone-fold', type: 'button', 'data-zone-toggle': String(z.index), 'aria-expanded': 'false',
        'aria-label': `${T('Show {zone} zone', { zone: z.name })}: ${summary}`,
        onclick: () => setZoneOpen(day, z, true),
      },
      h('span', { class: 'zf-icon' }, WW.zoneIcon(z.index, 22)),
      h('span', { class: 'zf-name', text: z.name }),
      h('span', { class: 'zf-range', text: `${z.startLabel} – ${z.endLabel}` }),
      h('span', { class: `zf-sum${z.taskCount ? ' ok' : ''}` }, summary, h('span', { class: 'zf-chev', 'aria-hidden': 'true' }, WW.icon('chevron-down', 16, 2.4)))));
  }

  // The pieces of a zone: every theme shows the same ones (see WW.layout).
  function zoneTimeline(z) {
    const fill = h('div', { class: 'timeline-fill' });
    // Square, touching pieces: back-to-back tasks look like one continuous band.
    z.segments.forEach((s) =>
      fill.appendChild(h('div', {
        class: `seg ${s.done ? 'done' : ''}`,
        title: s.title,
        // Each task piece takes its category's color (the zone color when it has no category).
        style: Object.assign({ insetInlineStart: `${s.leftPct}%`, width: `${s.widthPct}%` }, s.color ? { background: s.color } : {}),
      })));
    const timeline = h('div', { class: 'timeline' }, fill);
    z.confSegs.forEach((c) =>
      timeline.appendChild(h('div', { class: 'conflict-seg', title: c.title, style: { insetInlineStart: `${c.leftPct}%`, width: `${c.widthPct}%` } })));
    if (z.nowPct !== null) timeline.appendChild(h('div', { class: 'now', style: { insetInlineStart: `${z.nowPct}%` }, title: T('Now') }));
    return timeline;
  }

  function zoneTasks(z) {
    const body = h('div', { class: 'zone-body' });
    z.continued.forEach((c) =>
      body.appendChild(h('div', {
        class: 'continues', role: 'button', tabindex: '0', text: T('↳ Continues from “{title}” ({minutes} here, until {end})', { title: c.title, minutes: c.minutesLabel, end: c.endLabel }),
        onclick: () => WW.openTaskDetails({ taskId: c.taskId, dateKey: c.dateKey }),
      })));
    if (z.tasks.length === 0 && z.continued.length === 0) {
      body.appendChild(h('div', { class: 'empty-zone', text: T('No tasks in this zone yet.') }));
    }
    z.tasks.forEach((t) => body.appendChild(taskRow(t)));
    return body;
  }

  function zoneFigures(z) {
    return [
      h('span', { class: 'fig' }, T('Total'), ' ', h('b', { text: z.totalLabel })),
      h('span', { class: 'fig' }, T('Scheduled'), ' ', h('b', { text: z.scheduledLabel })),
      h('span', { class: 'fig free' }, T('Free'), ' ', h('b', { text: z.freeLabel }))];
  }

  function zoneChips(z, day) {
    const notDone = z.isPast && day.isCurrentDay ? z.taskCount - z.doneCount : 0;
    return [
      z.isCurrent ? h('span', { class: 'band-chip now-chip', text: T('NOW') }) : null,
      notDone > 0 ? h('span', { class: 'band-chip notdone-chip', text: TP(notDone, '{n} not done', '{n} not done') }) : null,
      z.conflictCount ? h('span', { class: 'band-chip conflict-chip' }, WW.icon('warn', 13, 2.6), TP(z.conflictCount, '1 conflict', '{n} conflicts')) : null];
  }

  function zoneSection(z, day) {
    if (isFoldable(day, z) && !WW.state.zoneOpen[zoneKey(day, z)]) return foldedZone(day, z);
    const foldBack = isFoldable(day, z);
    const pct = percent(z.doneCount, z.taskCount);

    return h('section', { class: `zone z${z.index} ${z.isCurrent ? 'current' : ''}`, 'aria-label': z.name },
      h('div', { class: 'zone-band' },
        h('div', { class: 'zone-band-left' },
          WW.zoneIcon(z.index, 26),
          h('h2', { class: 'zone-name' }, z.name),
          zoneChips(z, day)),
        h('span', { class: 'zone-band-right' },
          h('span', { class: 'zone-range', text: `${z.startLabel} – ${z.endLabel}` }),
          foldBack ? h('button', {
            class: 'zone-unfold', type: 'button', 'data-zone-toggle': String(z.index), 'aria-expanded': 'true',
            'aria-label': T('Hide {zone} zone', { zone: z.name }), title: T('Hide {zone} zone', { zone: z.name }),
            onclick: () => setZoneOpen(day, z, false),
          }, WW.icon('chevron-up', 16, 2.4)) : null)),
      h('div', { class: 'zone-summary' },
        h('div', { class: 'zone-summary-main' },
          h('div', { class: 'zone-times' }, h('span', { text: z.startLabel }), zoneTimeline(z), h('span', { text: z.endLabel })),
          h('div', { class: 'zone-figures' }, zoneFigures(z))),
        h('div', { class: 'zone-done', role: 'img', 'aria-label': T('{pct}% done: {done} of {total} tasks', { pct, done: z.doneCount, total: z.taskCount }) },
          donut(76, 30, 8, pct, 'var(--zf)', 16),
          h('div', {},
            h('div', { class: 'stat-label', text: T('Completed') }),
            h('div', { class: 'stat-value' }, T('{done} of {total}', { done: z.doneCount, total: z.taskCount }))))),
      zoneTasks(z));
  }

  function heroCard(day) {
    const cur = day.currentZone;
    const pct = percent(day.doneCount, day.taskCount);
    const title = cur ? cur.name : day.isCurrentDay ? T('Between Zones') : T('Day Overview');
    const sub = cur
      ? [h('b', { text: cur.timeLeftLabel }), cur.nextName ? T(' until {zone} · ', { zone: arrowHead(cur.nextName) }) : T(' left · '), T('{free} free in this zone', { free: cur.freeLabel })]
      : [TP(day.taskCount, '{n} task planned for this day', '{n} tasks planned for this day')];

    const bars = h('div', { class: 'strip-bars' });
    const labels = h('div', { class: 'strip-labels' });
    day.zones.forEach((z) => {
      const grow = `${z.minutes} 1 0`;
      const dim = day.isCurrentDay && !z.isCurrent ? 0.45 : 1;
      bars.appendChild(h('div', { class: `z${z.index}`, style: { flex: grow, opacity: String(dim) }, title: `${z.name} · ${z.startLabel} – ${z.endLabel}` }));
      // A short zone (like Maghrib) has no room for its name: it goes on a second line instead of being cut off.
      const narrow = day.zones.length > 0 && (z.minutes / day.zones.reduce((n, x) => n + x.minutes, 0)) < 0.09;
      if (narrow) labels.classList.add('has-narrow');
      labels.appendChild(h('div', { class: narrow ? 'narrow' : '', style: { flex: grow }, text: arrowHead(z.name) }));
    });
    const strip = h('div', { class: 'day-strip' }, bars);
    if (day.dayNowPct !== null) strip.appendChild(h('div', { class: 'strip-now', style: { insetInlineStart: `${day.dayNowPct}%` }, title: T('Now') }));
    strip.appendChild(labels);

    return h('section', { class: 'hero', 'aria-label': T('Right Now') },
      h('div', { class: 'hero-top' },
        h('div', {},
          h('div', { class: 'hero-eyebrow', text: cur ? T('RIGHT NOW') : day.isCurrentDay ? T('TODAY') : T('OVERVIEW') }),
          h('div', { class: 'hero-title', text: title }),
          h('div', { class: 'hero-sub' }, sub)),
        h('div', { class: 'hero-cards' },
          h('div', { class: 'stat-card', role: 'img', 'aria-label': T('Done {done} of {total} tasks ({pct}%)', { done: day.doneCount, total: day.taskCount, pct }) },
            donut(64, 25, 7, pct, 'var(--accent)', 14),
            h('div', {},
              h('div', { class: 'stat-label', text: day.isCurrentDay ? T('Done Today') : T('Done') }),
              h('div', { class: 'stat-value' }, `${day.doneCount} `, h('small', { text: `/ ${day.taskCount}` })))),
          day.isCurrentDay
            ? h('div', { class: 'stat-card plain' },
              h('div', { class: 'stat-label', text: T('In Progress') }),
              h('div', { class: 'stat-text', text: day.inProgress.length ? day.inProgress.join(T(', ')) : '—' }),
              day.freeHint ? h('div', { class: 'stat-hint', text: day.freeHint }) : null)
            : null)),
      strip);
  }

  // The page is drawn again every 30 seconds and after every change. The element that had the keyboard focus
  // (a task row or its tick button) gets it back, so keyboard users are not thrown to the top of the page.
  function focusMemory() {
    const el = document.activeElement;
    const row = el && el.closest ? el.closest('.task[data-occ]') : null;
    if (!row || !view().contains(el)) return null;
    return { occ: row.getAttribute('data-occ'), onCheck: el.classList.contains('check') };
  }
  function restoreFocus(memory) {
    if (!memory) return;
    const row = Array.from(view().querySelectorAll('.task[data-occ]')).find((r) => r.getAttribute('data-occ') === memory.occ);
    const target = row && (memory.onCheck ? row.querySelector('.check') : row);
    if (target) target.focus({ preventScroll: true });
  }

  // ---- the arrows beside the week strip: one day at a time, and holding the button keeps going -------------------------

  const STEP_FIRST_MS = 420; // how long the button is held before it starts repeating
  const STEP_SLOW_MS = 230; // the gap between repeated steps at first ...
  const STEP_FAST_MS = 120; // ... and after a while
  const hold = { dir: 0, timer: null, count: 0 };

  function addDaysToKey(key, n) {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d + n));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  // Moves the selected day by one. The key comes from the day that was asked for last, so quick repeats never skip or repeat a day.
  function stepDay(dir, ms) {
    const from = WW.state.dayKey || (WW.state.day && WW.state.day.planningDayKey);
    if (!from) return;
    WW.state.step = { dir, ms: ms || STEP_SLOW_MS };
    WW.showDay(addDaysToKey(from, dir));
  }

  function stopHolding() {
    hold.dir = 0;
    clearTimeout(hold.timer);
    hold.timer = null;
  }

  function holdTick() {
    if (!hold.dir) return;
    hold.count += 1;
    const ms = hold.count > 6 ? STEP_FAST_MS : STEP_SLOW_MS;
    stepDay(hold.dir, ms);
    hold.timer = setTimeout(holdTick, ms);
  }

  function stepButton(dir, label) {
    return h('button', {
      class: 'icon-btn sm step-btn', type: 'button', 'aria-label': label, title: label, 'data-step': String(dir),
      // A mouse or finger: one step at once, and more while it stays down. (The page is redrawn after each step, so the button
      // that was pressed is replaced; the release is caught on the whole document below.)
      onpointerdown: (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        stopHolding();
        hold.dir = dir;
        hold.count = 0;
        stepDay(dir, STEP_SLOW_MS);
        hold.timer = setTimeout(holdTick, STEP_FIRST_MS);
      },
      // The keyboard (Enter or Space) clicks with no pointer: one step, and the focus stays on the arrow.
      onclick: (e) => {
        if (e.detail === 0) { WW.state.focusStep = dir; stepDay(dir, STEP_SLOW_MS); }
      },
    }, WW.icon(WW.arrowIcon(dir < 0 ? 'prev' : 'next'), 18, 2.2));
  }

  for (const type of ['pointerup', 'pointercancel', 'blur', 'dragstart', 'contextmenu']) window.addEventListener(type, stopHolding);
  // A button let go outside the window sends no release: when the pointer moves with no button down, stop.
  window.addEventListener('pointermove', (e) => { if (hold.dir && e.buttons === 0 && e.pointerType === 'mouse') stopHolding(); });

  // The cards slide one place: the chosen day stays in the middle and the others move past it.
  // The new strip is drawn in its final place and every card starts one place away, then glides to where it belongs.
  function slideStrip(root, step) {
    const box = root.querySelector('.week-chips');
    const chips = box ? Array.from(box.children) : [];
    if (chips.length < 3 || !box.animate) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const slot = chips[1].offsetLeft - chips[0].offsetLeft; // one card plus the gap (negative when the page runs right to left)
    const fromX = step.dir * slot;
    const timing = { duration: step.ms, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)', fill: 'backwards' };
    chips.forEach((chip, i) => {
      chip.animate([{ transform: `translateX(${fromX}px)` }, { transform: 'translateX(0)' }], timing);
      const entering = i === (step.dir > 0 ? chips.length - 1 : 0); // the card that comes in from the edge
      if (entering) chip.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    });
    const left = chips[(chips.length >> 1) - step.dir];
    if (left) {
      const fade = h('span', { class: 'day-chip-fade', 'aria-hidden': 'true' });
      left.appendChild(fade);
      fade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: step.ms, easing: 'ease-out', fill: 'forwards' }).onfinish = () => fade.remove();
    }
  }

  function renderDay() {
    const day = WW.state.day;
    const memory = focusMemory();
    const putBack = WW.layout('remember') ? WW.layout('remember')() : null; // what the theme keeps across a redraw
    const root = clear(view());
    const step = WW.state.step;
    WW.state.step = null;

    const picker = h('input', {
      type: 'date', value: day.planningDayKey, 'aria-label': T('Jump to Date'),
      onchange: (e) => { if (e.target.value) WW.showDay(e.target.value); },
    });

    const week = day.week;
    const chip = (d) => h('button', {
      class: `day-chip${d.isSelected ? ' on' : ''}${d.isToday ? ' today' : ''}`, type: 'button',
      'aria-pressed': String(d.isSelected), 'aria-label': d.label, title: d.label,
      onclick: () => { if (!d.isSelected) WW.showDay(d.key); },
    },
    h('span', { class: 'day-chip-wd', text: d.isToday ? T('TODAY') : d.weekday.toUpperCase() }),
    h('span', { class: 'day-chip-n', text: String(d.day) }),
    h('span', { class: 'day-chip-track', 'aria-hidden': 'true' }, h('span', { class: 'day-chip-fill', style: { width: `${d.pct}%` } })));

    // One block for moving between the days, as wide as the seven days: the date at one end and "‹ Today ›" at the other, over the days.
    const nav = h('div', { class: 'day-nav' },
      h('div', { class: 'day-actions' },
        picker,
        h('div', { class: 'day-step' },
          stepButton(-1, T('Previous Day')),
          h('button', { class: 'btn', text: T('Today'), onclick: () => WW.showDay(WW.state.todayKey || day.currentPlanningDayKey) }),
          stepButton(1, T('Next Day')))),
      h('div', { class: 'week-chips', role: 'group', 'aria-label': T('Days of This Week') }, week.days.map(chip)));
    const arranged = WW.layout('day'); // the theme's own arrangement of the page, if it has one
    if (arranged) {
      root.append(...arranged(day, {
        nav, chips: zoneChips, timeline: zoneTimeline, figures: zoneFigures, tasks: zoneTasks, setOpen: setZoneOpen, row: taskRow, redraw: renderDay,
        isOpen: (d, z, usual) => { const chosen = WW.state.zoneOpen[zoneKey(d, z)]; return chosen === undefined ? usual : chosen; },
      }));
    } else {
      root.append(
        h('div', { class: 'day-head' },
          h('div', { class: 'day-info' },
            h('h1', { class: 'day-title', text: day.dateTitle }),
            h('div', { class: 'day-sub' },
              day.hijri ? h('span', { class: 'hijri', text: day.hijri }) : null,
              h('span', { text: day.planningLine }))),
          nav),
        heroCard(day),
        h('div', { class: 'zones' }, day.zones.map((z) => zoneSection(z, day))));
    }
    if (putBack) putBack();
    restoreFocus(memory);
    if (step) slideStrip(root, step);
    if (WW.state.focusStep) {
      const arrow = root.querySelector(`.step-btn[data-step="${WW.state.focusStep}"]`);
      WW.state.focusStep = 0;
      if (arrow) arrow.focus({ preventScroll: true });
    }
  }

  // A page that is drawn again between the press and the release of the mouse button takes the click away: its element is gone. That
  // happens when one click both brings the window to the front (which refreshes the page) and presses something. So a redraw of the
  // page on screen waits for the release (never longer than a moment: a release outside the window may not be reported).
  let press = null; // { over: promise, end() } while a button is down
  document.addEventListener('pointerdown', () => {
    if (press) press.end();
    const mine = {};
    mine.over = new Promise((resolve) => { mine.end = () => { if (press === mine) press = null; resolve(); }; });
    press = mine;
    setTimeout(mine.end, 1500);
  }, true);
  // The click comes right after the release and ends the wait. The timer is for a release without one (the browser may hold timers
  // back for a while after a press, so it is only the second way).
  window.addEventListener('click', () => { if (press) press.end(); });
  WW.buttonReleased = () => (press ? press.over : Promise.resolve());
  for (const type of ['pointerup', 'pointercancel', 'dragstart']) document.addEventListener(type, () => { if (press) setTimeout(press.end, 0); }, true);

  // Only the newest request may draw: an older answer that arrives late must not replace the day the person chose.
  WW.showDay = async function showDay(key) {
    const seq = WW.nextView();
    try {
      // Redrawing the same day (ticking a task, a background refresh) must not throw the page back to the top.
      const keepScroll = WW.state.view === 'daily' && WW.state.dayKey === key;
      const scrollY = window.scrollY;
      WW.state.view = 'daily';
      WW.state.dayKey = key;
      const day = await WW.call('getDay', key);
      if (keepScroll) await WW.buttonReleased();
      if (!WW.isLatestView(seq)) return;
      WW.state.day = day;
      WW.state.todayKey = day.currentPlanningDayKey;
      renderDay();
      if (keepScroll) window.scrollTo(0, scrollY);
      else if (WW.layout('day')) window.scrollTo(0, 0); // the theme's page begins with what is happening now
      else if (day.isCurrentDay) {
        // Opening today: when the zone happening now (or the next one with something in it) starts low on the screen,
        // scroll it up. When it is already well in view the top of the page - the "Right Now" card - stays.
        const target = view().querySelector('.zone.current') || view().querySelector('.zone:not(.folded)');
        if (target && target.scrollIntoView && target.getBoundingClientRect().top > window.innerHeight * 0.6) target.scrollIntoView({ block: 'start' });
      }
    } catch (error) {
      WW.toast(error.message, 'error');
    }
  };

  WW.showDaily = function showDaily() {
    return WW.showDay(WW.state.dayKey || WW.state.todayKey);
  };

  WW.showSettings = function showSettings(page) {
    WW.nextView();
    if (page) WW.state.settingsPage = page;
    WW.state.view = 'settings';
    WW.renderSettings();
    window.scrollTo(0, 0);
  };

  // Redraw the day on screen. If it was "today" and a new Planning Day has begun since (Fajr passed while the window
  // was open or hidden in the tray), move on to the new day instead of staying on yesterday.
  WW.refreshDay = async function refreshDay() {
    const key = WW.state.dayKey;
    const wasToday = key === WW.state.todayKey;
    await WW.showDay(key);
    // A new planning day has begun: go on to it (not when the person chose another day in the meantime).
    if (wasToday && WW.state.dayKey === key && WW.state.view === 'daily' && WW.state.todayKey && WW.state.todayKey !== WW.state.dayKey) {
      await WW.showDay(WW.state.todayKey);
    }
  };

  // Called after anything changes the data.
  WW.afterChange = async function afterChange() {
    refreshBell();
    WW.refreshSaveBanner();
    if (WW.state.view === 'daily') await WW.refreshDay();
    else if (WW.state.view === 'stats') await WW.showStats();
    else if (WW.state.view === 'prayers') await WW.showPrayers();
    else if (WW.state.view === 'free') await WW.showFree();
    else if (WW.state.view === 'routines') await WW.showRoutines();
  };

  // ---- Banner: the data could not be saved -----------------------------------------------------------------------

  // Shown as long as the last save failed, and hidden by itself when a save works again.
  WW.refreshSaveBanner = async function refreshSaveBanner() {
    const banner = document.getElementById('save-banner');
    if (!banner) return;
    let status;
    try {
      status = await window.api.call('getSaveStatus');
    } catch (error) {
      return;
    }
    if (status.ok) {
      banner.hidden = true;
      clear(banner);
      return;
    }
    clear(banner).append(
      h('div', { class: 'save-text' },
        T('Your changes could not be saved. Do not close WaqtWise yet.'),
        h('span', { class: 'save-reason', text: status.message })),
      h('button', { class: 'btn small', type: 'button', id: 'save-retry', text: T('Try Again'), onclick: async () => {
        try { await window.api.call('retrySave'); } catch (error) { /* the banner says why */ }
        await WW.refreshSaveBanner();
        const again = document.getElementById('save-banner');
        if (again && again.hidden) WW.toast(T('Saved'));
      } }),
      h('button', { class: 'btn small', type: 'button', id: 'save-export', text: T('Export a Copy'), onclick: () => WW.exportData() }));
    banner.hidden = false;
  };

  // ---- Bar: reminders or routines are paused (from the tray menu) -----------------------------------------------------

  WW.refreshPauseBanner = async function refreshPauseBanner(state) {
    const banner = document.getElementById('pause-banner');
    if (!banner) return;
    try {
      state = state || await window.api.getPauseState();
    } catch (error) {
      return;
    }
    const rows = [];
    const row = (kind, text) => h('div', { class: 'pause-row', 'data-kind': kind },
      h('span', { class: 'pause-text', text }),
      h('button', { class: 'btn small', type: 'button', id: `pause-resume-${kind}`, text: kind === 'routines' ? T('Resume Routines') : T('Resume Reminders'),
        onclick: async () => { try { await WW.refreshPauseBanner(await window.api.resumePause(kind)); } catch (error) { WW.toast(error.message, 'error'); } } }));
    if (state && state.reminders) rows.push(row('reminders', T('Reminders Paused Until {time}', { time: state.reminders.label })));
    if (state && state.routines) rows.push(row('routines', T('Routines Paused Until {time}', { time: state.routines.label })));
    clear(banner);
    banner.hidden = rows.length === 0;
    if (rows.length) banner.append(...rows);
  };

  // ---- Bell and menu ----------------------------------------------------------------------------------------------

  // restoreFocus: put the keyboard focus back on the bell (Escape), when it was inside the list.
  function closePopovers(restoreFocus) {
    const panel = document.getElementById('bell-panel');
    const bell = document.getElementById('bell-btn');
    const wasOpen = !panel.hidden;
    const focusInside = panel.contains(document.activeElement);
    panel.hidden = true;
    if (bell) bell.setAttribute('aria-expanded', 'false');
    if (wasOpen && (restoreFocus || focusInside) && bell) bell.focus();
  }

  // The bell shows reminders that were missed while the computer was off or asleep.
  // It shows a red number when there are some, and looks faded when there are none.
  WW.refreshBell = refreshBell;
  async function refreshBell() {
    const button = document.getElementById('bell-btn');
    if (!button) return null;
    try {
      const list = await WW.call('getMissed');
      WW.state.missedCount = list.length;
      button.classList.toggle('bell-empty', list.length === 0);
      const label = list.length === 0 ? T('No Missed Reminders') : TP(list.length, '{n} missed reminder', '{n} missed reminders');
      button.title = label;
      button.setAttribute('aria-label', label);
      let badge = button.querySelector('.bell-badge');
      if (list.length === 0) {
        if (badge) badge.remove();
      } else {
        if (!badge) { badge = h('span', { class: 'bell-badge', 'aria-hidden': 'true' }); button.appendChild(badge); }
        badge.textContent = list.length > 99 ? '99+' : String(list.length);
      }
      return list;
    } catch (error) {
      return null;
    }
  }

  async function toggleBell() {
    const panel = document.getElementById('bell-panel');
    const wasHidden = panel.hidden;
    closePopovers();
    if (!wasHidden) return;
    const list = (await refreshBell()) || [];
    clear(panel).appendChild(h('div', { class: 'popover-head' },
      h('h3', { text: T('Missed Reminders') }),
      list.length ? h('button', {
        class: 'link-btn', type: 'button', text: T('Clear All'),
        onclick: async () => {
          try { await WW.call('clearMissed'); } catch (error) { WW.toast(error.message, 'error'); }
          closePopovers();
          refreshBell();
        },
      }) : null));
    if (list.length === 0) panel.appendChild(h('div', { class: 'empty-zone', text: T('No missed reminders.') }));
    list.forEach((r) =>
      panel.appendChild(h('button', {
        class: 'upcoming-item', type: 'button',
        onclick: async () => {
          closePopovers();
          try { await WW.call('dismissMissed', { taskId: r.taskId, dateKey: r.dateKey }); } catch (error) { /* the task may be gone */ }
          refreshBell();
          WW.openTaskDetails({ taskId: r.taskId, dateKey: r.dateKey });
        },
      },
        h('span', { class: 'when', text: r.title }),
        h('span', { class: 'what', text: `${r.alreadyStarted ? T('Started') : T('Was due')} ${r.whenLabel} · ${r.zoneName}` }))));
    panel.hidden = false;
    document.getElementById('bell-btn').setAttribute('aria-expanded', 'true');
    // The keyboard moves into the list, to its first missed reminder (or "Clear All").
    const first = panel.querySelector('.upcoming-item') || panel.querySelector('button');
    if (first) first.focus();
  }

  // When the side menu closes, the keyboard focus goes back to the menu button (it was on a button that is now hidden).
  function closeDrawer() {
    const drawer = document.getElementById('drawer');
    const wasOpen = !drawer.hidden;
    drawer.hidden = true;
    document.getElementById('scrim').hidden = true;
    const button = document.getElementById('menu-btn');
    button.setAttribute('aria-expanded', 'false');
    if (wasOpen) button.focus({ preventScroll: true });
  }

  // The pages, in the order of the menu.
  const PAGES = () => [
    ['daily', 'calendar', T('Daily View'), () => WW.showDaily()],
    ['free', 'check', T('Free To-Do List'), () => WW.showFree()],
    ['routines', 'bell', T('Routines'), () => WW.showRoutines()],
    ['stats', 'chart', T('Statistics'), () => WW.showStats({ range: 'week' })],
    ['prayers', 'sun', T('Prayer Times & Zones'), () => WW.showPrayers({ range: 'year', anchorKey: WW.state.todayKey })],
    ['settings', 'gear', T('Settings'), () => WW.showSettings()],
  ];

  // In a theme that always shows the pages (a row at the top, or a list at the side), they are drawn here. On a narrow window the menu
  // button takes their place.
  WW.refreshNav = async function refreshNav() {
    const nav = document.getElementById('top-nav');
    if (!nav) return;
    const draw = () => {
      const focused = nav.contains(document.activeElement) ? document.activeElement.dataset.view : null;
      const side = WW.layout('topNav') === 'side';
      const parts = [...PAGES().map(([view, icon, label, open]) => h('button', {
        class: `top-nav-item ${WW.state.view === view ? 'on' : ''}`, type: 'button', 'data-view': view, 'aria-current': WW.state.view === view ? 'page' : null, onclick: () => open(),
      }, side ? WW.icon(icon, WW.layout('navIcon') || 20, 1.8) : null, h('span', { text: label }))), ...(WW.layout('navFoot') ? [WW.layout('navFoot')()] : [])];
      // Only what changed is replaced: a button that is being pressed must still be there when it is released.
      if (nav.children.length !== parts.length) clear(nav).append(...parts);
      else parts.forEach((part, i) => { if (!nav.children[i].isEqualNode(part)) nav.children[i].replaceWith(part); });
      const again = focused && nav.querySelector(`[data-view="${focused}"]`);
      if (again) again.focus({ preventScroll: true });
    };
    nav.hidden = !WW.layout('topNav');
    if (nav.hidden) { clear(nav); fitTopbar(); return; }
    draw();
    fitTopbar();
  };

  async function openDrawer() {
    closePopovers();
    const drawer = document.getElementById('drawer');
    const items = PAGES().map(([view, icon, label, open]) => h('button', {
      class: `drawer-item ${WW.state.view === view ? 'active' : ''}`, type: 'button',
      onclick: () => { closeDrawer(); open(); },
    }, WW.icon(icon, 20, 1.9), label));
    clear(drawer).append(
      h('div', { class: 'drawer-head' },
        h('img', { class: 'app-logo', src: 'logo.png', alt: '' }),
        h('div', { class: 'drawer-title', text: 'WaqtWise' }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': T('Close Menu'), onclick: closeDrawer }, WW.icon('close', 18, 2))),
      ...items);
    drawer.hidden = false;
    document.getElementById('scrim').hidden = false;
    document.getElementById('menu-btn').setAttribute('aria-expanded', 'true');
    const first = drawer.querySelector('.drawer-item');
    if (first) first.focus();
  }

  // ---- Backup and restore (Settings -> Backup) ------------------------------------------------------------------------------

  WW.exportData = WW.oneAtATime(async () => {
    try {
      const result = await window.api.exportData();
      if (!result || !result.ok) return;
      if (result.missing) WW.toast(T('Backup saved, but the files of {n} of your sounds or pictures are no longer on this computer.', { n: result.missing }), 'error');
      else WW.toast(T('Backup Saved'));
    } catch (error) {
      WW.toast(error.message, 'error');
    }
  });

  // Asks before everything is replaced. `lines` say what is in the copy.
  function askRestore(lines) {
    return WW.ask({
      title: T('Restore this backup?'),
      message: [...lines, T('Everything in WaqtWise now is replaced with it. A copy of your current data is saved first, under Automatic Copies.')].join('\n\n'),
      choices: [{ label: T('Cancel'), value: false }, { label: T('Restore'), value: true, kind: 'primary' }],
    });
  }

  async function afterRestore(result) {
    await reloadEverything();
    const skipped = result.warnings || [];
    WW.toast(T('Backup Restored') + (skipped.length ? T(' ({n} item(s) skipped)', { n: skipped.length }) : ''));
    if (skipped.length) {
      const dlg = WW.openDialog({ title: T('Some items were skipped') });
      skipped.forEach((w) => dlg.body.appendChild(h('p', { text: w })));
      dlg.footer.appendChild(h('button', { class: 'btn primary', text: T('OK'), onclick: () => dlg.close() }));
    }
  }

  WW.importData = WW.oneAtATime(async () => {
    try {
      const file = await window.api.importData();
      if (!file || file.canceled) return;
      const go = await askRestore([
        file.when ? T('{file}, saved on {when}.', { file: file.name, when: file.when }) : file.name,
        T('In it: {list}.', { list: [
          TP(file.tasks, '{n} task', '{n} tasks'),
          file.freeTasks ? TP(file.freeTasks, '{n} free task', '{n} free tasks') : '',
          file.routines ? TP(file.routines, '{n} routine', '{n} routines') : '',
          file.sounds ? TP(file.sounds, '{n} sound', '{n} sounds') : '',
          file.pictures ? TP(file.pictures, '{n} picture', '{n} pictures') : '',
          T('the settings'),
        ].filter(Boolean).join(T(', ')) }),
        ...(file.full ? [] : [T('This backup is from an older version, so your own sounds and pictures are not in it.')]),
      ]);
      if (go) await afterRestore(await window.api.applyImport());
    } catch (error) {
      WW.toast(error.message, 'error');
    }
  });

  const COPY_KINDS = () => ({ daily: T('Daily Copy'), 'before-reset': T('Before the History Was Erased'), 'before-damage': T('Before the Data Was Lost') });

  // The copies WaqtWise makes by itself, as rows for Settings. `redraw` runs after one was deleted.
  WW.backupRows = async function backupRows(redraw) {
    const list = await WW.call('listBackups');
    if (!list.length) return [h('p', { class: 'hint', text: T('No copies now. WaqtWise makes one every day.') })];
    return list.map((b) => {
      const { when } = b;
      const tasks = TP(b.tasks, '{n} task', '{n} tasks');
      return h('div', { class: 'backup-row' },
        h('div', { class: 'backup-info' },
          h('strong', { text: when }),
          h('span', { class: 'hint', text: `${COPY_KINDS()[b.kind] || T('Before a Restore')} · ${tasks}` })),
        h('button', { class: 'btn', type: 'button', text: T('Restore'), 'aria-label': T('Restore the copy from {when}', { when }), onclick: async () => {
          if (!await askRestore([T('The copy from {when}, with {tasks}.', { when, tasks })])) return;
          try {
            await afterRestore(await WW.call('restoreBackup', { id: b.id }));
          } catch (error) {
            WW.toast(error.message, 'error');
          }
        } }),
        h('button', { class: 'btn danger', type: 'button', text: T('Delete'), 'aria-label': T('Delete the copy from {when}', { when }), onclick: async () => {
          const go = await WW.ask({
            title: T('Delete this copy?'),
            message: [T('The copy from {when}, with {tasks}.', { when, tasks }), T('It cannot be brought back. Your tasks in WaqtWise stay as they are.')].join('\n\n'),
            choices: [{ label: T('Cancel'), value: false }, { label: T('Delete'), value: true, kind: 'danger' }],
          });
          if (!go) return;
          try {
            await WW.call('deleteBackup', { id: b.id });
            WW.toast(T('Copy Deleted'));
          } catch (error) {
            WW.toast(error.message, 'error');
          }
          redraw();
        } }));
    });
  };

  // Erasing the history of done and not done, after a window that says what goes and what stays.
  WW.askResetHistory = WW.oneAtATime(async () => {
    const info = await WW.call('getResetInfo');
    const dlg = WW.openDialog({ title: T('Erase the Completion History') });
    const list = (title, items) => [h('p', { class: 'reset-title' }, h('strong', { text: title })), h('ul', { class: 'reset-list' }, items.map((text) => h('li', { text })))];
    const old = info.oldTasks ? h('input', { type: 'checkbox', id: 'reset-old' }) : null;
    dlg.body.append(
      h('p', { class: 'dialog-message', text: T('Statistics start again from today, {date}.', { date: info.today }) }),
      ...list(T('This is erased:'), [T('What was done and not done on every day before today'), T('Statistics, streaks and lateness, of tasks and routines'), T('The list of missed reminders')]),
      ...list(T('This stays as it is:'), [T('Repeating tasks, coming tasks, routines and free tasks'), T('What you ticked today'), T('Settings, sounds and pictures')]));
    if (old) dlg.body.append(h('label', { class: 'check-line' }, old, ' ', TP(info.oldTasks, 'Also delete the old task that does not repeat and whose day is over ({n})', 'Also delete the old tasks that do not repeat and whose day is over ({n})')));
    dlg.body.append(h('p', { class: 'hint', text: T('A copy is saved first, under Automatic Copies. Restore it if you change your mind.') }));
    const go = h('button', { class: 'btn danger', type: 'button', id: 'reset-go', text: T('Erase History') });
    dlg.footer.append(h('button', { class: 'btn', type: 'button', text: T('Cancel'), onclick: () => dlg.close() }), go);
    go.addEventListener('click', async () => {
      go.disabled = true;
      try {
        await WW.call('resetHistory', { oldTasks: Boolean(old && old.checked) });
        dlg.close();
        await reloadEverything();
        WW.toast(T('History Erased. Statistics start from today.'));
      } catch (error) {
        go.disabled = false;
        WW.toast(error.message, 'error');
      }
    });
  });

  WW.refreshCity = async function refreshCity() {
    WW.state.city = await WW.call('getCityInfo');
  };

  WW.reloadEverything = reloadEverything;
  async function reloadEverything() {
    const boot = await WW.call('bootstrap');
    Object.assign(WW.state, { settings: boot.settings, categories: boot.categories, cities: boot.cities, countries: boot.countries, methods: boot.methods, city: boot.city, daylight: boot.daylight, version: boot.version, todayKey: boot.currentPlanningDayKey });
    WW.applyLanguage(boot.settings.language);
    const add = document.getElementById('add-btn');
    if (add) clear(add).append(WW.icon('plus', 16, 2.6), T('New Task'));
    WW.applyTheme(boot.settings.theme);
    WW.applyLook(boot.settings.look);
    WW.applyScrollbars(boot.settings);
    if (WW.refreshBell) WW.refreshBell();
    if (WW.state.view === 'settings') WW.renderSettings();
    else if (WW.state.view === 'stats') await WW.showStats();
    else if (WW.state.view === 'prayers') await WW.showPrayers();
    else if (WW.state.view === 'free') await WW.showFree();
    else if (WW.state.view === 'routines') await WW.showRoutines();
    else await WW.showDay(WW.state.todayKey);
    return boot;
  }

  // ---- Missed reminders --------------------------------------------------------------------------------------------------

  // One window for the whole missed list: when more arrive while it is open (or after a restart) it is redrawn with
  // everything that is waiting, not opened again on top of itself (1.7.1).
  let missedDialog = null;
  WW.showMissed = function showMissed(items) {
    if (!items || items.length === 0) return;
    if (missedDialog) missedDialog.close();
    const dlg = WW.openDialog({ title: TP(items.length, 'You missed 1 reminder', 'You missed {n} reminders'), onClose: () => { if (missedDialog === dlg) missedDialog = null; } });
    missedDialog = dlg;
    dlg.body.appendChild(h('p', { class: 'hint', text: T('These reminders came due while the computer was off or asleep:') }));
    items.forEach((i) =>
      dlg.body.appendChild(h('div', {
        class: 'upcoming-item', role: 'button', tabindex: '0',
        onclick: async () => {
          dlg.close();
          try { await WW.call('dismissMissed', { taskId: i.taskId, dateKey: i.dateKey }); } catch (error) { /* ignore */ }
          refreshBell();
          WW.openTaskDetails({ taskId: i.taskId, dateKey: i.dateKey });
        },
      },
        h('div', { class: 'when', text: i.title }),
        h('div', { class: 'what', text: `${i.alreadyStarted ? T('Started at {at}', { at: i.whenLabel || i.startLabel }) : T('Starts at {at}', { at: i.whenLabel || i.startLabel })} · ${i.zoneName}` }))));
    dlg.footer.appendChild(h('button', { class: 'btn primary', text: T('OK'), onclick: () => dlg.close() }));
  };

  // ---- First run ---------------------------------------------------------------------------------------------------------

  // First run: the welcome screen asks for the city (prayer times depend on it), then the app starts.
  WW.showWelcome = function showWelcome() {
    let city = WW.state.settings.cityName;
    let country = 'EG';
    let worldChosen = null; // { name, timeZone } once a city of another country has been picked (it is saved at once)
    const select = h('select', { id: 'welcome-city', 'aria-label': T('Your City'), onchange: (e) => { city = e.target.value; } },
      WW.state.cities.map((name) => h('option', { value: name, text: T(name), selected: name === city })));
    const cityBox = h('div', { class: 'welcome-city-box' });
    const drawCity = () => {
      cityBox.replaceChildren();
      if (country === 'EG') { cityBox.append(select); return; }
      if (worldChosen) cityBox.append(h('p', { class: 'current-city', role: 'status' }, `✓ ${worldChosen.name}`, h('small', { text: ` · ${T('Time Zone')}: ${worldChosen.timeZone}` })));
      cityBox.append(
        WW.worldCitySearch({
          country,
          onChosen: async () => {
            const saved = await WW.call('getSettings');
            WW.state.settings = saved;
            worldChosen = { name: saved.customCity.name, timeZone: saved.customCity.timeZone };
            drawCity();
          },
        }));
    };
    const countrySel = WW.countrySelect({ id: 'welcome-country', value: country, onChange: (code) => { country = code; worldChosen = null; drawCity(); } });
    drawCity();
    const strip = h('div', { class: 'splash-strip', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((n) => h('div', { class: `z${n}` })));
    const start = h('button', {
      class: 'btn primary', type: 'button',
      onclick: async () => {
        try {
          if (country !== 'EG' && !worldChosen) { WW.toast(T('Choose your city first.'), 'error'); return; }
          WW.state.settings = await WW.call('saveSettings', country === 'EG'
            ? { cityName: city, useCustomCity: false, countryCode: 'EG', welcomeShown: true }
            : { welcomeShown: true });
          const boot = await WW.call('bootstrap'); // the chosen city decides which Planning Day it is
          Object.assign(WW.state, { city: boot.city, daylight: boot.daylight, todayKey: boot.currentPlanningDayKey });
          screen.releaseBehind();
          screen.remove();
          await WW.showDay(WW.state.todayKey);
        } catch (error) {
          WW.toast(error.message, 'error');
        }
      },
    }, T('Start Planning'), WW.icon(WW.arrowIcon('next'), 20, 2.4));
    const screen = h('div', { class: 'welcome', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Welcome to WaqtWise') },
      h('div', { class: 'welcome-brand' },
        h('img', { src: 'logo-large.png', alt: '' }),
        h('div', { class: 'welcome-name', text: 'WaqtWise' }),
        h('p', { text: T('Make every waqt count, wisely.') }),
        strip),
      h('div', { class: 'welcome-form' },
        h('div', { class: 'welcome-eyebrow', text: T('WELCOME') }),
        h('h2', { text: T('Let\u2019s Set Up Your Day') }),
        h('p', { class: 'lead', text: T('WaqtWise divides your day into 5 zones using the prayer times, so it needs to know your city.') }),
        h('label', { for: 'welcome-country', text: T('Your Country') }),
        countrySel,
        h('label', { for: 'welcome-city', text: T('Your City') }),
        cityBox,
        h('p', { class: 'hint', text: T('You can change this later in Settings. Everything stays on this computer.') }),
        start));
    // A real dialog: nothing behind it can be reached with Tab or the mouse until the city is chosen.
    const behind = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT' && el.id !== 'splash');
    behind.forEach((el) => { el.inert = true; });
    document.body.appendChild(screen);
    start.focus();
    screen.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const items = [...screen.querySelectorAll('select, button:not(:disabled), input')];
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    screen.releaseBehind = () => behind.forEach((el) => { el.inert = false; });
  };

  // The splash covers the window for 3 seconds at every start. Nothing skips it: a click or a key press does nothing.
  const SPLASH_MS = Number.isFinite(window.WW_SPLASH_MS) ? window.WW_SPLASH_MS : 3000; // the checks in tools/ui-check.js shorten it
  function ignoreWhileSplash(event) { event.preventDefault(); event.stopPropagation(); }
  // The 3 seconds count from the moment the window is visible (not from the start of the page, which is drawn before the window
  // is shown), so the splash is on screen for 3 seconds. A window that is hidden has a hidden page: the clock starts when it is
  // shown, and also after a while in any case, so the splash can never wait for ever.
  let splashClock = null;
  let splashWaiting = null; // set by hideSplash while the clock has not started
  const SPLASH_FALLBACK_MS = Number.isFinite(window.WW_SPLASH_FALLBACK_MS) ? window.WW_SPLASH_FALLBACK_MS : 5000;
  function startSplashClock() {
    if (splashClock !== null) return;
    splashClock = Date.now();
    document.removeEventListener('visibilitychange', onSplashVisible);
    if (splashWaiting) splashWaiting();
  }
  function onSplashVisible() { if (document.visibilityState === 'visible') startSplashClock(); }
  if (document.visibilityState === 'visible') startSplashClock();
  else {
    document.addEventListener('visibilitychange', onSplashVisible);
    setTimeout(startSplashClock, SPLASH_FALLBACK_MS);
  }
  // From the very first moment (also while the data is still loading) key presses are swallowed and the page behind
  // the splash cannot be reached with Tab, so nothing behind it can be triggered by accident.
  const splashBehind = document.getElementById('splash')
    ? [...document.body.children].filter((el) => el.tagName !== 'SCRIPT' && el.id !== 'splash' && !el.inert)
    : [];
  if (splashBehind.length) {
    splashBehind.forEach((el) => { el.inert = true; });
    document.addEventListener('keydown', ignoreWhileSplash, true);
    document.addEventListener('keyup', ignoreWhileSplash, true);
  }
  function hideSplash() {
    const splash = document.getElementById('splash');
    if (!splash || splash.dataset.leaving) return;
    splash.dataset.leaving = '1';
    const leave = () => {
      document.removeEventListener('keydown', ignoreWhileSplash, true);
      document.removeEventListener('keyup', ignoreWhileSplash, true);
      // The welcome screen (first start) keeps its own parts of the page inert until a city is chosen.
      if (!document.querySelector('.welcome')) splashBehind.forEach((el) => { el.inert = false; });
      splash.classList.add('hide');
      WW.tellDimmed();
      setTimeout(() => splash.remove(), 500);
    };
    const schedule = () => setTimeout(leave, Math.max(0, SPLASH_MS - (Date.now() - splashClock)));
    if (splashClock !== null) schedule();
    else splashWaiting = schedule;
  }

  // ---- Start-up -------------------------------------------------------------------------------------------------------------

  async function init() {
    const put = (id, node) => clear(document.getElementById(id)).appendChild(node);
    put('menu-btn', WW.icon('menu', 22, 1.9));
    put('bell-btn', WW.icon('bell'));
    clear(document.getElementById('add-btn')).append(WW.icon('plus', 16, 2.6), T('New Task'));
    // Every page draws itself into #view: that is the moment to mark it in the row of pages (themes that have one).
    new MutationObserver(() => { if (document.getElementById('top-nav').children.length || WW.layout('topNav')) WW.refreshNav(); }).observe(view(), { childList: true });
    fitTopbar();
    window.addEventListener('resize', fitTopbar);
    updateThemeButton();
    if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', updateThemeButton);

    document.getElementById('menu-btn').addEventListener('click', (e) => { e.stopPropagation(); openDrawer(); });
    document.getElementById('scrim').addEventListener('click', closeDrawer);
    // Tab stays inside the side menu while it is open (it covers the page like a dialog).
    document.getElementById('drawer').addEventListener('keydown', (e) => WW.keepTabInside(e.currentTarget, e));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawer(); closePopovers(true); } });
    document.getElementById('theme-btn').addEventListener('click', toggleTheme);
    document.getElementById('bell-btn').addEventListener('click', (e) => { e.stopPropagation(); toggleBell(); });
    document.getElementById('add-btn').addEventListener('click', () => {
      closePopovers();
      WW.openTaskForm({ mode: 'create', defaultKey: WW.state.dayKey || WW.state.todayKey });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.popover') && !e.target.closest('.icon-btn')) closePopovers();
    });

    await attemptStart();
  }

  // The first load of the data must not wait for ever: if the main process does not answer, the person sees an error
  // with a Try Again button instead of a splash or an empty window that never ends.
  const START_TIMEOUT_MS = window.WW_START_TIMEOUT_MS || 15000; // the checks shorten it
  let started = false; // the listeners and timers below are set up once, however many times the start is tried
  let trying = false;

  function loadWithTimeout() {
    let timer;
    const limit = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(T('The app did not answer in time.'))), START_TIMEOUT_MS);
    });
    return Promise.race([reloadEverything(), limit]).finally(() => clearTimeout(timer));
  }

  function showStartError(error) {
    clear(view()).appendChild(h('div', { class: 'errors', role: 'alert' },
      h('p', { text: T('Could not start: {error}', { error: error.message }) }),
      h('button', { class: 'btn', type: 'button', id: 'start-retry', text: T('Try Again'), onclick: () => attemptStart() })));
    hideSplash();
  }

  async function attemptStart() {
    if (trying || started) return;
    trying = true;
    let boot;
    try {
      boot = await loadWithTimeout();
    } catch (error) {
      trying = false;
      showStartError(error);
      return;
    }
    trying = false;
    if (boot.loadNotes && boot.loadNotes.length) WW.toast(boot.loadNotes[0], 'error');
    finishStart();
  }

  function finishStart() {
    if (started) return;
    started = true;
    refreshBell();
    WW.refreshSaveBanner();
    WW.refreshPauseBanner();
    // While the window is hidden in the tray nothing is redrawn; when it comes back the page is refreshed at once.
    setInterval(() => { if (!document.hidden) WW.refreshSaveBanner(); }, 15000);
    if (!WW.state.settings.welcomeShown) WW.showWelcome();
    hideSplash();

    // The window keeps itself fresh: current zone, overdue marks, and changes made elsewhere.
    setInterval(() => {
      if (document.hidden) return;
      WW.refreshSky();
      if (anyDialogOpen()) return;
      // The Statistics screen is heavy, so it is recalculated only when asked for (opening it, changing the range, a change of data).
      if (WW.state.view === 'daily') WW.afterChange();
      else refreshBell();
    }, 30000);
    const wake = () => { WW.refreshSky(); if (!anyDialogOpen()) WW.afterChange(); };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

    if (window.api && window.api.on) {
      window.api.on('data-changed', () => { if (document.hidden) return; if (!anyDialogOpen()) WW.afterChange(); else refreshBell(); });
      window.api.on('theme-changed', () => { WW.refreshTheme().catch(() => { /* the next change, or the next start, puts it right */ }); }); // also while hidden
      window.api.on('missed', (items) => { refreshBell(); WW.showMissed(items); });
      window.api.on('show-daily', () => {
        if (!anyDialogOpen() && WW.state.settings && WW.state.settings.welcomeShown) { WW.state.view = 'daily'; WW.state.dayKey = WW.state.todayKey || WW.state.dayKey; WW.refreshDay(); }
      });
      window.api.on('pause-changed', (state) => WW.refreshPauseBanner(state));
      window.api.on('show-routines', () => { if (!anyDialogOpen()) WW.showRoutines(); });
      window.api.on('show-settings', async () => { // the notification about an update: straight to the Updates page
        if (anyDialogOpen()) return;
        WW.showSettings('updates');
      });
      window.api.on('open-task', ({ taskId, dateKey }) => {
        if (taskId && dateKey) WW.openTaskDetails({ taskId, dateKey });
        else WW.showDay(WW.state.todayKey);
      });
    }
    // Tell the main process the window is ready to receive events (missed reminders, links from notifications).
    if (window.api && window.api.ready) window.api.ready();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
