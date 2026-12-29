'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { writeZip, openZip } = require('../src/main/zip');

function place(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const entry = (name, text, compress = false) => ({ name, compress, read: async () => (text === null ? null : Buffer.from(text)) });

test('zip: what is written is read back; a file that is gone is left out', async (t) => {
  const file = path.join(place(t), 'a.zip');
  const long = 'the same words again '.repeat(5000);
  assert.deepEqual(await writeZip(fs, file, [entry('data.json', long, true), entry('sounds/a.snd', 'raw'), entry('gone', null), entry('empty', '', true)]), ['data.json', 'sounds/a.snd', 'empty']);
  assert.ok(fs.statSync(file).size < 5000, 'the text is compressed');
  const zip = await openZip(fs, file);
  assert.deepEqual(zip.names, ['data.json', 'sounds/a.snd', 'empty']);
  assert.equal((await zip.read('data.json', 1e6)).toString(), long);
  assert.equal((await zip.read('sounds/a.snd', 100)).toString(), 'raw');
  assert.equal((await zip.read('empty', 100)).length, 0);
  await assert.rejects(() => zip.read('data.json', 100), /damaged/, 'bigger than it may be');
  await assert.rejects(() => zip.read('nothing', 100), /damaged/);
  await zip.close();
});

test('zip: a file that is cut off, changed or not a zip is refused', async (t) => {
  const dir = place(t);
  const file = path.join(dir, 'a.zip');
  await writeZip(fs, file, [entry('data.json', 'hello hello hello', true), entry('b', 'plain')]);
  const good = fs.readFileSync(file);
  for (const bad of [good.subarray(0, good.length - 30), good.subarray(20), Buffer.from('PK'), Buffer.alloc(0)]) {
    fs.writeFileSync(file, bad);
    await assert.rejects(async () => {
      const zip = await openZip(fs, file);
      try { await zip.read('data.json', 1e6); } finally { await zip.close(); }
    });
  }
  const changed = Buffer.from(good);
  changed[good.indexOf('plain')] ^= 1;
  fs.writeFileSync(file, changed);
  const zip = await openZip(fs, file);
  await assert.rejects(() => zip.read('b', 100), /damaged/);
  await zip.close();
});

// Other programs must be able to open the backup, and a backup they zipped again must be read (their files look a little different).
const hasPython = (() => { try { execFileSync('python3', ['--version'], { stdio: 'ignore' }); return true; } catch (error) { return false; } })();
test('zip: other programs read it, and theirs is read here', { skip: !hasPython && 'python3 is not here' }, async (t) => {
  const dir = place(t);
  const ours = path.join(dir, 'ours.zip');
  const theirs = path.join(dir, 'theirs.zip');
  await writeZip(fs, ours, [entry('data.json', '{"a":1}', true), entry('pictures/x.jpg', 'xyz')]);
  const out = execFileSync('python3', ['-c', `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
print(z.read('data.json').decode(), z.read('pictures/x.jpg').decode())
class Pipe:
    def __init__(self, f): self.f = f
    def write(self, b): return self.f.write(b)
    def flush(self): self.f.flush()
with open(sys.argv[2], 'wb') as f:
    w = zipfile.ZipFile(Pipe(f), 'w', zipfile.ZIP_DEFLATED)
    w.writestr('my backup/data.json', '{"a":2}' * 100); w.close()
`, ours, theirs]).toString().trim();
  assert.equal(out, '{"a":1} xyz');
  const zip = await openZip(fs, theirs);
  assert.equal((await zip.read('my backup/data.json', 1e4)).toString(), '{"a":2}'.repeat(100));
  await zip.close();
});
