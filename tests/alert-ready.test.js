'use strict';

// Alert windows made ready in advance (1.7.2): no empty window, no waiting for a page to load, the window is shown when the alert
// is drawn (or after a moment in any case), and the sound is started by the page at that time.

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAlertManager } = require('../src/main/alert-window');

const D1 = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const D2 = { id: 2, bounds: { x: 1920, y: 0, width: 1280, height: 1024 } };

function setup(displays = [D1, D2], screens = 'all') {
  const made = [];
  const infos = [];
  let all = displays;
  class FakeWindow {
    constructor(options) {
      this.options = options;
      this.sent = [];
      this.visible = false;
      this.destroyed = false;
      this.focused = false;
      this.bounds = null;
      this.handlers = {};
      this.webContents = { send: (channel, payload) => this.sent.push([channel, payload]), on() {}, isDestroyed: () => this.destroyed, setWindowOpenHandler() {} };
      made.push(this);
    }
    isDestroyed() { return this.destroyed; }
    show() { this.visible = true; }
    focus() { this.focused = true; }
    setBounds(b) { this.bounds = b; }
    destroy() { this.destroyed = true; (this.handlers.closed || []).forEach((f) => f()); }
    on(event, f) { (this.handlers[event] = this.handlers[event] || []).push(f); }
    once(event, f) { this.on(event, f); }
    setMenuBarVisibility() {}
    setAlwaysOnTop() {}
    loadFile() {}
  }
  const manager = createAlertManager({
    BrowserWindow: FakeWindow,
    screen: { getPrimaryDisplay: () => D1, getAllDisplays: () => all },
    preloadPath: 'p', pagePath: 'q',
    getConfig: () => ({ appearance: { backgroundColor: '#000' }, pictureAppearance: { backgroundColor: 'var(--col)', scene: 'columns', windowColor: '#1b1526' }, snoozeMinutes: 5, language: 'en', screens, sound: { id: 'bell', volume: 70, repeat: false, stopAfterMinutes: 0 } }),
    info: (message, data) => infos.push([message, data]),
  });
  return { manager, made, infos, setDisplays: (d) => { all = d; } };
}
const item = (id) => ({ id, taskId: id, title: id });
const renders = (win) => win.sent.filter(([c]) => c === 'alert-render').map(([, p]) => p);

test('prepare: one hidden window per screen, nothing shown, and the pages that load are marked ready', () => {
  const { manager, made } = setup();
  manager.prepare();
  assert.equal(made.length, 2);
  assert.ok(made.every((w) => w.visible === false && w.options.show === false));
  assert.equal(manager.prepared(), 2);
  assert.ok(made.every((w) => manager.owns(w.webContents)), 'the page of a ready window may talk to the main process');
  manager.sendTo(made[0].webContents); // its page has loaded and asks what to draw
  assert.equal(made[0].sent.length, 0, 'nothing to draw yet: nothing is sent');
  manager.prepare(); // again: no more windows
  assert.equal(made.length, 2);
});

test('an alert takes the ready windows (no new window), draws at once, and is shown only when painted', () => {
  const { manager, made, infos } = setup();
  manager.prepare();
  made.forEach((w) => manager.sendTo(w.webContents));
  manager.show([item('a')]);
  assert.equal(made.length, 2, 'no new window was made');
  assert.equal(manager.prepared(), 0);
  assert.ok(made.every((w) => renders(w).length === 1 && renders(w)[0].items[0].id === 'a'), 'the pages are told at once what to draw');
  assert.ok(made.every((w) => w.visible === false), 'not shown yet: nothing is drawn');
  assert.equal(made[0].bounds, null, 'the screen did not change: the window is not moved');
  assert.ok(renders(made[0])[0].sinceArrivalMs >= 0);
  manager.painted(made[1].webContents);
  assert.equal(made[1].visible, true);
  assert.equal(made[1].focused, false, 'only the main screen takes the focus');
  manager.painted(made[0].webContents);
  assert.equal(made[0].focused, true);
  assert.ok(infos.some(([m, d]) => m === 'Alert windows opened' && d.prepared === 2 && d.new === 0));
  assert.ok(infos.some(([m, d]) => m === 'Alert window shown' && d.how === 'painted'));
});

test('a reminder with a picture is drawn in the look for pictures, any other one in the usual look', () => {
  const { manager, made } = setup([D1], 'main');
  manager.prepare();
  manager.sendTo(made[0].webContents);
  manager.show([{ ...item('a'), backgroundId: 'x' }]);
  assert.equal(renders(made[0]).at(-1).appearance.scene, 'columns');
  const plain = setup([D1], 'main');
  plain.manager.prepare();
  plain.manager.sendTo(plain.made[0].webContents);
  plain.manager.show([{ ...item('b'), backgroundId: null }]);
  assert.equal(renders(plain.made[0]).at(-1).appearance.scene, undefined);
  assert.equal(plain.made[0].options.backgroundColor, '#000');
});

