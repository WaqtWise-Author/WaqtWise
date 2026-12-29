'use strict';

// Scroll bars are hidden unless they are switched on (Settings -> General), and the ones on screen darken with the page
// while a dialog is open.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DEFAULT_SETTINGS, mergeSettings, sanitizeSettings } = require('../src/core/settings');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', name), 'utf8');
const css = read('styles.css');

for (const key of ['showPageScrollbar', 'showListScrollbars']) {
  test(`${key}: off by default, also for data saved before it existed, and only on or off`, () => {
    assert.equal(DEFAULT_SETTINGS[key], false);
    assert.equal(sanitizeSettings({ theme: 'dark' })[key], false);
    assert.equal(sanitizeSettings({ [key]: true })[key], true, 'a saved choice is kept');
    assert.equal(sanitizeSettings({ [key]: 'x' })[key], false, 'a bad saved value falls back to the default');
    assert.throws(() => mergeSettings(DEFAULT_SETTINGS, { [key]: 'yes' }));
  });
}

test('The two scroll bar settings do not change each other', () => {
  assert.equal(mergeSettings(DEFAULT_SETTINGS, { showPageScrollbar: true }).showListScrollbars, false);
  assert.equal(mergeSettings(DEFAULT_SETTINGS, { showListScrollbars: true }).showPageScrollbar, false);
});

test('Only the bar is hidden: everything still scrolls', () => {
  assert.match(css, /:root:not\(\[data-page-scrollbar\]\) \{ scrollbar-width: none; \}/);
  assert.match(css, /:root:not\(\[data-list-scrollbars\]\) :is\([^)]*\) \{ scrollbar-width: none; \}/);
  assert.match(css, /\.overlay \{[^}]*overflow-y: auto/);
  assert.match(css, /\.drawer \{[^}]*overflow-y: auto/);
});

test('Every part of the page that scrolls up and down follows the setting for windows and lists', () => {
  const hidden = css.match(/:root:not\(\[data-list-scrollbars\]\) :is\(([^)]*)\)/)[1].split(',').map((s) => s.trim());
  const scrolling = [...css.matchAll(/\n([^\n{}]+)\{([^}]*)\}/g)]
    .filter(([, , body]) => /overflow(-y)?: auto/.test(body))
    .map(([, selector]) => selector.trim().replace(/^:root\[data-nav='side'\] /, '').replace(':not([hidden])', '')); // the list of pages at the side
  assert.ok(scrolling.length >= 5);
  assert.deepEqual(scrolling.filter((s) => !hidden.includes(s)), []);
});
