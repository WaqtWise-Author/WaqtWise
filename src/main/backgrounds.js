'use strict';

// The pictures for the full-screen alert, as files (1.4.0).
//
// When the person adds pictures, each one is copied into the app's data folder (backgrounds/), made smaller on the way
// (at most 2560 x 1600, saved as JPEG) with a small copy for the Settings screen. So the alert opens quickly, and the
// picture stays even if the original file is moved or deleted. Only files in that folder are ever read back, by id.
//
// The Electron and file pieces are passed in, so this can be tested without Electron.

const path = require('path');
const crypto = require('crypto');
const { IMAGE_ID } = require('../core/alert-background');
const { replaceFile, goneIsNull } = require('./media-file');

const MAX_SOURCE_BYTES = 40 * 1024 * 1024; // bigger files are skipped
const FULL_SIZE = { width: 2560, height: 1600 };
const THUMB_WIDTH = 320;
const CACHE_MAX = 3; // full pictures kept in memory (newest last)
const EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

function createBackgrounds({ dir, fs, nativeImage, newId = () => crypto.randomBytes(12).toString('hex'), log = () => {} }) {
  const fileOf = (id, thumb) => path.join(dir, `${id}${thumb ? '-thumb' : ''}.jpg`);
  // The last few full pictures read, as data: addresses (the alert redraws often with the same one, and a picture read from a slow
  // disk should not have to be read again). load() reads without blocking the app; dataUrl() is the blocking read (Settings, tests).
  const cache = new Map();
  const loading = new Map();
  function remember(id, url) {
    cache.delete(id);
    cache.set(id, url);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  }
  const toUrl = (bytes) => `data:image/jpeg;base64,${bytes.toString('base64')}`;

  function smaller(image, max) {
    const { width, height } = image.getSize();
    const scale = Math.min(1, max.width / width, (max.height || Infinity) / height);
    return scale < 1 ? image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'good' }) : image;
  }

  return {
    EXTENSIONS,

    // Copies the chosen files. Returns { images: [{ id, name }], skipped: [names] }.
    add(paths) {
      const images = [];
      const skipped = [];
      fs.mkdirSync(dir, { recursive: true });
      for (const file of Array.isArray(paths) ? paths : []) {
        const name = path.basename(String(file));
        try {
          const ext = path.extname(name).slice(1).toLowerCase();
          if (!EXTENSIONS.includes(ext) || fs.statSync(file).size > MAX_SOURCE_BYTES) { skipped.push(name); continue; }
          const image = nativeImage.createFromPath(file);
          if (!image || image.isEmpty()) { skipped.push(name); continue; }
          const id = newId();
          fs.writeFileSync(fileOf(id), smaller(image, FULL_SIZE).toJPEG(86));
          fs.writeFileSync(fileOf(id, true), smaller(image, { width: THUMB_WIDTH, height: THUMB_WIDTH }).toJPEG(80));
          images.push({ id, name: path.basename(name, path.extname(name)).slice(0, 200) });
        } catch (error) {
          log('Background picture:', error);
          skipped.push(name);
        }
      }
      return { images, skipped };
    },

    // The full picture if it is already in memory (null otherwise), without reading anything.
    cached(id) {
      const url = typeof id === 'string' ? cache.get(id) : undefined;
      if (!url) return null;
      remember(id, url);
      return url;
    },

    // Reads a full picture without blocking the app (the alert must not freeze the app's timers and tray while a slow disk
    // answers). Resolves with the data: address, or null (not valid, or the file is gone). Several callers share one read.
    load(id) {
      if (typeof id !== 'string' || !IMAGE_ID.test(id)) return Promise.resolve(null);
      const have = this.cached(id);
      if (have) return Promise.resolve(have);
      if (!loading.has(id)) {
        const read = fs.promises.readFile(fileOf(id, false))
          .then((bytes) => {
            const url = toUrl(bytes);
            remember(id, url);
            return url;
          })
          .catch(() => null)
          .finally(() => loading.delete(id));
        loading.set(id, read);
      }
      return loading.get(id);
    },

    // A picture as a data: address for the page (null when the id is not valid or the file is gone). This read blocks.
    dataUrl(id, thumb = false) {
      if (typeof id !== 'string' || !IMAGE_ID.test(id)) return null;
      if (!thumb) {
        const have = this.cached(id);
        if (have) return have;
      }
      try {
        const url = toUrl(fs.readFileSync(fileOf(id, thumb)));
        if (!thumb) remember(id, url);
        return url;
      } catch (error) {
        return null;
      }
    },

    has: (id) => typeof id === 'string' && IMAGE_ID.test(id) && fs.existsSync(fileOf(id, false)),

    // For the full backup (backup-file.js): the bytes of a picture (null when the file is gone), and a picture that comes back from a
    // backup (its small copy is made again here).
    async bytes(id) {
      if (typeof id !== 'string' || !IMAGE_ID.test(id)) return null;
      return fs.promises.readFile(fileOf(id, false)).catch(goneIsNull);
    },
    looksRight: (bytes) => !nativeImage.createFromBuffer(bytes).isEmpty(),
    restore(id, bytes) {
      if (typeof id !== 'string' || !IMAGE_ID.test(id)) return;
      fs.mkdirSync(dir, { recursive: true });
      cache.delete(id);
      replaceFile(fs, fileOf(id, true), smaller(nativeImage.createFromBuffer(bytes), { width: THUMB_WIDTH, height: THUMB_WIDTH }).toJPEG(80));
      replaceFile(fs, fileOf(id, false), bytes);
    },

    remove(id) {
      if (typeof id !== 'string' || !IMAGE_ID.test(id)) return;
      cache.delete(id);
      for (const thumb of [false, true]) {
        try { fs.unlinkSync(fileOf(id, thumb)); } catch (error) { /* already gone */ }
      }
    },

    // Look at saved backups only when there are managed pictures that the current settings no longer use.
    keepOnly(ids, retainedIds = () => new Set()) {
      let names;
      try { names = fs.readdirSync(dir); } catch (error) { return; }
      const keep = new Set(ids);
      const unused = new Set(names.map((name) => /^([a-f0-9]{16,40})(?:-thumb)?\.jpg$/.exec(name)?.[1])
        .filter((id) => id && !keep.has(id)));
      if (!unused.size) return;
      const retained = retainedIds();
      for (const id of unused) if (!retained.has(id)) this.remove(id);
    },
  };
}

module.exports = { createBackgrounds, MAX_SOURCE_BYTES, EXTENSIONS };
