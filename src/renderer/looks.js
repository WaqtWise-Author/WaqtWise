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
  ];

  // Puts the theme on the page. The style sheets do the rest; the pages are drawn again by the caller.
  WW.applyLook = function applyLook(look) {
    const root = document.documentElement;
    if (look && look !== 'breeze') root.dataset.look = look;
    else delete root.dataset.look;
    if (WW.refreshNav) WW.refreshNav();
    if (WW.refreshSky) WW.refreshSky();
  };
})();
