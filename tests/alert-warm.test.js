'use strict';

// Getting ready for a full-screen alert a little before it is due (1.7.2): the engine says so 30 seconds before, the picture
// is chosen and read without blocking, the ready windows are woken and decode it, and the alert itself appears at once.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ReminderEngine, createTask } = require('../src/core');
const { createBackgrounds } = require('../src/main/backgrounds');
const { createAlertManager } = require('../src/main/alert-window');
const { PlannerService } = require('../src/main/service');
const { MemoryStore } = require('../src/main/store');
const { at, atS, provider, constantProvider } = require('./helpers');

const DAY = '2026-10-04';
const fixed = (time) => ({ mode: 'fixed', time });
const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const C = 'c'.repeat(24);
const D = 'd'.repeat(24);

function engineWorld(onUpcomingAlert) {
  const timers = [];
  let clock = at(DAY, '09:00');
  const tasks = [createTask({ id: 't', title: 't', start: fixed('09:10'), durationMinutes: 30, date: DAY, reminders: { enabled: false, offsets: [], fullScreen: true } })];
  const engine = new ReminderEngine({
    getTasks: () => tasks, getProvider: () => provider, getSettings: () => ({ fullScreenAlerts: true }),
    notify() {}, saveState() {}, onError: (e) => { throw e; }, now: () => clock, showAlert() {},
    setTimeout: (fn, ms) => { const timer = { ms, cleared: false, fired: false, fn: () => { timer.fired = true; fn(); } }; timers.push(timer); return timer; },
    clearTimeout: (timer) => { timer.cleared = true; },
    onUpcomingAlert,
  });
  return { engine, timers, setClock: (d) => { clock = d; } };
}

test('engine: a second timer 30 seconds before the alert, with the alert that is coming; once for each alert', () => {
  const calls = [];
  const { engine, timers, setClock } = engineWorld((target, items) => calls.push([target, items.map((i) => i.occurrenceId)]));
  engine.reschedule(at(DAY, '09:00'));
  const live = () => timers.filter((t) => !t.cleared);
  assert.deepEqual(live().map((t) => t.ms), [10 * 60000, 10 * 60000 - 30000], 'the alert at 09:10 and the warning 30 s before it');
  live()[1].fn();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], at(DAY, '09:10').getTime());
  assert.equal(calls[0][1].length, 1, 'the alert that is coming is given, to prepare its picture');
  setClock(at(DAY, '09:09:40'));
  const made = timers.length;
  engine.reschedule(at(DAY, '09:09:40')); // checked again inside the last 30 seconds
  assert.equal(timers.length - made, 1, 'only the alert timer: no second warning for the same alert');
  engine.stop();
  assert.ok(timers.every((t) => t.cleared || t.fired), 'stopping clears the timers that are left');
});

test('engine: without a listener nothing else is scheduled; an alert that is only seconds away gives no warning', () => {
  const none = engineWorld(undefined);
  none.engine.reschedule(at(DAY, '09:00'));
  assert.equal(none.timers.length, 1);
  const calls = [];
  const near = engineWorld(() => calls.push(1));
  near.engine.reschedule(atS(DAY, '09:09:59'));
  assert.equal(near.timers.length, 1, 'less than a second: too late to prepare');
  assert.equal(calls.length, 0);
});

function tmpBackgrounds() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bg-'));
  const backgrounds = createBackgrounds({ dir, fs, nativeImage: {} });
  for (const id of [A, B, C, D]) fs.writeFileSync(path.join(dir, `${id}.jpg`), `JPEG ${id}`);
  return { dir, backgrounds };
}

test('pictures: read without blocking, shared, a few kept in memory, forgotten when removed', async () => {
  const { dir, backgrounds } = tmpBackgrounds();
  assert.equal(backgrounds.cached(A), null, 'nothing in memory yet');
  const reads = [backgrounds.load(A), backgrounds.load(A)];
  assert.strictEqual(reads[0], reads[1], 'one read is shared');
  const url = await reads[0];
  assert.equal(url, `data:image/jpeg;base64,${Buffer.from(`JPEG ${A}`).toString('base64')}`);
  assert.equal(backgrounds.cached(A), url);
  assert.equal(backgrounds.dataUrl(A), url, 'the blocking read uses the memory too');
  fs.unlinkSync(path.join(dir, `${A}.jpg`));
  assert.equal(backgrounds.cached(A), url, 'still there although the file is gone');
  await backgrounds.load(B);
  await backgrounds.load(C);
  await backgrounds.load(D); // A is the oldest
  assert.equal(backgrounds.cached(A), null, 'at most three pictures are kept');
  assert.ok(backgrounds.cached(D) && backgrounds.cached(B));
  assert.equal(await backgrounds.load(A), null, 'a file that is gone');
  assert.equal(await backgrounds.load('../x'), null);
  assert.equal(await backgrounds.load(undefined), null);
  backgrounds.remove(B);
  assert.equal(backgrounds.cached(B), null);
});

