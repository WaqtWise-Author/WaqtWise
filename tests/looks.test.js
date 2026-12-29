'use strict';

// The themes (Settings -> Themes): the setting, the files of each theme, its colors, and what a theme may do to the full-screen reminder.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { LOOKS, SKY_TOP, PLAIN_ALERT, alertLook } = require('../src/core/looks');
const { DEFAULT_SETTINGS, DEFAULT_ALERT_APPEARANCE, ALERT_PRESETS, mergeSettings, sanitizeSettings } = require('../src/core/settings');

const dir = path.join(__dirname, '..', 'src', 'renderer');
const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
const sky = read('look-sky.css');

test('The theme: Breeze (the look the app always had) unless another one is chosen; bad values are refused', () => {
  assert.deepEqual(LOOKS, ['breeze', 'sky']);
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

test('Sky does not leak into the other themes: every rule is under its own attribute, except the reminder scene and the font', () => {
  const plain = sky.replace(/\/\*[\s\S]*?\*\//g, '');
  const tops = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < plain.length; i += 1) {
    if (plain[i] === '{') { if (depth === 0) tops.push(plain.slice(from, i).trim()); depth += 1; } else if (plain[i] === '}') { depth -= 1; from = i + 1; }
  }
  assert.equal(depth, 0);
  assert.deepEqual(tops.filter((t) => !/^(@font-face|:root\[data-look='sky'\]\[data-look\]|\.alert-frame\.scene-sky\b)/.test(t)), []);
});

test('Sky: its font is inside the project with its license', () => {
  for (const part of ['latin', 'latin-ext', 'arabic']) {
    assert.ok(sky.includes(`url('fonts-sky/alexandria-${part}.woff2')`));
    assert.ok(fs.statSync(path.join(dir, 'fonts-sky', `alexandria-${part}.woff2`)).size > 10000);
  }
  assert.match(read('fonts-sky/LICENSE-Alexandria.txt'), /SIL OPEN FONT LICENSE/i);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'THIRD_PARTY_NOTICES.md'), 'utf8'), /Alexandria/);
});

// ---- colors ----

const skies = {};
for (const m of sky.matchAll(/data-sky='(\d)'\] \{ ([^}]*--sky-top[^}]*)\}/g)) {
  skies[m[1]] = Object.fromEntries([...m[2].matchAll(/(--[\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map((x) => [x[1], [x[2], x[3]]]));
}
const vars = Object.fromEntries([...sky.slice(0, sky.indexOf('the sky of the hour')).matchAll(/(--[\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map((m) => [m[1], [m[2], m[3]]]));
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(rgb(a)), light(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('Sky: the title bar (main process) has the same colors as the top of the sky on the page', () => {
  assert.deepEqual(Object.keys(skies).sort(), ['1', '2', '3', '4', '5']);
  for (const zone of [1, 2, 3, 4, 5]) assert.deepEqual(skies[zone]['--sky-top'], [SKY_TOP.light[zone], SKY_TOP.dark[zone]], `zone ${zone}`);
});

test('Sky: text can be read on every surface, in light and dark', () => {
  const pairs = [['--text', '--bg'], ['--text', '--surface'], ['--text', '--surface-2'], ['--text', '--chip'], ['--text-soft', '--bg'], ['--text-soft', '--surface'], ['--text-soft', '--chip'],
    ['--accent-text', '--accent'], ['--gold', '--bg'], ['--gold', '--surface'], ['--danger', '--bg'], ['--danger', '--danger-bg'], ['--warn', '--bg'], ['--warn', '--warn-bg'], ['--ok', '--bg'], ['--ok-on', '--ok']];
  for (const [text, back] of pairs) for (const mode of [0, 1]) assert.ok(contrast(vars[text][mode], vars[back][mode]) >= 4.5, `${text} on ${back} (${mode ? 'dark' : 'light'}): ${contrast(vars[text][mode], vars[back][mode]).toFixed(2)}`);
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
