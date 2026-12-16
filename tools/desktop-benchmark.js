'use strict';

// node tools/desktop-benchmark.js [path-to-previous-source]
// Synthetic data only. Does not open Electron or touch a user's planner.
process.env.TZ = 'Africa/Cairo';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const current = path.resolve(__dirname, '..');
const roots = process.argv[2] ? [path.resolve(process.argv[2]), current] : [current];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'waqt-bench-'));
const now = () => new Date(2026, 11, 16, 14);
function fixture(root, i) {
  const { PlannerService } = require(path.join(root, 'src/main/service'));
  const { MemoryStore, FileStore } = require(path.join(root, 'src/main/store'));
  const core = require(path.join(root, 'src/core'));
  const s = new PlannerService({ store: new MemoryStore(), now, newId: () => 'bench' });
  s.data.tasks = Array.from({ length: 40 }, (_, n) => core.createTask({
    id: 'id' + n, title: 'Daily ' + n, durationMinutes: 25,
    start: { mode: 'fixed', time: String(5 + Math.floor(n / 3)).padStart(2, '0') + ':' + ['00','20','40'][n % 3] },
    recurrence: { frequency: 'daily', interval: 1, startDate: '2026-09-16' },
    reminders: { enabled: n % 5 === 0, offsets: [10], fullScreen: n % 10 === 0 },
  }));
  s.data.tasks[1].overrides['2026-12-16'] = { reminders: { enabled: true, offsets: [0], fullScreen: true } };
  s.freezePast();
  const file = path.join(temp, String(i), 'data.json');
  const store = new FileStore(file, { now });
  store.save(s.data);
  const start = now().getTime();
  const scans = () => [core.remindersInWindow(s.provider(), s.data.tasks, start, start + 15000, s.settings),
    core.alertsInWindow(s.provider(), s.data.tasks, start, start + 86400000, s.settings)];
  return {
    bootstrap: () => s.bootstrap(),
    day: () => s.getDay('2026-12-16'),
    scans,
    upcoming: () => s.getUpcoming(),
    statistics: () => s.getStats({ range: 'year', includePrayerTrends: false }),
    yearFree: () => s.getPrayerTrends({ range: 'year', free: true }),
    save: () => store.save(s.data),
    read: () => store.load(),
    bytes: () => fs.statSync(file).size,
  };
}
try {
  const services = roots.map(fixture);
  const results = {};
  for (const key of Object.keys(services[0])) {
    const answers = services.map(s => s[key]());
    if (key === 'bytes') { results.bytes = answers; continue; }
    if (answers.length === 2) assert.deepEqual(answers[1], answers[0], key);
    const samples = services.map(() => []);
    const count = key === 'yearFree' ? 5 : 15;
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < services.length; j++) {
        const n = (i + j) % services.length;
        const start = performance.now();
        services[n][key]();
        samples[n].push(performance.now() - start);
      }
    }
    results[key] = samples.map(a => +a.sort((x,y) => x-y)[Math.floor(count / 2)].toFixed(3));
  }
  console.log(JSON.stringify({ platform: process.platform, release: os.release(), node: process.version,
    order: roots.length === 2 ? ['previous','current'] : ['current'], medianMsExceptBytes: results }, null, 2));
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
