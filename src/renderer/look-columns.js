'use strict';

// The Columns theme: the parts of the pages that it arranges in its own way (its colors and shapes are in look-columns.css).

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, T, arrowHead } = WW;

  // ---- Daily View ---------------------------------------------------------------------------------------------------------

  // What stands in a column, in the order of the day: the tasks, what comes in from the zone before, and the free time (10 minutes or more).
  // A shorter gap is left out, unless now is in it: the line of now needs a place.
  function piecesOf(z, now) {
    const busy = z.segments.map((s, i) => ({ from: s.from, to: s.from + s.minutes, task: z.tasks[i], cont: z.continued[i - z.tasks.length] })).sort((a, b) => a.from - b.from || a.to - b.to);
    const pieces = [];
    let at = 0;
    for (const b of [...busy, { from: z.minutes, to: z.minutes }]) {
      if (b.from - at >= 10) pieces.push({ from: at, to: b.from, free: true });
      else if (now !== null && now >= at && now < b.from) pieces.push({ from: at, to: b.from, gap: true });
      if (b.task || b.cont) pieces.push(b);
      at = Math.max(at, b.to);
    }
    return pieces;
  }

  function column(z, data, parts) {
    const now = z.isCurrent ? (z.minutes * z.nowPct) / 100 : null;
    const scale = Math.min(2.1, 560 / z.minutes); // the zone of now is drawn to time: a longer task is a taller card
    let marked = false;
    const items = piecesOf(z, now).map((p) => {
      let el = null;
      if (p.free) {
        // where now is inside the gap: what is left of it, from the next round time (5:00, 5:05...)
        const start = now !== null && now > p.from && now < p.to ? Math.min(p.to - 1, Math.ceil((z.startMinute + now) / 5) * 5 - z.startMinute) : p.from;
        const time = WW.art.duration(p.to - start);
        el = h('button', { class: 'cols-free', type: 'button', 'aria-label': T('Add a task to {zone}: {time} free', { zone: z.name, time }), onclick: () => WW.addToZone(z, data, start, p.to - start) }, WW.icon('plus', 15, 2.8), T('{time} free', { time }));
      } else if (p.task) el = parts.row(p.task);
      else if (!p.gap) {
        const open = () => WW.openTaskDetails({ taskId: p.cont.taskId, dateKey: p.cont.dateKey });
        el = h('div', { class: 'continues', role: 'button', tabindex: '0', text: T('↳ Continues from “{title}” ({minutes} here, until {end})', { title: p.cont.title, minutes: p.cont.minutesLabel, end: p.cont.endLabel }), onclick: open, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } });
      }
      const box = h('div', { class: `cols-piece${p.gap ? ' cols-gap' : ''}` }, el);
      if (z.isCurrent) {
        box.style.minHeight = `${Math.round(Math.min(260, (p.to - p.from) * scale))}px`;
        if (!marked && now >= p.from && now < p.to) {
          marked = true;
          const line = h('div', { class: 'cols-now', 'aria-hidden': 'true', style: { top: `${(((now - p.from) / (p.to - p.from)) * 100).toFixed(1)}%` } }, h('span', { text: data.nowLabel }));
          // the line never stands on words: in a task it moves in an empty strip under them, in a free time they keep to the other half
          if (p.task) el.append(h('div', { class: 'cols-lane' }, line));
          else {
            box.append(line);
            if (!p.gap) box.classList.add((now - p.from) * 2 < p.to - p.from ? 'words-low' : 'words-high');
          }
        }
      }
      return box;
    });
    const next = data.zones[z.index] || data.zones[0];
    const chips = parts.chips(z, data).filter((c) => c && !c.classList.contains('now-chip'));
    return h('section', { class: `zone cols-col z${z.index} ${z.isCurrent ? 'current' : ''}`, 'aria-label': z.name },
      h('div', { class: 'cols-col-head' },
        h('h2', { class: 'zone-name', text: z.name }),
        z.isCurrent ? h('p', { class: 'cols-until', text: T('{time} until {prayer}', { time: z.minutesLeftLabel, prayer: arrowHead(next.name) }) }) : null,
        h('p', { class: 'zone-range', text: `${z.startLabel} – ${z.endLabel}` }),
        z.taskCount ? h('p', { class: 'cols-count', text: T('{done} of {total} done', { done: z.doneCount, total: z.taskCount }) }) : null,
        chips.length ? h('div', { class: 'cols-chips' }, chips) : null),
      h('div', { class: 'zone-body' }, items));
  }

  function day(data, parts) {
    return [
      h('div', { class: 'day-head' },
        h('div', { class: 'day-info' },
          h('h1', { class: 'day-title', text: data.dateTitle }),
          h('div', { class: 'day-sub' }, data.hijri ? h('span', { class: 'hijri', text: data.hijri }) : null, h('span', { text: data.planningLine }), h('span', { text: T('{done} of {total} done', { done: data.doneCount, total: data.taskCount }) })),
          data.freeHint ? h('div', { class: 'day-sub', text: data.freeHint }) : null),
        h('div', { class: 'cols-days' }, parts.weekStrip, parts.actions)),
      h('div', { class: `zones cols${data.zones.some((z) => z.isCurrent) ? ' live' : ''}`, 'data-now': String((data.zones.find((z) => z.isCurrent) || { index: 0 }).index) }, data.zones.map((z) => column(z, data, parts)))];
  }

  // ---- Statistics ---------------------------------------------------------------------------------------------------------

  // The share done, as big as it can be, beside a bar for each day (or month) with a piece for each zone.
  function statsHead(data, header) {
    const { items, maxTotal } = data.bars;
    const rate = data.kpis.find((k) => k.id === 'rate');
    const done = items.reduce((n, it) => n + it.done, 0);
    const total = items.reduce((n, it) => n + it.total, 0);
    const many = items.length > 12;
    const stride = many ? Math.ceil(items.length / 10) : 1;
    const part = (n) => `${(n / maxTotal) * 100}%`;
    return h('div', { class: 'cols-head' }, header, h('div', { class: 'cols-top' },
      h('section', { class: 'cols-rate', 'aria-label': rate.label },
        h('h2', { text: rate.label }), h('b', { class: 'cols-big', text: `${rate.value}${rate.unit || ''}` }),
        h('p', { class: 'cols-of', text: T('{done} of {total} tasks', { done, total }) }), h('p', { text: rate.delta.text })),
      h('section', { class: 'cols-bars bars-card', 'aria-label': T('Done Versus Planned') },
        h('h2', { id: 'bars-title', text: data.bars.title }), h('div', { class: 'sub', id: 'bars-sub', text: T('A color for each zone. The striped part was planned and not done.') }),
        h('div', { class: `cols-bars-row ${many ? 'many' : ''}` }, items.map((it, i) => h('div', { class: 'cols-bar', title: T('{title}: {done} of {total} done', { title: it.title, done: it.done, total: it.total }) },
          h('div', { class: 'cols-bar-in' },
            it.total > it.done && !it.future ? h('i', { class: 'cols-left', style: { height: part(it.total - it.done) } }) : null,
            it.zones.map((z, n) => (z.done ? h('i', { class: `z${n + 1}`, style: { height: part(z.done) } }) : null)).reverse()),
          h('b', { text: i % stride === 0 ? it.label : '' }), many ? null : h('span', { text: it.future ? '' : T('{done} of {total}', { done: it.done, total: it.total }) })))))));
  }

  function zoneBlocks(data) {
    return h('section', { class: 'stats-card zones-card cols-blocks', 'aria-label': T('By Zone') }, data.zones.map((z) => h('div', { class: `cols-block z${z.index}` },
      h('div', { class: 'cols-block-air' }, h('i', { style: { height: `${z.pct}%` } })),
      h('div', { class: 'cols-block-text' }, h('b', { text: `${z.pct}%` }), h('span', { class: 'cols-block-name', text: z.name }), h('span', { text: T('{done} of {total}', { done: z.done, total: z.total }) })))));
  }

  // ---- The task form: its head in the color of the zone, over a strip of the five zones ----------------------------------------

  function formHead(dialog) {
    const header = dialog.box.querySelector('.dialog-header');
    const note = h('p', { class: 'cols-form-note', 'aria-live': 'polite' });
    const strip = h('div', { class: 'cols-strip', 'aria-hidden': 'true' });
    dialog.box.classList.add('cols-dialog');
    header.querySelector('h2').after(note);
    header.after(strip);
    const draw = (placement) => {
      const zones = WW.state.day ? WW.state.day.zones : [];
      header.className = `dialog-header ${placement ? `z${placement.zoneIndex}` : ''}`;
      WW.clear(strip).append(...zones.map((z) => h('i', { class: `z${z.index}${placement && placement.zoneIndex === z.index ? ' on' : ''}`, style: { flex: String(z.minutes) } })));
      note.textContent = placement ? T('Falls in {zone}, {range}', { zone: placement.zoneName, range: placement.rangeLabel }) : '';
    };
    draw(null);
    return draw;
  }

  WW.layouts.columns = { topNav: true, leftInRow: true, day, statsHead, statsCards: { zones: zoneBlocks }, formHead };
})();
