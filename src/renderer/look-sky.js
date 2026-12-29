'use strict';

// The Sky theme: the parts of the pages that it arranges in its own way (its colors and shapes are in look-sky.css).
// The day is a line from Fajr to the next Fajr: above the horizon until Maghrib, below it at night, with the sun or the moon at now.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, T, TP, arrowHead } = WW;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svg(attrs, ...paths) {
    const el = document.createElementNS(SVG_NS, 'svg');
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    for (const p of paths) {
      const path = document.createElementNS(SVG_NS, 'path');
      for (const [k, v] of Object.entries(p)) path.setAttribute(k, String(v));
      el.appendChild(path);
    }
    return el;
  }

  // The zone happening now gives the sky its colors, on every page. It is asked for again as time passes (app.js).
  WW.refreshSky = async function refreshSky() {
    const root = document.documentElement;
    if (WW.look() !== 'sky') { delete root.dataset.sky; return; }
    try {
      const zone = await WW.call('getNowZone');
      if (WW.look() !== 'sky') return;
      root.dataset.sky = String(zone);
      if (window.api && window.api.skyZone) window.api.skyZone(zone);
    } catch (error) { /* the sky keeps the colors it has */ }
  };

  // Two rows of hills, as wide as their box. `horizon` is measured from the top of a picture `height` pixels tall.
  function hills(height, horizon) {
    const z = horizon;
    return svg({ class: 'sky-hills', viewBox: `0 0 1280 ${height}`, preserveAspectRatio: 'none', height },
      { class: 'hill-1', d: `M0 ${z + 8}C179 ${z - 34} 333 ${z - 20} 512 ${z + 2}S870 ${z - 40} 1024 ${z - 12}S1216 ${z - 6} 1280 ${z - 22}V${height}H0Z` },
      { class: 'hill-2', d: `M0 ${z + 44}C256 ${z + 10} 461 ${z + 30} 666 ${z + 34}S1075 ${z + 4} 1280 ${z + 30}V${height}H0Z` });
  }

  // The picture: the sky, the hills, and the line of the day.
  // o: { height, horizon, up, down, minutes: [of the 5 zones], times: [their starts] or null, now: 0 to 1 or null }
  function scene(o) {
    const total = o.minutes.reduce((a, b) => a + b, 0) || 1;
    const start = (i) => o.minutes.slice(0, i).reduce((a, b) => a + b, 0) / total;
    const sunset = start(3);
    const y = (x) => (x <= sunset ? o.horizon - o.up * Math.sin((Math.PI * x) / sunset) : o.horizon + o.down * Math.sin((Math.PI * (x - sunset)) / (1 - sunset)));
    const line = (to) => {
      const n = Math.max(1, Math.round(160 * to));
      return `M${Array.from({ length: n + 1 }, (_, i) => (i / n) * to).map((x) => `${(x * 1000).toFixed(1)} ${y(x).toFixed(1)}`).join('L')}`;
    };
    const place = (x) => ({ insetInlineStart: `${(x * 100).toFixed(2)}%`, top: `${y(x).toFixed(1)}px` });
    const here = o.now === null || o.now === undefined ? null : Math.min(1, Math.max(0, o.now));
    const isDay = here !== null && here <= sunset + 0.004;
    return h('div', { class: 'sky-scene', 'aria-hidden': 'true', style: { height: `${o.height}px` } },
      h('div', { class: 'sky-stars' }),
      isDay ? h('div', { class: 'sky-track' }, h('div', { class: 'sky-glow', style: place(here) })) : null,
      hills(o.height, o.horizon),
      h('div', { class: 'sky-track' },
        svg({ class: 'sky-line', viewBox: `0 0 1000 ${o.height}`, preserveAspectRatio: 'none', height: o.height },
          { class: 'ahead', d: line(1) }, ...(here ? [{ class: 'behind', d: line(here) }] : [])),
        [0, 1, 2, 3, 4].map((i) => h('span', { class: 'sky-dot', style: place(start(i)) })),
        o.times ? o.times.map((z, i) => h('span', { class: `sky-label at-${i + 1}`, style: place(start(i)) }, h('b', { text: z.name }), h('span', { text: z.time }))) : null,
        here === null ? null : h('span', { class: isDay ? 'sky-sun' : 'sky-moon', style: place(here) })));
  }
  const prayerTimes = (day) => day.zones.map((z) => ({ name: arrowHead(z.name), time: z.startLabel }));

  // ---- Daily View -----------------------------------------------------------------------------------------------------

  // A new task for one zone: at the start of the zone, or soon from now when the zone is the one happening now.
  async function addTo(z, day) {
    const form = await WW.call('newTaskDefaults', day.planningDayKey);
    form.start = { mode: 'prayer', prayer: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'][z.index - 1], direction: 'after', minutes: 0 };
    if (z.isCurrent) form.start.minutes = Math.min(z.minutes - 1, Math.ceil((z.minutes * z.nowPct) / 100 / 5) * 5);
    WW.openTaskForm({ mode: 'create', defaultKey: day.planningDayKey, prefill: form });
  }
  const addButton = (z, day) => h('button', { class: 'sky-add', type: 'button', 'aria-label': T('Add a task to {zone}', { zone: z.name }), onclick: () => addTo(z, day) },
    WW.icon('plus', 16, 2.4), T('Add a Task to This Zone'));

  const doneText = (z) => T('{done} of {total} done', { done: z.doneCount, total: z.taskCount });

  function currentZone(z, day, parts) {
    return h('section', { class: `zone z${z.index} current`, 'aria-label': z.name },
      h('div', { class: 'sky-zone-head' },
        h('h2', { class: 'zone-name', text: z.name }), parts.chips(z, day),
        h('span', { class: 'zone-range', text: `${z.startLabel} – ${z.endLabel}` })),
      parts.timeline(z),
      h('div', { class: 'sky-figures' }, parts.figures(z), z.taskCount ? h('span', { class: 'fig' }, doneText(z)) : null),
      parts.tasks(z), addButton(z, day));
  }

  // Any other zone is one line with a small picture of its hour; a click opens its tasks under it.
  function otherZone(z, day, parts) {
    const open = parts.isOpen(day, z, !WW.state.settings.collapseZones || (!day.isCurrentDay && z.taskCount > 0));
    const late = z.isPast ? z.taskCount - z.doneCount : 0;
    const names = [...z.continued.map((c) => `↳ ${c.title}`), ...z.tasks.map((t) => t.title)].join(T(', '));
    const side = z.taskCount ? doneText(z) : T('{free} free', { free: z.freeLabel });
    return h('section', { class: `zone z${z.index} sky-other ${open ? 'open' : 'folded'}`, 'aria-label': z.name },
      h('button', {
        class: 'sky-row', type: 'button', 'data-zone-toggle': String(z.index), 'aria-expanded': String(open),
        'aria-label': `${T(open ? 'Hide {zone} zone' : 'Show {zone} zone', { zone: z.name })}: ${z.startLabel} – ${z.endLabel}. ${side}`, onclick: () => parts.setOpen(day, z, !open),
      },
      h('span', { class: 'sky-orb', 'aria-hidden': 'true' }, svg({ viewBox: '0 0 48 48' }, { d: 'M0 35Q14 27 27 33T48 31V48H0Z' })),
      h('span', { class: 'sky-row-main' },
        h('span', { class: 'zf-name' }, z.name, !open && z.conflictCount ? h('span', { class: 'sky-warn' }, WW.icon('warn', 13, 2.6), TP(z.conflictCount, '1 conflict', '{n} conflicts')) : null),
        h('span', { class: 'sky-row-tasks', text: names || T('No Tasks') })),
      h('span', { class: 'sky-row-side' },
        h('span', { class: 'zf-range', text: `${z.startLabel} – ${z.endLabel}` }),
        h('span', { class: late > 0 ? 'sky-late' : '', text: late > 0 ? TP(late, '{n} not done', '{n} not done') : side })),
      h('span', { class: 'zf-chev', 'aria-hidden': 'true' }, WW.icon(open ? 'chevron-up' : 'chevron-down', 16, 2.4))),
      open ? h('div', { class: 'sky-open' }, parts.timeline(z), h('div', { class: 'sky-figures' }, parts.figures(z), parts.chips(z, day)), parts.tasks(z), addButton(z, day)) : null);
  }

  function day(data, parts) {
    const cur = data.zones.find((z) => z.isCurrent);
    const title = cur ? T('{time} until {prayer}', { time: cur.minutesLeftLabel, prayer: arrowHead((data.zones[cur.index] || data.zones[0]).name) }) : data.dateTitle;
    const facts = [
      h('span', { text: T('{done} of {total} done', { done: data.doneCount, total: data.taskCount }) }),
      cur ? h('span', { text: T('{free} free in this zone', { free: cur.freeLabel }) }) : null,
      data.inProgress.length ? h('span', {}, T('In Progress'), ': ', h('b', { class: 'plain', text: data.inProgress.join(T(', ')) })) : null,
      data.freeHint ? h('span', { class: 'plain', text: data.freeHint }) : null,
    ];
    const hero = h('header', { class: 'sky-hero' },
      scene({ height: 400, horizon: 318, up: 126, down: 46, minutes: data.zones.map((z) => z.minutes), times: prayerTimes(data), now: data.dayNowPct === null ? null : data.dayNowPct / 100 }),
      h('div', { class: 'sky-top' },
        h('div', { class: 'day-info' },
          h('h1', { class: 'day-title', text: title }),
          h('div', { class: 'day-sub' }, cur ? h('span', { class: 'sky-date', text: data.dateTitle }) : null, data.hijri ? h('span', { class: 'hijri', text: data.hijri }) : null, h('span', { text: data.planningLine })),
          h('div', { class: 'sky-facts' }, facts)),
        h('div', { class: 'sky-days' }, parts.weekStrip, parts.actions)));
    const others = data.zones.filter((z) => z !== cur);
    const list = (zones) => h('div', { class: 'sky-list' }, zones.map((z) => otherZone(z, data, parts)));
    const columns = cur
      ? [currentZone(cur, data, parts), h('div', {}, h('h2', { class: 'sky-h2', text: T('The Rest of the Day') }), list(others))]
      : [list(others.slice(0, 3)), list(others.slice(3))];
    return [hero, h('div', { class: 'zones sky-columns' }, columns)];
  }

  // ---- Statistics -------------------------------------------------------------------------------------------------------

  // One sun for each day (or month) of the range: the higher it stands, the more of its tasks were done.
  function statsHead(data, header) {
    const { items } = data.bars;
    const size = items.length <= 8 ? 58 : items.length <= 14 ? 42 : 16;
    const stride = items.length > 14 ? Math.ceil(items.length / 10) : 1;
    const travel = 150;
    return h('header', { class: 'sky-hero stats' }, h('div', { class: 'sky-scene', 'aria-hidden': 'true' }, h('div', { class: 'sky-stars' }), hills(120, 34)), header,
      h('section', { class: 'sky-suns bars-card', 'aria-label': T('Done Versus Planned') },
        h('p', { class: 'sky-suns-about' }, h('b', { id: 'bars-title', text: data.bars.title }), ' ', T('The higher the sun, the more you finished.')),
        h('div', { class: 'sky-suns-row' }, items.map((it, i) => {
          const known = it.total > 0 && !it.future;
          return h('div', { class: 'sky-sun-col', title: T('{title}: {done} of {total} done', { title: it.title, done: it.done, total: it.total }) },
            h('div', { class: 'sky-sun-air', style: { height: `${travel + size}px` } },
              known ? h('span', { class: 'sky-sun-path', style: { height: `${Math.round((it.pct / 100) * travel)}px` } }) : null,
              known ? h('span', { class: 'sky-sun-ball', style: { width: `${size}px`, height: `${size}px`, bottom: `${Math.round((it.pct / 100) * travel)}px` }, text: size >= 42 ? `${it.pct}%` : '' }) : null),
            h('b', { text: i % stride === 0 ? it.label : '' }),
            h('span', { text: size >= 42 && !it.future ? T('{done} of {total}', { done: it.done, total: it.total }) : '' }));
        }))));
  }

  // ---- The task form: a strip of sky with the sun where the task starts ---------------------------------------------------

  function formHead(dialog) {
    const header = dialog.box.querySelector('.dialog-header');
    const picture = h('div', { class: 'sky-form' });
    const note = h('p', { class: 'sky-form-note', 'aria-live': 'polite' });
    dialog.box.classList.add('sky-dialog');
    header.prepend(picture);
    header.querySelector('h2').after(note);
    const draw = (placement) => {
      const zones = WW.state.day ? WW.state.day.zones : [];
      if (zones.length !== 5) return;
      const minutes = zones.map((z) => z.minutes);
      const total = minutes.reduce((a, b) => a + b, 0);
      const now = placement ? (minutes.slice(0, placement.zoneIndex - 1).reduce((a, b) => a + b, 0) + (minutes[placement.zoneIndex - 1] * placement.zonePct) / 100) / total : null;
      header.dataset.sky = String(placement ? placement.zoneIndex : document.documentElement.dataset.sky || 2);
      WW.clear(picture).appendChild(scene({ height: 196, horizon: 160, up: 58, down: 20, minutes, times: null, now }));
      note.textContent = placement ? T('Falls in {zone}, {range}', { zone: placement.zoneName, range: placement.rangeLabel }) : '';
    };
    draw(null);
    return draw;
  }

  WW.layouts.sky = { topNav: true, day, statsHead, formHead };
})();
