'use strict';

// The themes (Settings -> Themes). A theme is mostly a style sheet (look-<id>.css, everything in it under :root[data-look='<id>']).
// Where a page is also arranged differently, the theme gives a function for that page in `layouts`; the pages ask for it with
// WW.layout('<page>') and draw themselves the usual way when there is none. Tasks and calculations never depend on the theme.

(function () {
  const WW = (window.WW = window.WW || {});
  const { h, T } = WW;

  WW.look = () => (WW.state && WW.state.settings && WW.state.settings.look) || 'breeze';
  WW.layouts = {}; // { sky: { day(), statsHead(), ... } }, filled by the files of the themes
  WW.layout = (page) => (WW.layouts[WW.look()] || {})[page] || null;

  // A new task for one zone of a day: `minutes` after the zone begins. Without them: at its beginning, or soon from now when it is the
  // zone happening now. `room`: the free minutes there; a new task is not made longer than that.
  WW.addToZone = async function addToZone(z, day, minutes, room) {
    const form = await WW.call('newTaskDefaults', day.planningDayKey);
    form.start = { mode: 'prayer', prayer: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'][z.index - 1], direction: 'after', minutes: minutes || 0 };
    if (minutes === undefined && z.isCurrent) form.start.minutes = Math.min(z.minutes - 1, Math.ceil((z.minutes * z.nowPct) / 100 / 5) * 5);
    if (room) form.durationMinutes = Math.min(form.durationMinutes, room);
    WW.openTaskForm({ mode: 'create', defaultKey: day.planningDayKey, prefill: form });
  };

  // A small picture of the app in a theme (trusted constant markup).
  function picture(markup) {
    const box = h('span', { class: 'theme-pic', 'aria-hidden': 'true' });
    box.innerHTML = `<svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice">${markup}</svg>`;
    return box;
  }

  const task = (y, color, width, ink) => `<circle cx="26" cy="${y}" r="5" fill="none" stroke="${ink}" stroke-width="2"/><rect x="40" y="${y - 4}" width="${width}" height="8" rx="4" fill="${ink}" opacity=".55"/><circle cx="214" cy="${y}" r="4" fill="${color}"/>`;

  WW.LOOKS = () => [
    {
      id: 'breeze', name: T('Breeze'), about: T('The original look: calm colors, and a card for each zone.'),
      picture: () => picture(`<rect width="240" height="150" fill="#edf4f6"/><rect x="12" y="12" width="70" height="8" rx="4" fill="#0b2a44"/><rect x="184" y="9" width="44" height="14" rx="5" fill="#0b7a85"/>
        <rect x="12" y="32" width="216" height="40" rx="8" fill="#fff"/><rect x="22" y="40" width="80" height="8" rx="4" fill="#0b2a44" opacity=".75"/><rect x="22" y="58" width="70" height="6" rx="3" fill="#2b7491"/><rect x="95" y="58" width="38" height="6" rx="3" fill="#d4a23c"/><rect x="136" y="58" width="26" height="6" rx="3" fill="#a85a2c"/><rect x="165" y="58" width="12" height="6" rx="3" fill="#a24a6e"/><rect x="180" y="58" width="38" height="6" rx="3" fill="#3e4a8a"/>
        <rect x="12" y="80" width="216" height="62" rx="8" fill="#fff"/><path d="M12 88a8 8 0 0 1 8-8h200a8 8 0 0 1 8 8v8H12z" fill="#a85a2c"/>${task(110, '#8b5cf6', 90, '#4c6577')}${task(129, '#10b981', 64, '#4c6577')}`),
    },
    {
      id: 'sky', name: T('Sky'), about: T('The sky of the moment at the top of every page, and the sun on its way through your day.'),
      picture: () => picture(`<defs><linearGradient id="look-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a67a8"/><stop offset=".6" stop-color="#66628f"/><stop offset="1" stop-color="#eda670"/></linearGradient></defs>
        <rect width="240" height="150" fill="#fff"/><rect width="240" height="92" fill="url(#look-sky)"/><path d="M12 76Q90 -14 168 76" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round"/><path d="M12 76Q74 2 126 42" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="126" cy="42" r="17" fill="#fff3cf" opacity=".4"/><circle cx="126" cy="42" r="8" fill="#fff6d8"/><path d="M0 78C40 62 80 74 120 78S200 62 240 72V94H0Z" fill="#9c5a55"/><path d="M0 88C50 76 90 86 130 88S200 78 240 84V94H0Z" fill="#5b3350"/><rect x="12" y="10" width="34" height="10" rx="5" fill="#fff"/><rect x="196" y="9" width="34" height="12" rx="6" fill="#ffcf6e"/>${task(110, '#8b5cf6', 90, '#1c2547')}${task(129, '#10b981', 64, '#1c2547')}`),
    },
    {
      id: 'desk', name: T('Desk'), about: T('A quiet, compact list for work: the pages and a calendar at the side, and the chosen task beside your day.'),
      picture: () => picture(`<rect width="240" height="150" fill="#fff"/><rect width="50" height="150" fill="#f2f4f4"/><rect x="6" y="10" width="38" height="12" rx="4" fill="#d5ebe9"/><g fill="#5b6463"><rect x="10" y="14" width="24" height="4" rx="2" fill="#0b6f73"/><rect x="10" y="30" width="28" height="4" rx="2"/><rect x="10" y="43" width="20" height="4" rx="2"/><rect x="10" y="56" width="25" height="4" rx="2"/></g>
        <g fill="#c3cbca">${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => `<rect x="${8 + c * 7.4}" y="${106 + r * 9}" width="4.6" height="4.6" rx="1.4"${r === 1 && c === 2 ? ' fill="#0b6f73"' : ''}/>`).join('')).join('')}</g>
        <g fill="#0b6f73"><rect x="60" y="14" width="42" height="6" rx="2" opacity=".45"/><rect x="104" y="14" width="22" height="6" rx="2" opacity=".45"/><rect x="128" y="14" width="18" height="6" rx="2"/><rect x="148" y="14" width="82" height="6" rx="2" opacity=".2"/></g><rect x="50" y="68" width="122" height="18" fill="#e4f1f0"/>
        ${[38, 57, 77, 96, 115, 134].map((y, i) => `<rect x="60" y="${y - 4}" width="8" height="8" rx="2" fill="${i < 2 ? '#0b6f73' : 'none'}" stroke="${i < 2 ? '#0b6f73' : '#5b6463'}" stroke-width="1.4"/><rect x="76" y="${y - 3}" width="${[52, 38, 60, 44, 56, 34][i]}" height="6" rx="3" fill="#191d1d" opacity="${i < 2 ? 0.35 : 0.8}"/>`).join('')}
        <path d="M172 30V150M50 30H240" stroke="#e2e6e5"/><rect x="180" y="40" width="46" height="7" rx="3" fill="#191d1d"/><rect x="180" y="56" width="34" height="5" rx="2" fill="#5b6463" opacity=".6"/><rect x="180" y="68" width="40" height="5" rx="2" fill="#5b6463" opacity=".6"/><rect x="180" y="126" width="50" height="14" rx="4" fill="#0b6f73"/>`),
    },
    {
      id: 'dial', name: T('Dial'), about: T('Your day around a clock: the five zones as a ring, your tasks inside it, and the hand at now.'),
      picture: () => {
        const { arc, spoke } = WW.art;
        const c = [88, 78];
        const ring = [[-103, -3, '#7cc4d8'], [-3, 48, '#f4cc62'], [48, 90, '#f2925a'], [90, 110, '#df7597'], [110, 257, '#8f95e3']];
        return picture(`<rect width="240" height="150" fill="#10333b"/><rect width="24" height="150" fill="#0c292f"/><rect x="4" y="8" width="16" height="16" rx="5" fill="#f2925a"/><g fill="#a9c8c9"><circle cx="12" cy="36" r="3"/><circle cx="12" cy="52" r="3"/><circle cx="12" cy="68" r="3"/></g>
          <g fill="none">${ring.map(([a, b, color], i) => `<path d="${arc(c, 50, a + 1.5, b - 1.5)}" stroke="${color}" stroke-width="${i === 2 ? 14 : 10}"/>`).join('')}<circle cx="88" cy="78" r="37" stroke="#1c4b55" stroke-width="5"/>${[[-70, -50], [-30, -5], [20, 32], [54, 66], [130, 145]].map(([a, b]) => `<path d="${arc(c, 37, a, b)}" stroke="#f2faf8" stroke-width="5"/>`).join('')}<path d="${spoke(c, 28, 60, 61)}" stroke="#10333b" stroke-width="5"/><path d="${spoke(c, 28, 60, 61)}" stroke="#f2faf8" stroke-width="2.4" stroke-linecap="round"/></g>
          <rect x="70" y="73" width="36" height="10" rx="4" fill="#f2faf8"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${158 + i * 15}" y="18" width="12" height="14" rx="4" fill="${i === 2 ? '#f2925a' : '#184550'}"/>`).join('')}${[42, 70, 98].map((y, i) => `<rect x="158" y="${y}" width="72" height="22" rx="8" fill="#184550"/><circle cx="168" cy="${y + 11}" r="4" fill="none" stroke="#a9c8c9" stroke-width="1.6"/><rect x="178" y="${y + 8}" width="${[34, 26, 38][i]}" height="6" rx="3" fill="#f2faf8" opacity=".85"/>`).join('')}`);
      },
    },
    {
      id: 'columns', name: T('Columns'), about: T('Five full-height columns in strong colors, one for each zone. The free time between the tasks is a button.'),
      picture: () => {
        const cols = [[0, 39, '#1d6a86'], [39, 39, '#f5bd2e'], [78, 78, '#f07a45'], [156, 42, '#b02a60'], [198, 42, '#2d2d7a']];
        const card = (x, y, w, hgt) => `<rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="3" fill="#fff"/><rect x="${x + 4}" y="${y + 5}" width="${Math.min(30, w - 14)}" height="4" rx="1.5" fill="#1b1526"/>`;
        return picture(`<rect width="240" height="150" fill="#fff"/><rect x="8" y="8" width="26" height="9" rx="2.5" fill="#1b1526"/><g fill="#1b1526" opacity=".45"><rect x="40" y="10.500" width="18" height="4" rx="2"/><rect x="64" y="10.500" width="18" height="4" rx="2"/><rect x="88" y="10.500" width="18" height="4" rx="2"/></g><rect x="198" y="8" width="34" height="9" rx="2.5" fill="#b02a60"/><rect x="8" y="25" width="72" height="9" rx="2" fill="#1b1526"/><rect x="190" y="24" width="12" height="12" rx="2.500" fill="#1b1526"/>
          ${cols.map(([x, w, color]) => `<rect x="${x}" y="44" width="${w}" height="106" fill="${color}"/>`).join('')}<g fill="#fff"><rect x="6" y="51" width="24" height="5" rx="1.5"/><rect x="162" y="51" width="26" height="5" rx="1.5"/><rect x="204" y="51" width="24" height="5" rx="1.5"/></g><g fill="#1b1526"><rect x="45" y="51" width="24" height="5" rx="1.5"/><rect x="85" y="51" width="44" height="8" rx="2"/></g>
          ${card(5, 66, 29, 20)}${card(5, 92, 29, 28)}${card(44, 66, 29, 20)}${card(84, 72, 66, 34)}${card(84, 114, 66, 24)}${card(161, 66, 32, 20)}${card(203, 66, 32, 20)}${card(203, 94, 32, 20)}<rect x="78" y="92" width="78" height="2.4" fill="#1b1526"/>`);
      },
    },
  ];

  // Puts the theme on the page. The style sheets do the rest; the pages are drawn again by the caller.
  WW.applyLook = function applyLook(look) {
    const root = document.documentElement;
    if (look && look !== 'breeze') root.dataset.look = look;
    else delete root.dataset.look;
    if (WW.layout('topNav') === 'side') root.dataset.nav = 'side'; // the pages are a list at the side (styles.css)
    else delete root.dataset.nav;
    if (WW.refreshNav) WW.refreshNav();
    if (WW.refreshSky) WW.refreshSky();
  };
})();
