'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'styles.css'), 'utf8');
const rule = (selector) => {
  const start = css.indexOf(`\n${selector} {`);
  assert.ok(start >= 0, `the rule ${selector} exists`);
  return css.slice(start, css.indexOf('}', start));
};

test('The shared size scale is defined once and the shared components use it', () => {
  for (const token of ['--r-card', '--r-ctl-lg', '--r-ctl', '--r-sm', '--ctl-h', '--ctl-h-lg', '--gap-card']) {
    assert.match(css, new RegExp(`${token}:`), `${token} is defined`);
  }
  assert.match(rule('.dialog'), /var\(--r-card\)/);
  assert.match(rule('.settings-section'), /var\(--r-card\)/);
  assert.match(rule('.btn'), /var\(--r-ctl\)/);
  assert.match(rule('.segmented'), /var\(--r-ctl\)/);
  assert.match(rule('.daytoggle button'), /var\(--r-ctl\)/);
  assert.match(css, /input\[type='text'\], input\[type='search'\], input\[type='number'\][^{]*\{[^}]*var\(--r-ctl\)/, 'fields use the control corner');
});

test('The style sheets have no stray or missing brace (one stray brace switches off the rule after it)', () => {
  for (const name of ['styles.css', 'alert.css', 'look-sky.css']) {
    const text = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    for (const c of text) {
      if (c === '{') depth += 1;
      if (c === '}') depth -= 1;
      assert.ok(depth >= 0, `${name}: a brace closes nothing`);
    }
    assert.equal(depth, 0, name);
  }
});

test('Controls have hover, disabled and reduced-motion rules', () => {
  assert.match(css, /select:hover/);
  assert.match(css, /input:disabled, select:disabled/);
  assert.match(css, /\.btn:active/);
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\*, \*::before/);
});

test('Settings screen uses the shared row, switch and index components', () => {
  const settings = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'settings.js'), 'utf8');
  assert.match(settings, /WW\.onOffSwitch/);
  assert.match(settings, /settings-row/);
  assert.match(settings, /settings-nav/);
  assert.doesNotMatch(settings, /class: 'switch' },\n\s+h\('input', \{ type: 'checkbox', checked, onchange/, 'single yes/no settings are not plain checkboxes');
});

test('Task details: the Settings list matches the core list, and the Daily View reads it', () => {
  const { TASK_INFO, DEFAULT_TASK_INFO } = require('../src/core');
  const settings = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'settings.js'), 'utf8');
  const block = settings.slice(settings.indexOf('const TASK_INFO_DEF'), settings.indexOf('// A made-up task'));
  const listed = Array.from(block.matchAll(/\['(\w+)', T\('((?:[^'\\]|\\.)*)'\), T\('((?:[^'\\]|\\.)*)'\)\]/g)).map((m) => [m[1], m[2].replace(/\\'/g, "'"), m[3].replace(/\\'/g, "'")]);
  assert.deepEqual(listed, TASK_INFO.map((x) => [x.id, x.title, x.about]));
  const defaults = settings.match(/const defaults = (\{[^}]*\})/)[1];
  assert.deepEqual(Object.entries(eval(`(${defaults})`)), Object.entries(DEFAULT_TASK_INFO), 'the Standard button restores the defaults');
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'app.js'), 'utf8');
  for (const { id } of TASK_INFO) if (id !== 'time') assert.match(app, new RegExp(`show\\.${id}\\b`), `${id} is used by the task row`);
});
