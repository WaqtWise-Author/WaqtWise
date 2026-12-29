'use strict';

// The Dial theme: the parts of the pages that it arranges in its own way (its colors and shapes are in look-dial.css).
// The day goes around a 24-hour clock (noon at the top, midnight at the bottom): the zones are the outer ring, the tasks an inner one.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, clear, T, arrowHead } = WW;
  const { svg, arc, spoke, point } = WW.art;

  const SIZE = 660; // the drawing is this big; the page shows it as wide as it has room for
  const C = [SIZE / 2, SIZE / 2];
  const degrees = (minute) => ((minute - 720) / 1440) * 360;

  // zones: the five zones of a day (getDay). o: { on: the thick one, hand: degrees or null, tasks: [{ from, to, state }], conflicts, center, pick }
  function dial(zones, o) {
    const R = 218;
    const inner = 172;
    let turn = degrees(zones[0].startMinute);
    const spans = zones.map((z) => { const from = turn; turn += (z.minutes / 1440) * 360; return { z, from, to: turn }; });
    const drawing = svg({ viewBox: `0 0 ${SIZE} ${SIZE}` },
      ...spans.map(({ z, from, to }) => ({ class: `dial-zone z${z.index}${z.index === o.on ? ' on' : ''}`, 'data-zone': z.index, d: arc(C, R, from + 1, to - 1), 'stroke-width': z.index === o.on ? 54 : 42 })),
      { class: 'dial-track', d: `M${C[0]} ${C[1] - inner}a${inner} ${inner} 0 1 1 -0.1 0` },
      ...o.tasks.map((t) => ({ class: `dial-task ${t.state}`, d: arc(C, inner, t.from + 0.5, Math.max(t.to - 0.5, t.from + 2.5)), 'stroke-width': t.state === 'live' ? 24 : 15 })),
      ...(o.conflicts || []).map((c) => ({ class: 'dial-conflict', d: arc(C, inner, c.from, Math.max(c.to, c.from + 2.5)) })),
      ...Array.from({ length: 24 }, (_, i) => ({ class: i % 6 ? 'dial-tick' : 'dial-tick big', d: spoke(C, inner - 18, inner - (i % 6 ? 23 : 29), i * 15) })),
      ...(o.hand === null || o.hand === undefined ? [] : [{ class: 'dial-hand-edge', d: spoke(C, R - 74, R + 34, o.hand) }, { class: 'dial-hand', d: spoke(C, R - 74, R + 34, o.hand) }]));
    if (o.pick) drawing.addEventListener('click', (e) => { const zone = e.target.getAttribute && e.target.getAttribute('data-zone'); if (zone) o.pick(Number(zone)); });
    const labels = spans.map(({ z, from }) => {
      const [x, y] = point(C, R + 40, from);
      const side = x > C[0] + 40 ? 'after' : x < C[0] - 40 ? 'before' : 'middle';
      return h('span', { class: `dial-label ${side}`, style: { left: `${((x / SIZE) * 100).toFixed(2)}%`, top: `${((y / SIZE) * 100).toFixed(2)}%` } }, h('b', { text: arrowHead(z.name) }), h('span', { text: z.startLabel }));
    });
    return h('div', { class: 'dial', 'aria-hidden': 'true' }, drawing, labels, h('div', { class: 'dial-center' }, o.center));
  }

  // The pieces of the inner ring: each task inside its zone, as the time lines of the zones have them.
  function piecesOf(zones) {
    const tasks = [];
    const conflicts = [];
    let turn = degrees(zones[0].startMinute);
    for (const z of zones) {
      const wide = (z.minutes / 1440) * 360;
      const place = (s) => ({ from: turn + (s.leftPct / 100) * wide, to: turn + (Math.min(100, s.leftPct + s.widthPct) / 100) * wide });
      z.segments.forEach((s, i) => tasks.push({ ...place(s), state: s.done ? 'done' : z.tasks[i] && z.tasks[i].inProgress ? 'live' : '' }));
      z.confSegs.forEach((c) => conflicts.push(place(c)));
      turn += wide;
    }
    return { tasks, conflicts };
  }

  // ---- Daily View ---------------------------------------------------------------------------------------------------------

  const picked = { day: null, zone: 0 }; // the zone the person chose to see; another day starts again by itself

  function day(data, parts) {
    const cur = data.zones.find((z) => z.isCurrent);
    if (picked.day !== data.planningDayKey) Object.assign(picked, { day: data.planningDayKey, zone: 0 });
    const shown = data.zones[(picked.zone || (cur ? cur.index : 0) || (data.zones.find((z) => z.taskCount) || data.zones[0]).index) - 1];
    const pick = (index, byTab) => {
      picked.zone = cur && index === cur.index ? 0 : index; // the zone of now goes on following the time
      parts.redraw();
      const tab = document.querySelector(`.dial-tab.z${index}`);
      if (tab && byTab) tab.focus({ preventScroll: true });
    };
    const hand = data.dayNowPct === null ? null : degrees(data.zones[0].startMinute) + (data.dayNowPct / 100) * (data.zones.reduce((n, z) => n + z.minutes, 0) / 1440) * 360;
    const done = T('{done} of {total} done', { done: data.doneCount, total: data.taskCount });
    const center = cur
      ? [h('span', { text: T('Until {prayer}', { prayer: arrowHead((data.zones[cur.index] || data.zones[0]).name) }) }), h('b', { text: cur.minutesLeftLabel }), h('span', { text: done })]
      : [h('span', { text: T('Done') }), h('b', { text: `${data.doneCount}/${data.taskCount}` })];

    const tabs = h('div', { class: 'dial-tabs', role: 'group', 'aria-label': T('Zone') }, data.zones.map((z) => h('button', {
      class: `dial-tab z${z.index}${z === shown ? ' on' : ''}`, type: 'button', 'aria-pressed': String(z === shown),
      'aria-label': `${z.name}. ${z.startLabel} – ${z.endLabel}. ${T('{done} of {total} done', { done: z.doneCount, total: z.taskCount })}`, onclick: () => pick(z.index, true),
    }, h('span', { class: 'dial-tab-name' }, h('i'), arrowHead(z.name)), h('span', { class: 'dial-tab-count', text: `${z.doneCount}/${z.taskCount}` }))));

    const others = data.zones.filter((z) => z !== shown).flatMap((z) => z.tasks);
    const missed = data.isCurrentDay ? others.filter((t) => t.overdue) : [];
    const next = data.isCurrentDay ? data.zones.filter((z) => z !== shown && !z.isPast).flatMap((z) => z.tasks).find((t) => !t.done && !t.overdue) : null;
    const more = (title, tasks) => (tasks.length ? h('section', { class: 'dial-more', 'aria-label': title }, h('h3', { text: title }), h('div', { class: 'zone-body' }, tasks.map((t) => parts.row(t)))) : null);

    return [
      h('div', { class: 'day-head' },
        h('div', { class: 'day-info' },
          h('h1', { class: 'day-title', text: data.dateTitle }),
          h('div', { class: 'day-sub' }, data.hijri ? h('span', { class: 'hijri', text: data.hijri }) : null, h('span', { text: data.planningLine }), data.freeHint ? h('span', { class: 'dial-hint', text: data.freeHint }) : null)),
        parts.actions),
      h('div', { class: 'dial-body' },
        h('div', { class: 'dial-place' }, dial(data.zones, { on: shown.index, hand, ...piecesOf(data.zones), center, pick })),
        h('div', { class: 'dial-list' }, parts.weekStrip, tabs,
          h('section', { class: `zone z${shown.index} ${shown.isCurrent ? 'current' : ''}`, 'aria-label': shown.name },
            h('div', { class: 'dial-zone-head' }, h('h2', { class: 'zone-name', text: shown.name }), parts.chips(shown, data), h('span', { class: 'zone-range', text: `${shown.startLabel} – ${shown.endLabel}` })),
            h('div', { class: 'dial-figures' }, parts.figures(shown)),
            parts.tasks(shown),
            h('button', { class: 'dial-add', type: 'button', 'aria-label': T('Add a task to {zone}', { zone: shown.name }), onclick: () => WW.addToZone(shown, data) }, WW.icon('plus', 17, 2.4), T('Add a Task to This Zone'))),
          more(T('Coming Next'), next ? [next] : []),
          more(T('Missed Earlier'), missed)))];
  }

  // ---- Statistics ---------------------------------------------------------------------------------------------------------

  const ringShare = (c, r, share) => (share >= 0.9995 ? `M${c} ${c - r}a${r} ${r} 0 1 1 -0.1 0` : arc([c, c], r, 0, Math.max(0.5, share * 360)));

  // "By Zone": five rings, one inside the other.
  function zoneRings(data) {
    const done = data.zones.reduce((n, z) => n + z.done, 0);
    const total = data.zones.reduce((n, z) => n + z.total, 0);
    const c = 220;
    const rings = data.zones.flatMap((z, i) => {
      const r = 206 - i * 25;
      return [{ class: 'dial-track', d: ringShare(c, r, 1) }, ...(z.done ? [{ class: `dial-ring z${z.index}`, d: ringShare(c, r, z.done / z.total) }] : [])];
    });
    return h('section', { class: 'stats-card zones-card dial-rings', 'aria-label': T('By Zone') },
      h('div', { class: 'dial-rings-pic', 'aria-hidden': 'true' }, svg({ viewBox: `0 0 ${2 * c} ${2 * c}` }, ...rings),
        h('div', { class: 'dial-center' }, h('b', { text: `${total ? Math.round((done / total) * 100) : 0}%` }), h('span', { text: T('{done} of {total}', { done, total }) }))),
      h('div', { class: 'dial-legend' }, h('h2', { text: T('By Zone') }), h('div', { class: 'sub', text: T('How much of each zone’s tasks you finished') }),
        data.zones.map((z) => h('div', { class: `dial-legend-row z${z.index}` }, h('i'), h('span', { class: 'dial-legend-name', text: z.name }), h('span', { class: 'dial-legend-of', text: T('{done} of {total}', { done: z.done, total: z.total }) }), h('b', { text: `${z.pct}%` })))));
  }

  // "Done vs Planned": a small ring for each day (or month) with a piece for each zone; what is left of the ring was not done.
  function dayRings(data) {
    const { items, unit, title } = data.bars;
    if (unit === 'zone' || items.length > 14) return null;
    return h('section', { class: 'stats-card bars-card dial-days', 'aria-label': T('Done Versus Planned') },
      h('h2', { id: 'bars-title', text: title }), h('div', { class: 'sub', id: 'bars-sub', text: unit === 'day' ? T('Each ring is one day. A color for each zone.') : data.bars.sub }),
      h('div', { class: 'dial-days-row' }, items.map((it) => {
        let turn = 0;
        const pieces = [];
        it.zones.forEach((z, i) => {
          if (!z.done) return;
          const wide = (z.done / it.total) * 360;
          pieces.push({ class: `dial-ring z${i + 1}`, d: arc([60, 60], 48, turn + 2, Math.max(turn + wide - 2, turn + 2.5)) });
          turn += wide;
        });
        return h('div', { class: 'dial-day', title: T('{title}: {done} of {total} done', { title: it.title, done: it.done, total: it.total }) },
          h('div', { class: 'dial-day-pic' }, svg({ viewBox: '0 0 120 120', 'aria-hidden': 'true' }, { class: 'dial-track', d: ringShare(60, 48, 1) }, ...pieces), h('b', { text: it.total && !it.future ? `${it.pct}%` : '–' })),
          h('b', { text: it.label }), h('span', { text: it.future ? '' : T('{done} of {total}', { done: it.done, total: it.total }) }));
      })));
  }

  // ---- The task form: the clock beside it, with the new task on it ------------------------------------------------------------

  function formHead(dialog) {
    const note = h('p', { class: 'dial-form-note', 'aria-live': 'polite' });
    const picture = h('div', {});
    dialog.box.classList.add('dial-dialog');
    dialog.box.prepend(h('div', { class: 'dial-side' }, h('div', { class: 'dial-side-in' }, picture, note)));
    return (placement, times) => {
      const { day: data } = WW.state;
      if (!data || data.zones.length !== 5) return;
      let hand = null;
      let tasks = [];
      if (placement) {
        const before = data.zones.slice(0, placement.zoneIndex - 1).reduce((n, z) => n + z.minutes, 0);
        hand = degrees(data.zones[0].startMinute + before + (data.zones[placement.zoneIndex - 1].minutes * placement.zonePct) / 100);
        tasks = [{ from: hand, to: hand + (Math.min(1430, times.minutes || 0) / 1440) * 360, state: 'live' }];
      }
      const minutes = times ? times.minutes || 0 : 0;
      const length = minutes % 60 === 0 && minutes ? T('{h}h {m}m', { h: minutes / 60, m: 0 }) : minutes > 60 ? T('{h}h {m}m', { h: Math.floor(minutes / 60), m: minutes % 60 }) : T('{m}m', { m: minutes });
      clear(picture).appendChild(dial(data.zones, { on: placement ? placement.zoneIndex : 0, hand, tasks, center: placement ? [h('span', { text: T('Starts') }), h('b', { text: times.startLabel }), h('span', { text: T('for {time}', { time: length }) })] : [] }));
      note.textContent = placement ? T('Falls in {zone}, {range}', { zone: placement.zoneName, range: placement.rangeLabel }) : '';
    };
  }

  WW.layouts.dial = { topNav: 'side', navIcon: 24, leftInRow: true, day, statsCards: { zones: zoneRings, bars: dayRings }, formHead };
})();
