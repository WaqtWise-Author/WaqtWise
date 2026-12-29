'use strict';

// "Erase the Completion History": done and not done of the past go, the tasks stay, and the statistics start from today.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { PlannerService, checkRequest } = require('../src/main/service');
const { FileStore } = require('../src/main/store');
const { normalizeData, buildExport } = require('../src/core');
const { at, constantProvider } = require('./helpers');

const form = (title, extra = {}) => ({
  title, start: { mode: 'fixed', time: '08:00' }, durationMinutes: 30, date: '2026-10-05', recurrence: null,
  reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '', ...extra,
});
const everyDay = { startDate: '2026-10-01', frequency: 'daily', interval: 1, end: { type: 'never' } };

// Monday Oct 5, 14:00: a repeating task ticked on four of five days, one-off tasks before, today and after, and a routine.
function make(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ww-reset-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: at('2026-10-01', '05:30') };
  let n = 0;
  const open = () => new PlannerService({
    store: new FileStore(path.join(dir, 'data.json'), { now: () => clock.now }), now: () => clock.now, newId: () => `id${++n}`, providerFactory: () => constantProvider,
  });
  const service = open();
  const add = (title, extra) => service.saveTask({ mode: 'create', form: form(title, extra) }).taskId;
  const daily = add('Every day', { date: null, recurrence: everyDay });
  const old = add('Old', { date: '2026-10-02' });
  const today = add('Today');
  const coming = add('Coming', { date: '2026-10-20' });
  const { id: routine } = service.saveRoutine({ mode: 'create', form: { ...service.newRoutineDefaults(), title: 'Water', start: '08:00', end: '10:00', stepMinutes: 60 } });
  for (const day of [1, 2, 4, 5]) {
    clock.now = at(`2026-10-0${day}`, '14:00');
    service.setDone({ taskId: daily, dateKey: `2026-10-0${day}`, done: true });
    service.setRoutineSlotDone({ id: routine, dateKey: `2026-10-0${day}`, slot: 480, done: true });
  }
  service.setDone({ taskId: old, dateKey: '2026-10-02', done: true });
  service.data.missedReminders = [{ taskId: today, dateKey: '2026-10-05', title: 'Today', startMs: at('2026-10-05', '08:00').getTime(), zoneName: 'Fajr', alreadyStarted: true }];
  return { service, clock, open, daily, old, today, coming, routine };
}
const kpi = (stats, id) => stats.kpis.find((k) => k.id === id);
const month = { range: 'month', anchorKey: '2026-10-05' };

test('Reset: the past is erased, today and the tasks stay, and the statistics start from today', (t) => {
  const { service, open, daily, old, coming, routine } = make(t);
  const before = service.getStats(month);
  assert.equal(kpi(before, 'done').value, '5');
  assert.equal(service.getMissed().length, 1);

  assert.equal(service.resetHistory({}).ok, true);
  for (const s of [service, open()]) { // and after a restart
    const stats = s.getStats(month);
    assert.equal(kpi(stats, 'done').value, '1', 'only what was ticked today');
    assert.equal(kpi(stats, 'done').unit, 'of 2', 'the days before today are not "not done"');
    assert.equal(kpi(stats, 'streak').value, '0');
    assert.equal(stats.late.total, 1, 'only the task of today that is past its time');
    assert.equal(stats.prevQuery, null, 'nothing to go back to');
    assert.deepEqual(stats.routineStats.items[0].days.map((d) => d.key), ['2026-10-05']);
    assert.equal(stats.routineStats.items[0].done, 1);
    assert.equal(s.getMissed().length, 0);
    assert.equal(s.getTasks().length, 4);
    const byId = (id) => s.getTasks().find((x) => x.id === id);
    assert.deepEqual(Object.keys(byId(daily).completions), ['2026-10-05']);
    assert.deepEqual(Object.keys(byId(daily).completedAt), ['2026-10-05']);
    assert.deepEqual(byId(old).completions, {});
    assert.ok(byId(coming));
    assert.deepEqual(Object.keys(s.data.routines.find((r) => r.id === routine).completions), ['2026-10-05']);
  }
});

