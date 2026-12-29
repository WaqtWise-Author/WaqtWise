'use strict';

// Export and import.
// These methods are added to PlannerService (see ../service.js); `this` is the service.

const core = require('../../core');

const {
  buildExport, parseImport, formatKeyShort, momentText,
} = core;
const { copy } = require('./util');
const { t } = require('../../core/i18n');

class DataTransferMethods {
  // ---- export / import --------------------------------------------------------------------------------------------

  exportData() {
    return buildExport(this.data, this.now());
  }

  // Replaces everything with the contents of a backup. media: the sounds and pictures that came with it, already in the app's folders
  // ({ sounds: Set of ids, pictures: Set of ids }), or null for an older backup, which has none in it.
  importData(input, media = null) {
    const parsed = parseImport(input);
    this.requireSafetyBackup('before-import');
    const { data, warnings, hasHistory } = parsed;
    // A setting that did not exist yet when the file was made stays as it is here.
    for (const name of ['startWithWindows', 'autoUpdateCheck']) if (!parsed.hasSetting(name)) data.settings[name] = this.data.settings[name];
    if (media) {
      this.keepMedia(data.settings, (id) => media.sounds.has(id), (id) => media.pictures.has(id));
    } else {
      // An older backup only names its sounds, so the ones on this computer are not lost to it.
      data.settings.customSounds = this.data.settings.customSounds;
      this.keepMedia(data.settings, () => true, (id) => this.hasPicture(id));
    }
    // A file with saved statistics replaces the ones on this computer (they belong to the imported tasks); an older file keeps them.
    return this.replaceData(data, warnings, () => (hasHistory ? data.statsHistory : this.history()));
  }

  // ---- backup copies kept by the app ----------------------------------------------------------------------------------

  // The saved copies the user can go back to: [{ id, kind: 'daily'|'before-import'|'before-restore'|'before-reset'|'before-damage', date, time, when, tasks }].
  // when: the date (and time) as text.
  listBackups() {
    const list = this.store.listBackups ? this.store.listBackups() : [];
    return list.map((b) => ({ ...b, when: b.time ? momentText(new Date(`${b.date}T${b.time}:00`)) : formatKeyShort(b.date) }));
  }

  // Replaces everything with a saved copy. The current data is saved first, so this can be undone too. The files of the sounds and
  // pictures a copy points to are kept in the app's folders as long as the copy itself.
  restoreBackup({ id }) {
    const { data, warnings } = this.store.readBackup(id);
    this.requireSafetyBackup('before-restore');
    this.keepMedia(data.settings, (sound) => this.hasSound(sound), (picture) => this.hasPicture(picture));
    // The saved statistics of this computer know more days than the copy, so they stay. But a copy from the other side of an erased
    // history brings its own: that is how the erased statistics come back.
    return this.replaceData(data, warnings, () => (data.statsHistory.since === this.history().since ? this.history() : data.statsHistory));
  }

  deleteBackup({ id }) {
    this.store.deleteBackup(id);
    return { ok: true };
  }

  // ---- shared -----------------------------------------------------------------------------------------------------------

  hasSound(id) {
    return this.mediaFiles ? this.mediaFiles.hasSound(id) : this.data.settings.customSounds.some((x) => x.id === id);
  }

  hasPicture(id) {
    return this.mediaFiles ? this.mediaFiles.hasPicture(id) : true;
  }

  // Leaves out of the settings the sounds and pictures whose files are not here.
  keepMedia(settings, hasSound, hasPicture) {
    settings.customSounds = settings.customSounds.filter((x) => hasSound(x.id));
    if (settings.alertSound.length >= 16 && !settings.customSounds.some((x) => x.id === settings.alertSound)) settings.alertSound = 'bell';
    const images = settings.alertBackground.images.filter((x) => hasPicture(x.id));
    const { fixedId } = settings.alertBackground;
    settings.alertBackground = { ...settings.alertBackground, images, fixedId: images.some((x) => x.id === fixedId) ? fixedId : images[0]?.id || '' };
  }

  // What has already rung on this computer is kept: a restore must not make today's reminders ring again.
  replaceData(data, warnings, history) {
    this.freezePast();
    this.data = { ...data, reminderState: this.data.reminderState, routineState: this.data.routineState, statsHistory: history() };
    this.providerCache = null;
    this.applyLanguage();
    try {
      this.persist();
    } finally {
      this.onSettingsChanged(copy(this.data.settings));
      this.onDataChanged();
    }
    return { ok: true, tasks: data.tasks.length, categories: data.categories.length, warnings };
  }

  requireSafetyBackup(kind) {
    if (!this.store.backupNow(kind, this.data)) {
      throw new Error(t('The safety backup could not be saved. Your data was not replaced.'));
    }
  }
}

module.exports = { DataTransferMethods };
