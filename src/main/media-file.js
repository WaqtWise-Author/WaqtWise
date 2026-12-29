'use strict';

// Two small helpers for the folders with the person's sounds and pictures (sound-files.js, backgrounds.js).

// Writes a file that is either complete or not there; one that is in use keeps its old contents until then.
function replaceFile(fs, file, bytes) {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, bytes);
  fs.renameSync(temp, file);
}

// For a read: a file that is gone gives null, any other problem is reported.
function goneIsNull(error) {
  if (error.code === 'ENOENT') return null;
  throw error;
}

module.exports = { replaceFile, goneIsNull };
