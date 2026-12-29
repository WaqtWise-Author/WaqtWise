'use strict';

// A small zip writer and reader for the full backup file (see backup-file.js). It knows what a backup needs and no more: files up to 4 GB,
// stored or compressed the usual way. A backup that a person opened and zipped again by hand is read too.

const zlib = require('zlib');
const { promisify } = require('util');

const deflate = promisify(zlib.deflateRaw);
const inflate = promisify(zlib.inflateRaw);

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8_NAMES = 0x0800;
const ENCRYPTED = 0x0001;
const MAX_LIST_BYTES = 4 * 1024 * 1024; // the list of files at the end of the zip
const MAX_NAMES = 5000;

function dosTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

// The part that the header of a file and its line in the list have in common.
function description({ flags, method, stamp, crc, packed, size, name }) {
  const out = Buffer.alloc(26);
  out.writeUInt16LE(20, 0); // version needed: 2.0
  out.writeUInt16LE(flags, 2);
  out.writeUInt16LE(method, 4);
  out.writeUInt16LE(stamp.time, 6);
  out.writeUInt16LE(stamp.date, 8);
  out.writeUInt32LE(crc, 10);
  out.writeUInt32LE(packed, 14);
  out.writeUInt32LE(size, 18);
  out.writeUInt16LE(name.length, 22);
  return out;
}

// Writes `file` from entries, one after another, so only one file is in memory at a time.
// entries: [{ name, compress, read: async () => Buffer | null }]; one that gives null is left out. Returns the names that were written.
async function writeZip(fs, file, entries, now = new Date()) {
  const stamp = dosTime(now);
  const handle = await fs.promises.open(file, 'w');
  try {
    const list = [];
    const names = [];
    let at = 0;
    const put = async (bytes) => {
      await handle.writeFile(bytes); // (goes on from where the last one ended)
      at += bytes.length;
    };
    for (const entry of entries) {
      const bytes = await entry.read();
      if (!bytes) continue;
      const name = Buffer.from(entry.name, 'utf8');
      const packed = entry.compress ? await deflate(bytes) : bytes;
      const about = description({ flags: UTF8_NAMES, method: entry.compress ? 8 : 0, stamp, crc: zlib.crc32(bytes), packed: packed.length, size: bytes.length, name });
      const start = at;
      const head = Buffer.alloc(4);
      head.writeUInt32LE(LOCAL);
      await put(Buffer.concat([head, about, name]));
      await put(packed);
      const line = Buffer.alloc(6);
      line.writeUInt32LE(CENTRAL, 0);
      line.writeUInt16LE(20, 4);
      const rest = Buffer.alloc(14);
      rest.writeUInt32LE(start, 10);
      list.push(line, about, rest, name);
      names.push(entry.name);
    }
    const lines = Buffer.concat(list);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(END, 0);
    end.writeUInt16LE(names.length, 8);
    end.writeUInt16LE(names.length, 10);
    end.writeUInt32LE(lines.length, 12);
    end.writeUInt32LE(at, 16);
    await put(lines);
    await put(end);
    await handle.sync();
    return names;
  } finally {
    await handle.close();
  }
}

const damaged = () => new Error('damaged zip');

async function readAt(handle, position, length) {
  const out = Buffer.alloc(length);
  let got = 0;
  while (got < length) {
    const { bytesRead } = await handle.read(out, got, length - got, position + got);
    if (bytesRead === 0) throw damaged();
    got += bytesRead;
  }
  return out;
}

// Opens a zip. Returns { names: [text], read(name, maxBytes) → Buffer, close() }. Anything that is not as it should be throws.
async function openZip(fs, file) {
  const handle = await fs.promises.open(file, 'r');
  try {
    const { size: total } = await handle.stat();
    const tail = await readAt(handle, Math.max(0, total - 65557), Math.min(total, 65557)); // the end line, and a comment after it
    let at = tail.length - 22;
    while (at >= 0 && tail.readUInt32LE(at) !== END) at -= 1;
    if (at < 0) throw damaged();
    const count = tail.readUInt16LE(at + 10);
    const listSize = tail.readUInt32LE(at + 12);
    const listStart = tail.readUInt32LE(at + 16);
    if (count > MAX_NAMES || listSize > MAX_LIST_BYTES || listStart + listSize > total) throw damaged();
    const lines = await readAt(handle, listStart, listSize);
    const entries = new Map();
    let p = 0;
    for (let i = 0; i < count; i += 1) {
      if (p + 46 > lines.length || lines.readUInt32LE(p) !== CENTRAL) throw damaged();
      const nameLength = lines.readUInt16LE(p + 28);
      const entry = {
        flags: lines.readUInt16LE(p + 8), method: lines.readUInt16LE(p + 10), crc: lines.readUInt32LE(p + 16),
        packed: lines.readUInt32LE(p + 20), size: lines.readUInt32LE(p + 24), start: lines.readUInt32LE(p + 42),
      };
      const name = lines.toString('utf8', p + 46, p + 46 + nameLength).replace(/\\/g, '/');
      if (!entries.has(name)) entries.set(name, entry);
      p += 46 + nameLength + lines.readUInt16LE(p + 30) + lines.readUInt16LE(p + 32);
    }
    return {
      names: [...entries.keys()],
      async read(name, maxBytes) {
        const entry = entries.get(name);
        if (!entry || entry.flags & ENCRYPTED || entry.size > maxBytes || entry.packed > maxBytes + 65536) throw damaged();
        const head = await readAt(handle, entry.start, 30);
        if (head.readUInt32LE(0) !== LOCAL) throw damaged();
        const packed = await readAt(handle, entry.start + 30 + head.readUInt16LE(26) + head.readUInt16LE(28), entry.packed);
        let bytes;
        if (entry.method === 0) bytes = packed;
        else if (entry.method === 8) bytes = await inflate(packed, { maxOutputLength: Math.max(1, entry.size) });
        else throw damaged();
        if (bytes.length !== entry.size || zlib.crc32(bytes) !== entry.crc) throw damaged();
        return bytes;
      },
      close: () => handle.close(),
    };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

module.exports = { writeZip, openZip };
