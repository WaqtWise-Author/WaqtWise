'use strict';

// The update check (Settings -> Application). A stand-in replaces the update library: nothing here uses the network.

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { createUpdater, notesText, problemOf, DAY_MS } = require('../src/main/updater');

function setup(options = {}) {
  const lib = new EventEmitter();
  lib.checks = 0;
  lib.downloads = 0;
  lib.installs = [];
  lib.answer = { isUpdateAvailable: true, updateInfo: { version: '1.9.0', releaseNotes: '<h3>New</h3><ul><li>One</li></ul>' } };
  lib.checkForUpdates = async () => { lib.checks += 1; if (lib.answer instanceof Error) { lib.emit('error', lib.answer); throw lib.answer; } return lib.answer; };
  lib.downloadUpdate = () => { lib.downloads += 1; return new Promise((resolve, reject) => { lib.finish = resolve; lib.fail = (e) => { lib.emit('error', e); reject(e); }; }); };
  lib.quitAndInstall = (...args) => lib.installs.push(args);
  const w = { lib, loads: 0, seen: [], found: [], now: 1000 * DAY_MS, last: 0, automatic: false };
  w.updater = createUpdater({
    load: () => { w.loads += 1; return lib; },
    supported: options.supported !== false,
    isAutomatic: () => w.automatic,
    now: () => w.now,
    readLast: () => w.last,
    writeLast: (ms) => { w.last = ms; },
    onChange: (state) => w.seen.push(state),
    onFound: (version) => w.found.push(version),
  });
  return w;
}

test('nothing is loaded or asked until the person asks', async () => {
  const w = setup();
  assert.equal(w.updater.getState().status, 'idle');
  await w.updater.automaticCheck();
  assert.equal(w.loads, 0, 'the switch is off: not even the library is loaded');
});

test('check, download and install are three separate steps, each asked for by the person', async () => {
  const w = setup();
  let state = await w.updater.check();
  assert.deepEqual([state.status, state.version, state.notes], ['available', '1.9.0', 'New\n• One']);
  assert.equal(w.lib.downloads, 0, 'finding an update does not download it');
  assert.deepEqual([w.lib.autoDownload, w.lib.autoInstallOnAppQuit, w.lib.allowPrerelease, w.lib.allowDowngrade], [false, false, false, false]);
  const running = w.updater.download();
  w.lib.emit('download-progress', { percent: 41.7 });
  assert.deepEqual([w.updater.getState().status, w.updater.getState().percent], ['downloading', 41]);
  w.lib.finish([]);
  state = await running;
  assert.equal(state.status, 'ready');
  assert.equal(w.lib.installs.length, 0, 'a finished download installs nothing');
  w.updater.install();
  assert.deepEqual(w.lib.installs, [[true, true]], 'quietly, and WaqtWise starts again afterwards');
});

test('no random id of this computer is sent', async () => {
  const w = setup();
  await w.updater.check();
  assert.equal(w.lib.requestHeaders['x-user-staging-id'], '00000000-0000-0000-0000-000000000000');
});

test('steps out of order do nothing', async () => {
  const w = setup();
  await w.updater.download();
  w.updater.install();
  assert.equal(w.loads, 0);
  await w.updater.check();
  w.updater.install();
  assert.equal(w.lib.installs.length, 0, 'not downloaded yet');
});

test('two presses make one check and one download; a check never disturbs a download or a ready update', async () => {
  const w = setup();
  await Promise.all([w.updater.check(), w.updater.check()]);
  assert.equal(w.lib.checks, 1);
  const first = w.updater.download();
  w.updater.download();
  await w.updater.check();
  assert.deepEqual([w.lib.downloads, w.lib.checks], [1, 1]);
  w.lib.finish([]);
  await first;
  await w.updater.check();
  assert.equal(w.updater.getState().status, 'ready');
  assert.equal(w.lib.checks, 1);
});

test('up to date, no internet, another problem, and a try again that works', async () => {
  const w = setup();
  w.lib.answer = { isUpdateAvailable: false, updateInfo: { version: '1.7.3' } };
  assert.equal((await w.updater.check()).status, 'current');
  w.lib.answer = new Error('net::ERR_INTERNET_DISCONNECTED');
  assert.deepEqual([(await w.updater.check()).status, w.updater.getState().problem], ['error', 'offline']);
  w.lib.answer = new Error('Cannot find latest.yml');
  assert.equal((await w.updater.check()).problem, 'failed');
  w.lib.answer = null; // the library answers nothing when it is switched off
  assert.equal((await w.updater.check()).status, 'error');
  w.lib.answer = { isUpdateAvailable: true, updateInfo: { version: '1.9.0' } };
  assert.deepEqual([(await w.updater.check()).status, w.updater.getState().notes], ['available', '']);
});

