'use strict';

// The themes of the app (Settings -> Themes): the look of every page and window. Light or dark is a separate choice.
//
// This file works both in Node (require) and in the window (a plain <script> that makes window.WWLooks).

(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.WWLooks = factory();
}(typeof window !== 'undefined' ? window : this, function () {
  const LOOKS = ['breeze', 'sky']; // 'breeze' is the look the app always had

  // Sky: the color at the top of the picture in each zone, 1 to 5. The title bar and the window buttons take it, so the picture
  // goes up to the edge of the window. The same colors are in look-sky.css (a test checks that).
  const SKY_TOP = {
    light: { 1: '#2f6f9f', 2: '#1f6aa8', 3: '#3a67a8', 4: '#5b4a8c', 5: '#0d1636' },
    dark: { 1: '#255780', 2: '#195487', 3: '#2e5187', 4: '#463c72', 5: '#0c1532' },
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
  function alertLook(settings) {
    const own = settings.alertAppearance;
    if (settings.look !== 'sky' || settings.alertBackground.mode === 'images' || !isPlain(own, PLAIN_ALERT)) return own;
    return {
      ...own,
      scene: 'sky',
      backgroundColor: '#3a2350',
      textColor: '#ffffff',
      accentColor: '#ffcf6e',
      fontFamily: 'Alexandria',
      name: { ...own.name, color: '#ffffff' },
      notes: { ...own.notes, color: '#ffffff' },
    };
  }

  return { LOOKS, SKY_TOP, PLAIN_ALERT, alertLook };
}));