test('Reset: a past day shows neither done nor "not done", and ticking there does not bring the day back into the statistics', (t) => {
  const { service, daily } = make(t);
  const rows = (key) => service.getDay(key).zones.flatMap((z) => z.tasks);
  assert.ok(rows('2026-10-03').some((x) => x.overdue));
  service.resetHistory({});
  for (const key of ['2026-10-02', '2026-10-03']) assert.ok(rows(key).every((x) => !x.done && !x.overdue), key);
  assert.ok(rows('2026-10-05').some((x) => x.overdue), 'today is still marked');
  service.setDone({ taskId: daily, dateKey: '2026-10-03', done: true });
  assert.equal(kpi(service.getStats(month), 'done').value, '1');
  assert.equal(kpi(service.getStats({ range: 'day', anchorKey: '2026-10-03' }), 'done').value, '0');
});

test('Reset: the days after it are counted and saved as before', (t) => {
  const { service, clock, daily, today } = make(t);
  service.setDone({ taskId: today, dateKey: '2026-10-05', done: true });
  service.resetHistory({});
  clock.now = at('2026-10-06', '14:00');
  service.setDone({ taskId: daily, dateKey: '2026-10-06', done: true });
  clock.now = at('2026-10-07', '14:00');
  const stats = service.getStats(month);
  assert.equal(kpi(stats, 'done').value, '3');
  assert.equal(kpi(stats, 'done').unit, 'of 4');
  assert.equal(kpi(stats, 'streak').value, '2');
  assert.deepEqual(Object.keys(service.data.statsHistory.days), ['2026-10-05', '2026-10-06']);
});

test('Reset: old tasks go only when asked, and never one that another task still follows', (t) => {
  const { service, old, coming } = make(t);
  assert.equal(service.getResetInfo().oldTasks, 1);
  assert.match(service.getResetInfo().today, /Oct 5/);
  const follower = service.saveTask({ mode: 'create', form: form('Follows', { date: '2026-10-21', start: { mode: 'task', taskId: old, point: 'end', minutes: 0, direction: 'after', fallbackTime: '09:00' } }) }).taskId;
  assert.equal(service.getResetInfo().oldTasks, 0);
  service.deleteTask({ taskId: follower, scope: 'all' });
  assert.equal(service.resetHistory({ oldTasks: 'yes' }).oldTasks, 0, 'only a real yes counts');
  assert.equal(service.resetHistory({ oldTasks: true }).oldTasks, 1);
  assert.ok(!service.getTasks().some((x) => x.id === old));
  assert.ok(service.getTasks().some((x) => x.id === coming));
  assert.equal(service.getTasks().length, 3);
});

test('Reset: the copy made first brings everything back, the statistics too', (t) => {
  const { service, old } = make(t);
  const before = service.getStats(month);
  service.resetHistory({ oldTasks: true });
  const copy = service.listBackups().find((b) => b.kind === 'before-reset');
  assert.equal(copy.tasks, 4);
  service.restoreBackup({ id: copy.id });
  const after = service.getStats(month);
  assert.deepEqual(after.kpis, before.kpis);
  assert.deepEqual(after.routineStats, before.routineStats);
  assert.ok(service.getTasks().some((x) => x.id === old));
  // and the restore can be undone: the erased state comes back
  service.restoreBackup({ id: service.listBackups().find((b) => b.kind === 'before-restore').id });
  assert.equal(kpi(service.getStats(month), 'done').value, '1');
});

test('Reset: nothing is erased when the copy cannot be saved', (t) => {
  const { service } = make(t);
  service.store.backupNow = () => false;
  const before = JSON.stringify(service.data.tasks);
  assert.throws(() => service.resetHistory({ oldTasks: true }), /nothing was erased/);
  assert.equal(JSON.stringify(service.data.tasks), before);
  assert.equal(service.data.statsHistory.since, undefined);
});

test('Reset: between midnight and Fajr the day that is still running is kept', (t) => {
  const { service, clock, daily } = make(t);
  clock.now = at('2026-10-06', '02:00');
  service.resetHistory({});
  assert.equal(service.data.statsHistory.since, '2026-10-05');
  assert.deepEqual(Object.keys(service.getTasks().find((x) => x.id === daily).completions), ['2026-10-05']);
});

test('Reset: the first day that counts is saved, exported and imported, and a wrong one is ignored', (t) => {
  const { service } = make(t);
  service.resetHistory({});
  const file = JSON.parse(JSON.stringify(buildExport(service.data)));
  assert.equal(normalizeData(file).data.statsHistory.since, '2026-10-05');
  file.statsHistory.since = 'soon';
  assert.ok(!('since' in normalizeData(file).data.statsHistory));
  for (const name of ['getResetInfo', 'resetHistory', 'deleteBackup']) checkRequest(name, []);
  assert.throws(() => checkRequest('oldTasks', []));
});
