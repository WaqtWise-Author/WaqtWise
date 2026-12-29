'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { PlannerService } = require('../src/main/service');
const { FileStore, describeBackupName } = require('../src/main/store');
const { buildExport } = require('../src/core');
const { at, constantProvider } = require('./helpers');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ww-backups-'));
const form = (title, date = '2026-10-04') => ({
  title, start: { mode: 'fixed', time: '08:00' }, durationMinutes: 30, date, recurrence: null,
  reminders: { enabled: false, offsets: [] }, priority: 'Medium', categoryId: null, notes: '',
});

function make(dir, clock) {
  let n = 0;
  const store = new FileStore(path.join(dir, 'data.json'), { now: () => clock.now });
  const service = new PlannerService({ store, now: () => clock.now, newId: () => `id${++n}${Math.random().toString(36).slice(2, 6)}`, providerFactory: () => constantProvider });
  return { store, service };
}

const backupFiles = (dir) => (fs.existsSync(path.join(dir, 'backups')) ? fs.readdirSync(path.join(dir, 'backups')).sort() : []);

test('Backups: one copy per day, made at the first save of the day, in place of the one before it', () => {
  const dir = tmp();
  const clock = { now: at('2026-10-01', '09:00') };
  const { service } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('A') });
  service.saveTask({ mode: 'create', form: form('B') });
  assert.deepEqual(backupFiles(dir), ['data-2026-10-01.json'], 'two saves on one day make one copy');

  for (let day = 2; day <= 10; day++) {
    clock.now = at(`2026-10-${String(day).padStart(2, '0')}`, '09:00');
    service.saveTask({ mode: 'create', form: form(`T${day}`) });
  }
  assert.deepEqual(backupFiles(dir), ['data-2026-10-10.json']);
  assert.equal(service.listBackups()[0].tasks, 10, 'the copy holds what was there when the day began');
});

test('Backups: the copy of yesterday stays when the copy of today cannot be written, and an update from 7 copies leaves one', () => {
  const dir = tmp();
  const clock = { now: at('2026-10-01', '09:00') };
  const { service, store } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('A') });
  for (const day of ['28', '29', '30']) fs.copyFileSync(path.join(store.backupDir, 'data-2026-10-01.json'), path.join(store.backupDir, `data-2026-09-${day}.json`));
  clock.now = at('2026-10-02', '09:00');
  const blocker = path.join(store.backupDir, 'data-2026-10-02.json.tmp');
  fs.mkdirSync(blocker);
  service.saveTask({ mode: 'create', form: form('B') });
  assert.ok(backupFiles(dir).includes('data-2026-10-01.json'), 'nothing is deleted before the new copy is safe');
  assert.equal(service.getTasks().length, 2, 'the save itself went through');
  fs.rmdirSync(blocker);
  service.saveTask({ mode: 'create', form: form('C') });
  assert.deepEqual(backupFiles(dir), ['data-2026-10-02.json']);
});

test('Backups: a lost or damaged data file never costs the last daily copy', () => {
  for (const lose of [(store) => fs.writeFileSync(store.filePath, '{broken'), (store) => fs.unlinkSync(store.filePath)]) {
    const dir = tmp();
    const clock = { now: at('2026-10-01', '09:00') };
    const first = make(dir, clock);
    first.service.saveTask({ mode: 'create', form: form('Keep me') });
    clock.now = at('2026-10-02', '09:00');
    first.service.bootstrap(); // the first save of the next day makes its copy
    lose(first.store);
    fs.rmSync(first.store.backupPath, { force: true });
    clock.now = at('2026-10-03', '09:00');
    const { service } = make(dir, clock);
    assert.equal(service.getTasks().length, 0, 'the app starts empty');
    service.saveTask({ mode: 'create', form: form('New') });
    service.saveTask({ mode: 'create', form: form('New 2') });
    const kept = service.listBackups().find((b) => b.kind === 'before-damage');
    assert.equal(kept.tasks, 1);
    service.restoreBackup({ id: kept.id });
    assert.equal(service.getTasks()[0].title, 'Keep me');
  }
});

test('Backups: a copy can be deleted, only by the name the app gave it, and it does not come straight back', () => {
  const dir = tmp();
  const clock = { now: at('2026-10-04', '09:00') };
  const { service, store } = make(dir, clock);
  let pruned = 0;
  service.saveTask({ mode: 'create', form: form('X') });
  store.backupNow('before-restore');
  store.onBackupsPruned = () => { pruned++; };
  for (const bad of ['../data.json', 'data.json', 'data-2026-10-04.json/../../data.json', '', null, 'data-2026-10-03.json']) {
    assert.throws(() => service.deleteBackup({ id: bad }), /does not exist/);
  }
  assert.ok(fs.existsSync(store.filePath));
  assert.equal(service.deleteBackup({ id: 'data-2026-10-04.json' }).ok, true);
  assert.deepEqual(service.listBackups().map((b) => b.kind), ['before-restore']);
  service.saveTask({ mode: 'create', form: form('Y') });
  assert.equal(service.listBackups().length, 1, 'the copy of today is not made again');
  clock.now = at('2026-10-05', '09:00');
  service.saveTask({ mode: 'create', form: form('Z') });
  assert.equal(service.listBackups().filter((b) => b.kind === 'daily').length, 1, 'tomorrow has its own');
  return new Promise((done) => { setImmediate(() => { assert.equal(pruned, 1, 'sounds and pictures only that copy used are cleaned up'); done(); }); });
});

