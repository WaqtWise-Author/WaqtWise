'use strict';

// Drawings that more than one place of a theme uses: the pages of the app and the full-screen reminder (both load this file).
// The day they draw: { zones: [five of { name, time, minutes }], zone: 1 to 5 or 0, at: 0 to 1 or null }.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h } = WW;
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

  // The day as one line of five pieces, with the names and times under it and a mark at one moment (Desk).
  function band(day) {
    return h('div', { class: 'band', 'aria-hidden': 'true' },
      h('div', { class: 'band-bars' }, day.zones.map((z, i) => h('i', { class: i + 1 === day.zone ? 'on' : i + 1 < day.zone ? 'past' : '', style: { flex: `${z.minutes} 1 0` } }))),
      day.at === null || day.at === undefined ? null : h('i', { class: 'band-mark', style: { insetInlineStart: `${(day.at * 100).toFixed(2)}%` } }),
      h('div', { class: 'band-labels' }, day.zones.map((z, i) => h('span', { class: i + 1 === day.zone ? 'on' : '', style: { flex: `${z.minutes} 1 0` } }, z.name, h('span', { text: z.time })))));
  }

  // The day on screen in the form above. `placement` (the task form): the moment a new task starts, instead of now.
  function dayOf(data, placement) {
    const total = data.zones.reduce((n, z) => n + z.minutes, 0);
    const before = (i) => data.zones.slice(0, i - 1).reduce((n, z) => n + z.minutes, 0);
    const cur = data.zones.find((z) => z.isCurrent);
    return {
      zones: data.zones.map((z) => ({ name: WW.arrowHead(z.name), time: z.startLabel, minutes: z.minutes })),
      zone: placement ? placement.zoneIndex : cur ? cur.index : 0,
      at: placement ? (before(placement.zoneIndex) + (data.zones[placement.zoneIndex - 1].minutes * placement.zonePct) / 100) / total : data.dayNowPct === null ? null : data.dayNowPct / 100,
    };
  }

  WW.art = { svg, band, dayOf };

  // What a theme adds to the full-screen reminder: given its frame and its stage (alert-view.js) and the day of the reminder.
  WW.alertScenes = {
    desk: (frame, stage, day) => { stage.append(band(day)); },
  };
})();