function makeService(images, mode = 'random') {
  let n = 0;
  const service = new PlannerService({
    store: new MemoryStore(), now: () => at(DAY, '10:00'), newId: () => `id${++n}`, providerFactory: () => constantProvider,
    onDataChanged: () => {}, onSettingsChanged: () => {},
  });
  service.saveSettings({ alertBackground: { ...service.getSettings().alertBackground, mode: images.length ? 'images' : 'color', images: images.map((id) => ({ id, name: id })), pick: mode === 'random' ? 'random' : 'fixed', fixedId: images[0] || '' } });
  return service;
}
const alertItem = (id, background = 'image') => ({ id, taskId: id, dateKey: DAY, title: id, notes: '', start: at(DAY, '08:00'), end: at(DAY, '08:30'), durationMinutes: 30, zoneName: 'Fajr → Dhuhr', zoneIndex: 1, priority: 'Medium', background });

test('service: the picture chosen in advance is the one the alert uses (also with random); a choice is used once and forgotten', () => {
  const service = makeService([A, B, C]);
  const items = [alertItem('x'), alertItem('y')];
  const ids = service.prepareAlertPictures(items);
  assert.equal(ids.length, 2);
  assert.deepEqual(service.prepareAlertPictures(items), ids, 'asking again does not choose again');
  const built = service.buildAlertItems(items);
  assert.deepEqual(built.map((i) => i.backgroundId), ids, 'the alert uses what was chosen');
  // used once: the next alert for the same item is chosen anew
  assert.equal(service.preparedPictures.size, 0);
  assert.equal(service.buildAlertItems([alertItem('x')]).length, 1);
});

test('service: a choice not used within ten minutes is forgotten; no pictures chosen: the solid color', (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const service = makeService([A, B]);
  service.prepareAlertPictures([alertItem('x')]);
  assert.equal(service.preparedPictures.size, 1);
  t.mock.timers.tick(11 * 60000);
  service.prepareAlertPictures([alertItem('z')]);
  assert.equal(service.preparedPictures.has('x'), false);
  const none = makeService([]);
  assert.deepEqual(none.prepareAlertPictures([alertItem('x', 'color')]), []);
  assert.equal(none.buildAlertItems([alertItem('x', 'color')])[0].backgroundId, '');
});

test('alert manager: warm reaches only the ready windows, never while an alert is on screen; refresh sends the content again', () => {
  const D1 = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  const made = [];
  const infos = [];
  class Fake {
    constructor() { this.sent = []; this.handlers = {}; this.destroyed = false; this.webContents = { send: (c, p) => this.sent.push([c, p]), on() {}, isDestroyed: () => false, setWindowOpenHandler() {} }; made.push(this); }
    isDestroyed() { return this.destroyed; } show() {} focus() {} setBounds() {} setMenuBarVisibility() {} setAlwaysOnTop() {} loadFile() {}
    on(e, f) { (this.handlers[e] = this.handlers[e] || []).push(f); } once(e, f) { this.on(e, f); }
    destroy() { this.destroyed = true; (this.handlers.closed || []).forEach((f) => f()); }
  }
  const manager = createAlertManager({
    BrowserWindow: Fake, screen: { getPrimaryDisplay: () => D1, getAllDisplays: () => [D1] }, preloadPath: 'p', pagePath: 'q',
    getConfig: () => ({ appearance: { backgroundColor: '#000' }, screens: 'main', sound: { id: 'off' } }),
    info: (m, d) => infos.push([m, d]),
  });
  manager.prepare();
  assert.equal(manager.warm({ url: 'data:x' }), 0, 'its page has not loaded: not woken');
  manager.sendTo(made[0].webContents);
  assert.equal(manager.warm({ url: 'data:image/jpeg;base64,AA' }), 1);
  assert.deepEqual(made[0].sent.pop(), ['alert-warm', { url: 'data:image/jpeg;base64,AA' }]);
  manager.warm({ url: 42 });
  assert.deepEqual(made[0].sent.pop(), ['alert-warm', {}], 'only a text address is passed on');
  manager.show([{ id: 'a', taskId: 'a', title: 'a' }]);
  assert.equal(manager.warm({}), 0, 'an alert is on screen: nothing to wake');
  const before = made[0].sent.length;
  manager.refresh();
  assert.equal(made[0].sent.length, before + 1);
  assert.equal(made[0].sent[made[0].sent.length - 1][0], 'alert-render');
  manager.painted(made[0].webContents, 'later');
  assert.ok(infos.some(([m, d]) => m === 'Alert window shown' && d.picture === 'later'));
});
