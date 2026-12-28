'use strict';

// Pomodoro was removed after 1.7.3. Files written by 1.3.0 to 1.7.3 still name it, and must load without losing anything else.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SETTINGS, STATS_CHARTS, sanitizeSettings, normalizeData, emptyData, buildExport, parseImport,
} = require('../src/core');
const { PUBLIC_METHODS } = require('../src/main/service');
const { parseActionUrl } = require('../src/main/toast');

const oldData = () => ({
  ...emptyData(),
  settings: {
    ...DEFAULT_SETTINGS,
    statsCharts: ['trend', 'pomodoro', 'bars', 'kpi-rate'],
    alertBackground: { ...DEFAULT_SETTINGS.alertBackground, blur: 70, routines: 'color', pomodoro: 'color' },
  },
  pomodoros: [{ id: 'p1', title: 'Study', focusMinutes: 25, breakMinutes: 5, longBreak: { enabled: false, minutes: 15, every: 4 }, alert: 'notification', holdAtPrayer: false, createdAt: '2026-10-01T00:00:00.000Z' }],
  pomodoroLog: [{ pomodoroId: 'p1', dateKey: '2026-10-08', minutes: 25, complete: true, at: '' }],
});

test('an update keeps the chosen Statistics cards and their order; only the Pomodoro card goes', () => {
  assert.deepEqual(sanitizeSettings(oldData().settings).statsCharts, ['trend', 'bars', 'kpi-rate']);
  assert.deepEqual(sanitizeSettings({ statsCharts: ['pomodoro'] }).statsCharts, [], 'nothing else is switched on');
  assert.deepEqual(sanitizeSettings({ statsCharts: ['nonsense'] }).statsCharts, DEFAULT_SETTINGS.statsCharts, 'a damaged list is still reset');
  assert.deepEqual(sanitizeSettings({ statsCharts: 'pomodoro' }).statsCharts, DEFAULT_SETTINGS.statsCharts);
});

test('an update keeps the alert background choices; only the Pomodoro one goes', () => {
  const bg = sanitizeSettings(oldData().settings).alertBackground;
  assert.equal(bg.blur, 70);
  assert.equal(bg.routines, 'color');
  assert.equal('pomodoro' in bg, false);
});

test('an old data file and an old export load without warnings, and new ones have no Pomodoro lists', () => {
  for (const { data, warnings } of [normalizeData(oldData()), parseImport({ ...buildExport(emptyData()), ...oldData(), app: 'waqtwise', formatVersion: 1 })]) {
    assert.deepEqual(warnings, []);
    assert.deepEqual(data.settings.statsCharts, ['trend', 'bars', 'kpi-rate']);
    for (const key of ['pomodoros', 'pomodoroLog']) {
      assert.equal(key in data, false);
      assert.equal(key in buildExport(data), false);
    }
  }
});

test('nothing in the app offers Pomodoro any more', () => {
  assert.equal(STATS_CHARTS.some((c) => c.id === 'pomodoro'), false);
  assert.deepEqual(PUBLIC_METHODS.filter((m) => /pomodoro/i.test(m)), []);
  assert.equal(parseActionUrl('waqtwise://pomodoro'), null);
});
