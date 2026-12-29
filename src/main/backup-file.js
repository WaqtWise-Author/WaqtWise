'use strict';

// The full backup: one zip file with everything (1.10.0).
//
//   data.json             the planner's data and settings (the same text as the older .json backups)
//   sounds/<id>.snd       the sounds the person added
//   pictures/<id>.jpg     the pictures behind the full-screen reminder
//
// An older .json backup is still read; it has no sounds and no pictures in it.
// Files are looked up only by the ids in data.json, so nothing else in a zip is ever written to the disk.

const path = require('path');
const { t } = require('../core/i18n');
const { parseImport } = require('../core/data');
const { momentText } = require('../core/time');
const { MAX_BACKUP_BYTES } = require('../core/limits');
const { writeZip, openZip } = require('./zip');
const { MAX_SOURCE_BYTES: MAX_SOUND_BYTES } = require('./sound-files');
const { MAX_SOURCE_BYTES: MAX_PICTURE_BYTES } = require('./backgrounds');

const DATA_NAME = 'data.json';

function createBackupFiles({ fs, soundFiles, backgrounds }) {
  // The two kinds of files that travel with the data.
  const kinds = [
    { key: 'sounds', list: (settings) => settings.customSounds, name: (id) => `sounds/${id}.snd`, files: soundFiles, max: MAX_SOUND_BYTES },
    { key: 'pictures', list: (settings) => settings.alertBackground.images, name: (id) => `pictures/${id}.jpg`, files: backgrounds, max: MAX_PICTURE_BYTES },
  ];

  // Writes the backup next to its place first, so a full disk never leaves half a backup under the chosen name.
  // Returns { sounds, pictures, missing }: how many files are in it, and how many could not be found.
  async function save(file, data) {
    const text = Buffer.from(JSON.stringify(data), 'utf8');
    if (text.length > MAX_BACKUP_BYTES) throw new Error(t('Your data is too big for a backup file. No file was written.'));
    const entries = [{ name: DATA_NAME, compress: true, read: async () => text }];
    for (const kind of kinds) for (const { id } of kind.list(data.settings)) entries.push({ name: kind.name(id), read: () => kind.files.bytes(id) });
    const temp = `${file}.tmp`;
    try {
      const written = new Set(await writeZip(fs, temp, entries));
      await fs.promises.rename(temp, file);
      const count = (kind) => kind.list(data.settings).filter(({ id }) => written.has(kind.name(id))).length;
      return { sounds: count(kinds[0]), pictures: count(kinds[1]), missing: entries.length - written.size };
    } catch (error) {
      await fs.promises.rm(temp, { force: true }).catch(() => {});
      throw error;
    }
  }

  // Reads and checks the whole file: a damaged one throws before anything is changed. `take(kind, id, bytes)` gets each sound and picture.
  // Returns { text, parsed, sounds: Set of ids, pictures: Set of ids, full } (full: false for an older .json backup).
  async function read(file, take) {
    const start = await fs.promises.open(file, 'r');
    let isZip;
    let size;
    try {
      const first = Buffer.alloc(2);
      await start.read(first, 0, 2, 0);
      isZip = first.toString('latin1') === 'PK';
      ({ size } = await start.stat());
    } finally {
      await start.close();
    }
    if (!isZip) {
      if (size > MAX_BACKUP_BYTES) throw new Error(t('This file is too big to be a WaqtWise backup.'));
      const text = await fs.promises.readFile(file, 'utf8');
      return { text, parsed: parseImport(text), sounds: new Set(), pictures: new Set(), full: false };
    }
    let zip;
    try {
      zip = await openZip(fs, file);
    } catch (error) {
      throw new Error(t('This backup file is damaged or incomplete. Nothing was changed.'));
    }
    try {
      // A backup that was unpacked and zipped again can have everything inside one folder.
      const dataName = zip.names.filter((name) => name === DATA_NAME || /^[^/]+\/data\.json$/.test(name)).sort((a, b) => a.length - b.length)[0];
      if (!dataName) throw new Error(t('This file is not a WaqtWise backup.'));
      const folder = dataName.slice(0, -DATA_NAME.length);
      const names = new Set(zip.names);
      const part = async (name, max, check = () => true) => {
        try {
          const bytes = await zip.read(name, max);
          if (check(bytes)) return bytes;
        } catch (error) { /* told below */ }
        throw new Error(t('This backup file is damaged or incomplete. Nothing was changed.'));
      };
      const text = (await part(dataName, MAX_BACKUP_BYTES)).toString('utf8');
      const parsed = parseImport(text);
      const found = { text, parsed, full: true };
      for (const kind of kinds) {
        found[kind.key] = new Set();
        for (const { id } of kind.list(parsed.data.settings)) {
          const name = folder + kind.name(id);
          if (!names.has(name)) continue; // it was already gone when the backup was made
          const bytes = await part(name, kind.max, kind.files.looksRight);
          if (take) take(kind.key, id, bytes);
          found[kind.key].add(id);
        }
      }
      return found;
    } finally {
      await zip.close();
    }
  }

  return {
    save,

    // What is in the file, for the question before it is restored. Everything in it is checked; nothing is changed.
    async look(file) {
      const { parsed, sounds, pictures, full } = await read(file);
      const { data, exportedAt } = parsed;
      return { name: path.basename(file), when: exportedAt ? momentText(new Date(exportedAt)) : '', tasks: data.tasks.length, freeTasks: data.freeTasks.length, routines: data.routines.length, sounds: sounds.size, pictures: pictures.size, full };
    },

    // Puts the sounds and pictures in the app's folders and returns what service.importData needs. The data in use does not point to
    // them yet, so if something fails here nothing has changed for the person (the files are cleaned up later).
    async unpack(file) {
      const { text, sounds, pictures, full } = await read(file, (key, id, bytes) => kinds.find((kind) => kind.key === key).files.restore(id, bytes));
      return { text, media: full ? { sounds, pictures } : null };
    },
  };
}

module.exports = { createBackupFiles };
