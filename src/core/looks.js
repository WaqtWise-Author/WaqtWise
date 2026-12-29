'use strict';

// The themes of the app (Settings -> Themes): the look of every page and window. Light or dark is a separate choice.
//
// This file works both in Node (require) and in the window (a plain <script> that makes window.WWLooks).

(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.WWLooks = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  const LOOKS = ['breeze', 'sky', 'desk', 'dial', 'columns']; // 'breeze' is the look the app always had

  // Sky: the color at the top of the picture in each zone, 1 to 5. The title bar and the window buttons take it, so the picture
  // goes up to the edge of the window. The same colors are in look-sky.css (a test checks that).
  const SKY_TOP = {
    light: { 1: '#2f6f9f', 2: '#1f6aa8', 3: '#3a67a8', 4: '#5b4a8c', 5: '#0d1636' },
    dark: { 1: '#255780', 2: '#195487', 3: '#2e5187', 4: '#463c72', 5: '#0c1532' },
  };

  // The other themes: the color of the title bar and of the signs in the window buttons. A test compares them with the css files.
  const TITLE_BARS = {
    desk: { light: { color: '#f2f4f4', symbolColor: '#191d1d' }, dark: { color: '#191b1c', symbolColor: '#f1f3f2' } },
    dial: { light: { color: '#ffffff', symbolColor: '#10333b' }, dark: { color: '#0c292f', symbolColor: '#f2faf8' } },
    columns: { light: { color: '#ffffff', symbolColor: '#1b1526' }, dark: { color: '#15131f', symbolColor: '#f6f3ff' } },
  };

  // What each theme changes in the full-screen reminder. light-dark(a, b): a in light, b in dark.
  // windowColor: the window itself before its page is drawn (a plain color: the window does not know light-dark() or var()).
  const SCENES = {
    sky: { windowColor: '#3a2350', backgroundColor: '#3a2350', textColor: '#ffffff', accentColor: '#ffcf6e', fontFamily: 'Alexandria', alignment: 'center', name: '#ffffff', notes: '#ffffff' },
    desk: {
      windowColor: '#191b1c',
      backgroundColor: 'light-dark(#f2f4f4, #191b1c)', textColor: 'light-dark(#191d1d, #f1f3f2)', accentColor: 'light-dark(#0b6f73, #5cc4bd)',
      fontFamily: 'IBM Plex Sans', alignment: 'left', name: 'light-dark(#191d1d, #f1f3f2)', notes: 'light-dark(#5b6463, #a9b0af)',
    },
    dial: { windowColor: '#10333b', backgroundColor: '#10333b', textColor: '#f2faf8', accentColor: '#f4cc62', fontFamily: 'Readex Pro', alignment: 'center', name: '#f2faf8', notes: '#c4dcdc' },
    columns: { windowColor: '#1b1526', backgroundColor: 'var(--col)', textColor: 'var(--col-ink)', accentColor: 'var(--col-go)', fontFamily: 'Rubik', alignment: 'left', name: 'var(--col-ink)', notes: 'var(--col-ink)' }, // the colors of the zone (look-columns.css)
  };

  // The colors, letters and sizes of the full-screen reminder as they are before anyone changes them (settings.js; a test checks that).
  const PLAIN_ALERT = {
    backgroundColor: '#0f172a', textColor: '#e2e8f0', accentColor: '#fbbf24', fontFamily: 'Segoe UI', alignment: 'center',
    name: { size: 80, color: '#ffffff', bold: true, italic: false, uppercase: false },
    notes: { size: 34, color: '#cbd5e1', bold: false, italic: false },
  };
  const isPlain = (value, plain) => Object.keys(plain).every((key) => (typeof plain[key] === 'object' ? isPlain(value[key], plain[key]) : value[key] === plain[key]));

  // How the full-screen reminder is drawn. A theme dresses it only while the person has not chosen a look of their own for it:
  // one changed color, letter or size, or a picture behind it, and it is drawn exactly as chosen, whatever the theme.
  // Pictures with the theme's look (alertBackground.style: 'theme') is a choice of its own: `withPicture` (this reminder has a
  // picture) asks for that one. The theme then gives its colors, font and arrangement; the sizes of the letters stay the person's.
  function alertLook(settings, withPicture = false) {
    const own = settings.alertAppearance;
    const scene = SCENES[settings.look];
    const { mode, style } = settings.alertBackground;
    const changed = settings.alertOwnLook || !isPlain(own, PLAIN_ALERT); // (alertOwnLook: a ready-made look was chosen; "Dark" has the colors of the plain one)
    if (!scene) return own;
    if (mode === 'images' && style !== 'theme') return own;
    if (!(mode === 'images' && withPicture) && changed) return own;
    const { name, notes, ...rest } = scene;
    return { ...own, ...rest, scene: settings.look, mode: withPicture ? 'dark' : settings.theme, name: { ...own.name, color: name }, notes: { ...own.notes, color: notes } };
  }

  return { LOOKS, SKY_TOP, TITLE_BARS, SCENES, PLAIN_ALERT, alertLook };
}));