test('a download that breaks can be tried again; a damaged file is never offered for install', async () => {
  const w = setup();
  await w.updater.check();
  let running = w.updater.download();
  w.lib.fail(new Error('sha512 checksum mismatch'));
  const state = await running;
  assert.deepEqual([state.status, state.problem, state.version], ['available', 'download', '1.9.0']);
  w.updater.install();
  assert.equal(w.lib.installs.length, 0);
  running = w.updater.download();
  assert.equal(w.updater.getState().problem, '');
  w.lib.finish([]);
  assert.equal((await running).status, 'ready');
});

test('an installer that does not start is reported, and the update stays ready', async () => {
  const w = setup();
  await w.updater.check();
  const running = w.updater.download();
  w.lib.finish([]);
  await running;
  w.updater.install();
  w.lib.emit('error', new Error('spawn EPERM'));
  assert.deepEqual([w.updater.getState().status, w.updater.getState().problem], ['ready', 'install']);
  w.lib.quitAndInstall = () => { throw new Error('gone'); };
  w.updater.install();
  assert.equal(w.updater.getState().problem, 'install');
});

test('the automatic check: once a day, tells the person, downloads nothing', async () => {
  const w = setup();
  w.automatic = true;
  await w.updater.automaticCheck();
  assert.deepEqual([w.lib.checks, w.found, w.lib.downloads], [1, ['1.9.0'], 0]);
  w.now += DAY_MS - 1;
  await w.updater.automaticCheck();
  assert.equal(w.lib.checks, 1);
  w.now += 1;
  await w.updater.automaticCheck();
  assert.equal(w.lib.checks, 2);
  w.last = w.now + 5 * DAY_MS; // the clock was wrong when this was written
  await w.updater.automaticCheck();
  assert.equal(w.lib.checks, 3);
});

test('the automatic check stays quiet when it fails, and tries again soon when there was no internet', async () => {
  const w = setup();
  w.automatic = true;
  w.lib.answer = new Error('getaddrinfo ENOTFOUND github.com');
  await w.updater.automaticCheck();
  assert.deepEqual([w.updater.getState().status, w.found.length, w.last], ['idle', 0, 0]);
  w.lib.answer = new Error('something else');
  await w.updater.automaticCheck();
  assert.deepEqual([w.updater.getState().status, w.last], ['idle', w.now], 'not again before tomorrow');
});

test('pressing the button while the automatic check runs shows its result, also a problem', async () => {
  const w = setup();
  w.automatic = true;
  w.lib.answer = new Error('net::ERR_INTERNET_DISCONNECTED');
  const quiet = w.updater.automaticCheck();
  const pressed = w.updater.check();
  assert.equal(w.updater.getState().status, 'checking');
  assert.equal((await pressed).problem, 'offline');
  await quiet;
  assert.equal(w.lib.checks, 1);
});

test('a check asked for by hand does not send a notification', async () => {
  const w = setup();
  await w.updater.check();
  assert.deepEqual(w.found, []);
  assert.equal(w.last, w.now, 'and counts as the check of today');
});

test('a copy that is not installed cannot update, and never asks', async () => {
  const w = setup({ supported: false });
  w.automatic = true;
  assert.equal((await w.updater.check()).status, 'unsupported');
  await w.updater.automaticCheck();
  assert.equal(w.loads, 0);
});

test('release notes become plain text, without the part about the installer and its checksum', () => {
  const html = '<p>New</p>\n<ul>\n<li><strong>Bold &amp; new</strong> &lt;b&gt;</li>\n<li>Two</li>\n</ul>\n<hr>\n<p>Windows may show</p>';
  assert.equal(notesText(html), 'New\n• Bold & new <b>\n• Two');
  assert.equal(notesText('<img src=x onerror=alert(1)><script>bad()</script>ok'), 'ok');
  assert.equal(notesText(null), '');
  assert.equal(notesText([{ version: '1', note: 'x' }]), '');
  assert.ok(notesText('x'.repeat(9000)).length <= 4001);
});

test('which problems mean "no internet"', () => {
  for (const m of ['net::ERR_NAME_NOT_RESOLVED', 'net::ERR_CONNECTION_TIMED_OUT', 'connect ETIMEDOUT', 'read ECONNRESET', 'EAI_AGAIN', 'net::ERR_NETWORK_CHANGED']) assert.equal(problemOf(new Error(m)), 'offline', m);
  assert.equal(problemOf(new Error('HttpError: 404')), 'failed');
  assert.equal(problemOf(undefined), 'failed');
});