test('no ready window: a new one is made, not shown at "ready to show" (empty), told what to draw when its page asks, shown when painted', () => {
  const { manager, made, infos } = setup([D1], 'main');
  manager.show([item('a')]);
  assert.equal(made.length, 1);
  made[0].handlers['ready-to-show'] && made[0].handlers['ready-to-show'].forEach((f) => f());
  assert.equal(made[0].visible, false);
  manager.sendTo(made[0].webContents);
  assert.equal(renders(made[0]).length, 1);
  manager.painted(made[0].webContents);
  manager.painted(made[0].webContents); // twice: shown once
  assert.equal(made[0].visible, true);
  assert.ok(infos.some(([m, d]) => m === 'Alert windows opened' && d.new === 1 && d.prepared === 0));
});

test('a page that never reports is shown anyway after 2.5 seconds', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { manager, made, infos } = setup([D1], 'main');
  manager.show([item('a')]);
  t.mock.timers.tick(2400);
  assert.equal(made[0].visible, false);
  t.mock.timers.tick(200);
  assert.equal(made[0].visible, true, 'an alert is never lost');
  assert.ok(infos.some(([m, d]) => m === 'Alert window shown' && d.how === 'timeout' && d.afterMs >= 2500));
});

test('after an alert closes the next windows are made ready again; at quit nothing is made', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { manager, made } = setup([D1], 'main');
  manager.show([item('a')]);
  manager.sendTo(made[0].webContents);
  manager.painted(made[0].webContents);
  manager.remove('a'); // the last task: everything closes
  assert.equal(made[0].destroyed, true);
  assert.equal(manager.prepared(), 0);
  t.mock.timers.tick(2000);
  assert.equal(made.length, 2, 'a new window is ready for the next alert');
  assert.equal(manager.prepared(), 1);
  manager.dispose();
  assert.equal(made[1].destroyed, true, 'closed with the app');
  assert.equal(manager.prepared(), 0);
  manager.prepare();
  assert.equal(made.length, 2, 'after dispose nothing is made');
});

test('a screen whose size changed since the window was made ready: the window is placed again', () => {
  const { manager, made, setDisplays } = setup([D1], 'all');
  manager.prepare();
  const bigger = { id: 1, bounds: { x: 0, y: 0, width: 2560, height: 1440 } };
  setDisplays([bigger]);
  manager.show([item('a')]);
  assert.equal(made.length, 1, 'the same window is used');
  assert.deepEqual(made[0].bounds, bigger.bounds);
});

test('the screens changed since the windows were made ready: the window of a screen not used is closed, and a missing one is made', () => {
  const { manager, made, setDisplays } = setup([D1, D2]);
  manager.prepare();
  assert.equal(made.length, 2);
  setDisplays([D1]); // the second screen was unplugged
  manager.prepare();
  assert.equal(made[1].destroyed, true);
  assert.equal(manager.prepared(), 1);
  setDisplays([D1, D2]);
  manager.show([item('a')]); // one ready window, one is made now
  assert.equal(made.length, 3);
});

test('closed with Alt+F4 while ready or on screen: tasks waiting are handed over once; a ready window closing is just forgotten', () => {
  const handed = [];
  const made = [];
  const win = () => ({
    handlers: {}, sent: [], webContents: { send() {}, on() {}, isDestroyed: () => false, setWindowOpenHandler() {} },
    isDestroyed() { return this.destroyed; }, show() {}, focus() {}, setBounds() {}, setMenuBarVisibility() {}, setAlwaysOnTop() {}, loadFile() {},
    on(e, f) { (this.handlers[e] = this.handlers[e] || []).push(f); }, once(e, f) { this.on(e, f); },
    destroy() { this.destroyed = true; (this.handlers.closed || []).forEach((f) => f()); },
  });
  const manager = createAlertManager({
    BrowserWindow: function Fake(options) { const w = win(); w.options = options; made.push(w); return w; },
    screen: { getPrimaryDisplay: () => D1, getAllDisplays: () => [D1] },
    preloadPath: 'p', pagePath: 'q', getConfig: () => ({ appearance: { backgroundColor: '#000' }, screens: 'main', sound: { id: 'off' } }),
    onAbandoned: (left) => handed.push(left.map((i) => i.id)),
  });
  manager.prepare();
  made[0].destroy(); // a ready window closed: nothing handed over
  assert.deepEqual(handed, []);
  assert.equal(manager.prepared(), 0);
  manager.show([item('x')]);
  made[1].destroy(); // the alert window closed without a button
  assert.deepEqual(handed, [['x']]);
});