test('Backups: importing makes a copy first, and Restore brings the old data back (and can be undone)', () => {
  const dir = tmp();
  const clock = { now: at('2026-10-04', '09:00') };
  const { service, store } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('Keep me') });

  const other = JSON.parse(JSON.stringify(buildExport(service.data, clock.now)));
  other.tasks = [];
  service.importData(JSON.stringify(other));
  assert.equal(service.getTasks().length, 0);

  const list = service.listBackups();
  const before = list.find((b) => b.kind === 'before-import');
  assert.ok(before, 'a copy was made before the import');
  assert.equal(before.tasks, 1);

  const restored = service.restoreBackup({ id: before.id });
  assert.equal(restored.tasks, 1);
  assert.equal(service.getTasks()[0].title, 'Keep me');
  assert.equal(new FileStore(path.join(dir, 'data.json')).load().tasks.length, 1, 'saved to disk');

  // The restore itself left a copy of the state it replaced (empty), so it can be undone
  const undo = service.listBackups().find((b) => b.kind === 'before-restore');
  assert.equal(undo.tasks, 0);
  service.restoreBackup({ id: undo.id });
  assert.equal(service.getTasks().length, 0);
  assert.ok(store.listBackups().length >= 3);
});

test('Backups: a failed import makes no copy; odd names and damaged copies are never used', () => {
  const dir = tmp();
  const clock = { now: at('2026-10-04', '09:00') };
  const { service } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('X') });
  assert.throws(() => service.importData('not json'));
  assert.equal(service.listBackups().filter((b) => b.kind !== 'daily').length, 0);

  for (const bad of ['../data.json', 'data.json', 'data-2026-10-04.json/../../x', '', null]) {
    assert.throws(() => service.restoreBackup({ id: bad }), /does not exist/);
  }
  fs.writeFileSync(path.join(dir, 'backups', 'data-2026-09-30.json'), '{broken', 'utf8');
  assert.ok(!service.listBackups().some((b) => b.date === '2026-09-30'), 'damaged copy is not offered');
  assert.throws(() => service.restoreBackup({ id: 'data-2026-09-30.json' }), /damaged/);
  assert.equal(service.getTasks().length, 1, 'nothing changed');
});

test('Import and restore stop before replacing current data when a safety copy cannot be written', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: at('2026-10-04', '09:00') };
  const { store, service } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('Saved') });
  const incoming = buildExport({ ...service.data, tasks: [] }, clock.now);
  const restoreId = store.listBackups()[0].id;
  fs.mkdirSync(path.join(store.backupDir, 'before-restore-20261004-090000.json.tmp'));
  fs.mkdirSync(path.join(store.backupDir, 'before-import-20261004-090000.json.tmp'));
  const original = fs.readFileSync(store.filePath, 'utf8');
  assert.throws(() => service.importData(incoming), /safety backup could not be saved/);
  assert.throws(() => service.restoreBackup({ id: restoreId }), /safety backup could not be saved/);
  assert.equal(service.getTasks()[0].title, 'Saved');
  assert.equal(fs.readFileSync(store.filePath, 'utf8'), original);
});

test('An untouched installation can import with no safety copy, even after automatic bookkeeping', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: at('2026-10-04', '09:00') };
  const { store, service } = make(dir, clock);
  fs.writeFileSync(store.backupDir, 'The backup directory is unavailable');
  service.bootstrap();
  assert.equal(service.importData(buildExport(service.data, clock.now)).ok, true);
});

test('Safety copies preserve current in-memory data and successive copies in the same second', (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: at('2026-10-04', '09:00') };
  const { store, service } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('Saved') });
  const incoming = buildExport({ ...service.data, tasks: [service.data.tasks[0]] }, clock.now);
  for (let i = 1; i <= 8; i++) {
    service.data.tasks[0].title = `Unsaved ${i}`;
    service.importData(incoming);
  }
  const copies = store.listBackups().filter((b) => b.kind === 'before-import');
  assert.deepEqual(copies.map((b) => store.readBackup(b.id).data.tasks[0].title), ['Unsaved 8', 'Unsaved 7', 'Unsaved 6', 'Unsaved 5', 'Unsaved 4']);
});

test('Backups: before-import / before-restore copies keep only the last 5 each', () => {
  const dir = tmp();
  const clock = { now: at('2026-10-04', '09:00') };
  const { service, store } = make(dir, clock);
  service.saveTask({ mode: 'create', form: form('X') });
  for (let i = 0; i < 8; i++) {
    clock.now = new Date(clock.now.getTime() + 1000);
    store.backupNow('before-import');
  }
  assert.equal(service.listBackups().filter((b) => b.kind === 'before-import').length, 5);
});

test('Backup names: only the names made by the app are understood', () => {
  assert.equal(describeBackupName('data-2026-10-04.json').kind, 'daily');
  assert.equal(describeBackupName('before-import-20261004-093000.json').time, '09:30');
  assert.equal(describeBackupName('before-restore-20261004-093000.json').kind, 'before-restore');
  assert.equal(describeBackupName('before-reset-20261004-093000.json').kind, 'before-reset');
  assert.equal(describeBackupName('../x.json').kind, undefined);
});
