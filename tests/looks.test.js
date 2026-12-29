'use strict';

// The themes (Settings -> Themes): the setting, the files of each theme, its colors, and what a theme may do to the full-screen reminder.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { LOOKS, SKY_TOP, TITLE_BARS, SCENES, PLAIN_ALERT, alertLook } = require('../src/core/looks');
const { DEFAULT_SETTINGS, DEFAULT_ALERT_APPEARANCE, ALERT_PRESETS, mergeSettings, sanitizeSettings } = require('../src/core/settings');

const dir = path.join(__dirname, '..', 'src', 'renderer');
const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
const sky = read('look-sky.css');

test('The theme: Breeze (the look the app always had) unless another one is chosen; bad values are refused', () => {
  assert.deepEqual(LOOKS, ['breeze', 'sky', 'desk', 'dial', 'columns']);
  assert.equal(DEFAULT_SETTINGS.look, 'breeze');
  assert.equal(sanitizeSettings({ theme: 'dark' }).look, 'breeze', 'data saved before themes existed');
  assert.equal(sanitizeSettings({ look: 'sky' }).look, 'sky');
  assert.equal(sanitizeSettings({ look: 'moon' }).look, 'breeze');
  assert.throws(() => mergeSettings(DEFAULT_SETTINGS, { look: 'moon' }), /themes/);
  const both = mergeSettings(mergeSettings(DEFAULT_SETTINGS, { theme: 'dark' }), { look: 'sky' });
  assert.deepEqual([both.theme, both.look], ['dark', 'sky'], 'light or dark is a separate choice');
});

