'use strict';

// Drawings that more than one place of a theme uses: the pages of the app and the full-screen reminder (both load this file).
// The day they draw: { zones: [five of { name, time, minutes }], zone: 1 to 5 or 0, at: 0 to 1 or null }.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, T } = WW;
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

  // ---- Rings (Dial) ----

  const point = (c, r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; };
  const at = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const arc = (c, r, from, to) => `M${at(point(c, r, from))}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(point(c, r, to))}`;
  const spoke = (c, r1, r2, deg) => `M${at(point(c, r1, deg))}L${at(point(c, r2, deg))}`;

  // The day as a big arc over the reminder, turned so that the start of the task stands at the top.
  function arch(day) {
    const c = [640, 760];
    const total = day.zones.reduce((n, z) => n + z.minutes, 0);
    const start = (i) => (day.zones.slice(0, i).reduce((n, z) => n + z.minutes, 0) / total - day.at) * 360;
    return svg({ class: 'dial-arch', viewBox: '0 0 1280 720', 'aria-hidden': 'true' },
      ...day.zones.map((z, i) => ({ class: `z${i + 1}`, d: arc(c, 620, start(i) + 0.5, start(i + 1) - 0.5), 'stroke-width': i + 1 === day.zone ? 92 : 58 })),
      { class: 'dial-hand-edge', d: spoke(c, 556, 684, 0) }, { class: 'dial-hand', d: spoke(c, 556, 684, 0) });
  }

  // The day as the way of the sun over a picture (Sky): from Fajr at the start of the line to the next Fajr at its end, a dot at each
  // prayer, and the sun (after Maghrib the moon) where the task starts.
  function sunWay(day) {
    const total = day.zones.reduce((n, z) => n + z.minutes, 0);
    const place = (part) => [1280 * (0.03 + 0.94 * part), 172 - 124 * Math.sin(Math.PI * part)];
    const line = (from, to) => { const n = Math.max(2, Math.round((to - from) * 60)); return `M${Array.from({ length: n + 1 }, (_, i) => at(place(from + ((to - from) * i) / n))).join('L')}`; };
    const spot = (part, r) => { const [x, y] = place(part); return `M${at([x - r, y])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; };
    const starts = day.zones.map((z, i) => day.zones.slice(0, i).reduce((n, x) => n + x.minutes, 0) / total);
    const [x, y] = place(day.at);
    return svg({ class: 'sun-way', viewBox: '0 0 1280 210', 'aria-hidden': 'true' },
      { class: 'way-ahead', d: line(day.at, 1) }, { class: 'way-behind', d: line(0, day.at) },
      ...starts.map((part) => ({ class: 'way-dot', d: spot(part, 5) })),
      { class: 'way-glow', d: spot(day.at, 46) },
      day.at < starts[3] ? { class: 'way-sun', d: spot(day.at, 21) } : { class: 'way-moon', d: `M${at([x + 7, y - 20])}A21 21 0 1 0 ${at([x + 20, y + 7])}A17 17 0 1 1 ${at([x + 7, y - 20])}Z` });
  }

  const duration = (m) => (m >= 60 ? T('{h}h {m}m', { h: Math.floor(m / 60), m: m % 60 }) : T('{m}m', { m }));

  WW.art = { svg, band, dayOf, arc, spoke, point, duration };

  // What a theme adds to the full-screen reminder: given its frame and its stage (alert-view.js) and the day of the reminder.
  WW.alertScenes = {
    sky: (frame, stage, day, picture) => { if (picture) frame.append(sunWay(day)); }, // without a picture Sky has its own sunset
    desk: (frame, stage, day) => { stage.append(band(day)); },
    dial: (frame, stage, day) => { frame.append(arch(day)); },
  };
})();
