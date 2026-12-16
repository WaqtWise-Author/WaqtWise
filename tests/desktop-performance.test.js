'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core');
const { constantProvider, at } = require('./helpers');
const { PlannerService } = require('../src/main/service');
const { MemoryStore } = require('../src/main/store');

const task = (id, extra = {}) => core.createTask({ id, title: id, start: { mode: 'fixed', time: '10:00' },
  date: '2026-10-06', durationMinutes: 30, ...extra });
const service = () => new PlannerService({ store: new MemoryStore(), providerFactory: () => constantProvider, now: () => at('2026-10-06', '12:00') });

test('Both background scans respect a single override on a silent series', () => {
  const a = task('silent', { recurrence: { startDate: '2026-10-01', frequency: 'daily', interval: 1 } });
  a.overrides['2026-10-06'] = { reminders: { enabled: true, offsets: [5], fullScreen: true } };
  const args = [constantProvider, [a], +at('2026-10-05','09:00'), +at('2026-10-07','12:00'), {}];
  for (const scan of [core.remindersInWindow, core.alertsInWindow]) {
    assert.deepEqual(scan(...args).map(o => o.dateKey), ['2026-10-06']);
  }
  a.overrides['2026-10-06'].reminders.enabled = false;
  assert.equal(core.alertsInWindow(...args).length, 1);
  assert.equal(core.remindersInWindow(...args).length, 0);
});

test('Week counts agree with separate day layouts for long, relative, skipped and added occurrences', () => {
  const s = service();
  const a = task('daily', { recurrence: { startDate: '2026-10-01', frequency: 'daily', interval: 1 } });
  a.exceptions.push('2026-10-04');
  a.completions['2026-10-06'] = true;
  const b = task('multi', { date: '2026-10-02', durationMinutes: 3900 });
  b.additions.push('2026-10-08');
  const c = task('follow', { start: { mode: 'task', taskId: 'daily', point: 'end', minutes: 15, direction: 'after', fallbackTime: '11:00' } });
  s.data.tasks = [a,b,c];
  const day = s.getDay('2026-10-06');
  const trends = s.getPrayerTrends({range:'custom',fromKey:'2026-10-03',toKey:'2026-10-09',free:true}).prayerTrends;
  day.week.days.forEach(({ key, total, done }, i) => {
    const list = core.occurrencesForPlanningDay(constantProvider,s.data.tasks,key,s.recurrenceOptions());
    assert.equal(total,list.length);
    assert.equal(done,list.filter(o=>o.done).length);
    core.computeDayLayout(constantProvider,key,list).zones.forEach((z,j) => assert.equal(trends.zones[j].free.points[i].value,z.freeMinutes));
  });
});

test('Country cache returns independent lists and translated names', () => {
  const list = core.countryList('en');
  const first = list[0].name;
  list[0].name = 'changed';
  assert.equal(core.countryList('en')[0].name, first);
  assert.notEqual(core.countryList('ar').find(x=>x.code==='EG').name,core.countryList('en').find(x=>x.code==='EG').name);
});

test('Undo retains only the changed collection and releases it on a new edit', () => {
  const s = service();
  s.data.freeTasks = [{id:'a',title:'Draft'}, {id:'b',title:'Read'}];
  const {undoId} = s.deleteFreeTask({id:'a'});
  assert.deepEqual(Object.keys(s.undoSlot.snapshot),['freeTasks']);
  s.setFreeDone({id:'b',done:true});
  assert.equal(s.undoSlot,null);
  assert.throws(()=>s.undoDelete({id:undoId}));
});