test('Every theme has a name, a sentence and a picture in Settings, and its style sheet is on the page', () => {
  const listed = [...read('looks.js').matchAll(/id: '(\w+)', name: T\(/g)].map((m) => m[1]);
  assert.deepEqual(listed, LOOKS);
  for (const look of LOOKS.filter((x) => x !== 'breeze')) {
    for (const page of ['index.html', 'alert.html']) assert.ok(read(page).includes(`href="look-${look}.css"`), `${page}: ${look}`);
    assert.ok(read('index.html').includes(`src="look-${look}.js"`));
  }
});

test('A theme does not leak into the others: every rule is under its own attribute, except the reminder scene and the font', () => {
  for (const look of LOOKS.filter((x) => x !== 'breeze')) {
    const plain = read(`look-${look}.css`).replace(/\/\*[\s\S]*?\*\//g, '');
    const tops = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < plain.length; i += 1) {
      if (plain[i] === '{') { if (depth === 0) tops.push(plain.slice(from, i).trim()); depth += 1; } else if (plain[i] === '}') { depth -= 1; from = i + 1; }
    }
    assert.equal(depth, 0);
    assert.deepEqual(tops.filter((t) => !new RegExp(`^(@font-face|:root\\[data-look='${look}'\\]\\[data-look\\]|\\.alert-frame\\.scene-${look}\\b)`).test(t)), [], look);
  }
});

test('The fonts of the themes are inside the project with their licenses', () => {
  const notices = fs.readFileSync(path.join(__dirname, '..', 'THIRD_PARTY_NOTICES.md'), 'utf8');
  for (const look of LOOKS.filter((x) => x !== 'breeze')) {
    const files = [...read(`look-${look}.css`).matchAll(/@font-face \{ font-family: '([^']+)';.*?url\('(fonts-\w+)\/([\w-]+\.woff2)'\)/g)];
    assert.ok(files.length >= 2, look);
    for (const [, family, folder, file] of files) {
      assert.equal(folder, `fonts-${look}`);
      assert.ok(fs.statSync(path.join(dir, folder, file)).size > 10000, file);
      assert.ok(notices.includes(family), family);
      assert.equal(SCENES[look].fontFamily, family, 'the reminder uses it too');
    }
    const license = fs.readdirSync(path.join(dir, `fonts-${look}`)).find((f) => f.startsWith('LICENSE'));
    assert.match(read(`fonts-${look}/${license}`), /SIL OPEN FONT LICENSE/i);
  }
});

// ---- colors ----

const skies = {};
for (const m of sky.matchAll(/data-sky='(\d)'\] \{ ([^}]*--sky-top[^}]*)\}/g)) {
  skies[m[1]] = Object.fromEntries([...m[2].matchAll(/(--[\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map((x) => [x[1], [x[2], x[3]]]));
}
const varsOf = (css) => Object.fromEntries([...css.matchAll(/(--[\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].reverse().map((m) => [m[1], [m[2], m[3]]])); // the first one written wins
const cssOf = (look) => varsOf(read(`look-${look}.css`));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(rgb(a)), light(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('Sky: the title bar (main process) has the same colors as the top of the sky on the page', () => {
  assert.deepEqual(Object.keys(skies).sort(), ['1', '2', '3', '4', '5']);
  for (const zone of [1, 2, 3, 4, 5]) assert.deepEqual(skies[zone]['--sky-top'], [SKY_TOP.light[zone], SKY_TOP.dark[zone]], `zone ${zone}`);
});

test('The title bar (main process) has the color of the page in every other theme', () => {
  for (const look of LOOKS.filter((x) => !['breeze', 'sky'].includes(x))) {
    const vars = cssOf(look);
    const bar = vars['--bar'] || vars['--side'] || vars['--bg'];
    assert.deepEqual([TITLE_BARS[look].light.color, TITLE_BARS[look].dark.color], bar, look);
    assert.deepEqual([TITLE_BARS[look].light.symbolColor, TITLE_BARS[look].dark.symbolColor], vars['--text'], look);
  }
});

test('Text can be read on every surface of every theme, in light and dark', () => {
  const pairs = [['--text', '--bg'], ['--text', '--surface'], ['--text', '--surface-2'], ['--text', '--chip'], ['--text-soft', '--bg'], ['--text-soft', '--surface'], ['--text-soft', '--chip'],
    ['--accent-text', '--accent'], ['--gold', '--bg'], ['--gold', '--surface'], ['--danger', '--bg'], ['--danger', '--danger-bg'], ['--warn', '--bg'], ['--warn', '--warn-bg'], ['--ok', '--bg'], ['--ok-on', '--ok']];
  for (const look of LOOKS.filter((x) => x !== 'breeze')) {
    const vars = cssOf(look);
    for (const [text, back] of pairs) for (const mode of [0, 1]) assert.ok(contrast(vars[text][mode], vars[back][mode]) >= 4.5, `${look}: ${text} on ${back} (${mode ? 'dark' : 'light'}): ${contrast(vars[text][mode], vars[back][mode]).toFixed(2)}`);
  }
  for (const zone of [1, 2, 3, 4, 5]) for (const mode of [0, 1]) assert.ok(contrast('#ffffff', skies[zone]['--sky-top'][mode]) >= 4.5, `white on the top of sky ${zone}`);
  assert.ok(contrast('#2b1700', '#ffcf6e') >= 4.5, 'the New Task button');
});

// ---- the full-screen reminder ----

test('The full-screen reminder: the theme draws it only while the person has no look of their own for it', () => {
  const { show, buttons, notes: { show: notesShown, ...notes }, ...rest } = DEFAULT_ALERT_APPEARANCE;
  assert.deepEqual(PLAIN_ALERT, { ...rest, notes }, 'the plain look is the default one');
  assert.deepEqual([typeof show, typeof buttons, notesShown], ['object', 'object', true]);
  const plain = mergeSettings(DEFAULT_SETTINGS, { look: 'sky' });
  assert.equal(alertLook(plain).scene, 'sky');
  assert.equal(alertLook(DEFAULT_SETTINGS), DEFAULT_SETTINGS.alertAppearance, 'Breeze changes nothing');
  // what is shown, and which buttons, is not a look: the theme stays and follows the choice
  const fewer = mergeSettings(plain, { alertAppearance: { buttons: { done: false }, show: { zone: false } } });
  assert.deepEqual([alertLook(fewer).scene, alertLook(fewer).buttons.done, alertLook(fewer).show.zone], ['sky', false, false]);
  // one change of the look itself, or a picture, and it is the person's
  for (const own of [{ backgroundColor: '#102030' }, { name: { size: 90 } }, { fontFamily: 'Georgia' }, { notes: { color: '#ffffff' } }, { alignment: 'left' }]) {
    const s = mergeSettings(plain, { alertAppearance: own });
    assert.equal(alertLook(s), s.alertAppearance, JSON.stringify(own));
  }
  const picture = mergeSettings(plain, { alertBackground: { mode: 'images' } });
  assert.equal(alertLook(picture), picture.alertAppearance);
  for (const key of Object.keys(ALERT_PRESETS).filter((k) => k !== 'dark')) assert.equal(alertLook({ ...plain, alertAppearance: ALERT_PRESETS[key].appearance }).scene, undefined, key);
  assert.deepEqual(plain.alertAppearance, DEFAULT_ALERT_APPEARANCE, 'the saved look is never changed by a theme');
  // the ready-made "Dark" look has the colors of the plain one: that it was chosen is remembered beside it
  assert.equal(DEFAULT_SETTINGS.alertOwnLook, false);
  const dark = mergeSettings(plain, { alertAppearance: ALERT_PRESETS.dark.appearance, alertOwnLook: true });
  assert.equal(alertLook(dark), dark.alertAppearance);
  assert.equal(alertLook(mergeSettings(dark, { alertBackground: { mode: 'images', style: 'theme' } }), true).scene, 'sky', 'over a picture the choice there counts');
});

test('The full-screen reminder over a picture: the theme arranges it only when the person chooses that', () => {
  const pictures = (patch) => mergeSettings(DEFAULT_SETTINGS, { ...patch, alertBackground: { mode: 'images', style: 'theme' } });
  assert.equal(DEFAULT_SETTINGS.alertBackground.style, 'own', 'nothing changes by itself');
  for (const look of LOOKS.slice(1)) {
    const s = pictures({ look, theme: 'light', alertAppearance: { backgroundColor: '#102030', name: { size: 90 } } });
    const over = alertLook(s, true);
    assert.deepEqual([over.scene, over.mode, over.name.size], [look, 'dark', 90], 'the theme, the sizes of the person');
    assert.equal(alertLook(s), s.alertAppearance, 'a reminder without a picture keeps the changed colors');
    assert.equal(alertLook(pictures({ look })).scene, look, 'and is the theme’s when nothing was changed');
    const own = mergeSettings(s, { alertBackground: { style: 'own' } });
    assert.equal(alertLook(own, true), own.alertAppearance);
    assert.match(over.windowColor, /^#[0-9a-f]{6}$/, 'the window itself needs a plain color');
  }
  const breeze = pictures({});
  assert.equal(alertLook(breeze, true), breeze.alertAppearance, 'Breeze has no arrangement of its own');
});

test('The service sends both looks, and the day for the sun line of Sky only where it is drawn', () => {
  const { createService, at } = require('../tools/ui-harness');
  const s = createService({ now: at('2026-10-04', '15:40') });
  s.saveSettings({ look: 'sky' });
  assert.equal(s.getAlertSample().day, undefined);
  const image = { id: 'a'.repeat(24), name: 'Hills' };
  s.saveSettings({ alertBackground: { mode: 'images', images: [image], fixedId: image.id } });
  assert.deepEqual([s.getAlertSample().day, s.getAlertConfig().pictureAppearance.scene], [undefined, undefined]);
  s.saveSettings({ alertBackground: { style: 'theme' } });
  assert.equal(s.getAlertSample().day.zones.length, 5);
  assert.equal(s.getAlertConfig().pictureAppearance.scene, 'sky');
  assert.throws(() => s.saveSettings({ alertBackground: { style: 'other' } }));
});

test('The service gives a theme what it draws: the zone of now, where a start falls in its zone, and the reminder', () => {
  const { createService, at } = require('../tools/ui-harness');
  // the example day: Fajr 5:05 AM, Dhuhr 11:48 AM, Asr 3:14 PM, Maghrib 6:00 PM, Isha 7:20 PM
  for (const [time, zone] of [['05:05', 1], ['11:47', 1], ['11:48', 2], ['15:14', 3], ['18:00', 4], ['19:20', 5], ['23:59', 5], ['02:00', 5]]) {
    assert.equal(createService({ now: at('2026-10-04', time) }).getNowZone(), zone, time);
  }
  const service = createService({ now: at('2026-10-04', '10:00') });
  const placement = (time) => service.previewForm({ ...service.newTaskDefaults({ date: '2026-10-04' }), title: 'x', date: '2026-10-04', start: { mode: 'fixed', time } }).placement;
  assert.equal(placement('18:00').zonePct, 0);
  assert.equal(placement('18:40').zonePct, 50);
  assert.equal(placement('18:40').rangeLabel, '6:00 PM – 7:20 PM');
  assert.equal(service.getAlertConfig().appearance.scene, undefined, 'Breeze: the reminder is as it was');
  service.saveSettings({ look: 'sky' });
  assert.equal(service.getAlertConfig().appearance.scene, 'sky');
  service.saveSettings({ alertAppearance: { backgroundColor: '#102030' } });
  assert.deepEqual([service.getAlertConfig().appearance.scene, service.getAlertConfig().appearance.backgroundColor], [undefined, '#102030']);
});
