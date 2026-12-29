'use strict';

// Application settings (spec 12.4): defaults and validation.
// Reminder-related settings share their names with DEFAULT_REMINDER_SETTINGS.

const { t } = require('./i18n');
const { CITIES, DEFAULT_CITY, validateCustomCity } = require('./cities');
const { isCountryCode } = require('./world');
const { PRAYERS } = require('./zones');
const { DEFAULT_REMINDER_SETTINGS } = require('./reminders');
const { DEFAULT_ALERT_BACKGROUND, validateAlertBackground, sanitizeAlertBackground } = require('./alert-background');
const { validateCustomSounds, sanitizeCustomSounds, isCustomSoundId } = require('./custom-sounds');

const METHOD_KEYS = [
  'egyptian',
  'muslimWorldLeague',
  'karachi',
  'ummAlQura',
  'dubai',
  'qatar',
  'kuwait',
  'singapore',
  'turkey',
  'tehran',
  'northAmerica',
  'moonsightingCommittee',
];

const METHOD_LABELS = {
  egyptian: 'Egyptian General Authority of Survey',
  muslimWorldLeague: 'Muslim World League',
  karachi: 'University of Islamic Sciences, Karachi',
  ummAlQura: 'Umm al-Qura University, Makkah',
  dubai: 'Dubai',
  qatar: 'Qatar',
  kuwait: 'Kuwait',
  singapore: 'Singapore',
  turkey: 'Turkey (Diyanet)',
  tehran: 'Institute of Geophysics, Tehran',
  northAmerica: 'Islamic Society of North America',
  moonsightingCommittee: 'Moonsighting Committee',
};

const THEMES = ['light', 'dark', 'system', 'sun']; // 'system': as Windows; 'sun': light from sunrise to sunset (daylight.js)
const { LOOKS } = require('./looks');
const { DEFAULT_TASK_INFO, validateTaskInfo } = require('./task-info');

// Sounds made inside the app (no sound files). The names are played by src/renderer/sounds.js.
// The charts on the Statistics screen, in the order of "Show All". Which ones are shown (and in what order) is a setting.
const STATS_CHARTS = [
  { id: 'kpi-rate', title: 'Completion Rate', about: 'Share of counted tasks that are done' },
  { id: 'kpi-done', title: 'Tasks Done', about: 'How many tasks were done, out of how many' },
  { id: 'kpi-streak', title: 'Current Streak', about: 'Days in a row with at least 70% done' },
  { id: 'kpi-time', title: 'Planned Time', about: 'Total Time of the Counted Tasks' },
  { id: 'kpi-ontime', title: 'Done on Time', about: 'Share of done tasks that were not late' },
  { id: 'bars', title: 'Done vs Planned', about: 'Bars of Done and Planned Tasks' },
  { id: 'zones', title: 'By Zone', about: 'Share done in each of the 5 zones' },
  { id: 'heat', title: 'Calendar Heat Map', about: 'Every day of the month or year as a colour' },
  { id: 'trend', title: 'Completion Trend', about: 'How the Completion Rate Moves Over Time' },
  { id: 'categories', title: 'By Category', about: 'Share Done and Planned Time per Category' },
  { id: 'late', title: 'Needs attention', about: 'Tasks not done and already past their time' },
  { id: 'lateness', title: 'Most Late Tasks', about: 'Which tasks are done late, and by how much on average' },
  { id: 'lateby', title: 'Lateness by Zone and Category', about: 'Average Delay in Each Zone and Category' },
  { id: 'latetrend', title: 'Lateness Over Time', about: 'Average delay in each day, week or month' },
  { id: 'prayertimes', title: 'Prayer Time Over Time', about: 'At what time a prayer falls, day by day' },
  { id: 'zonelength', title: 'Zone Length Over Time', about: 'How long a zone lasts, day by day, in total or as free time' },
  { id: 'routines', title: 'Routines', about: 'How steadily you keep each routine, with its streak' },
];
const STATS_CHART_IDS = STATS_CHARTS.map((c) => c.id);
// What a new person sees: how it goes, at which part of the day it slips, what to catch up with, and the month. The rest waits in Manage.
// The last two are the Prayer Times & Zones page, which shares this list.
const DEFAULT_STATS_CHARTS = ['kpi-rate', 'kpi-streak', 'kpi-ontime', 'bars', 'zones', 'late', 'heat', 'prayertimes', 'zonelength'];
const REMOVED_STATS_CHARTS = ['pomodoro']; // cards of earlier versions (1.3.0 to 1.7.3), still named in saved settings

const DONE_SOUNDS = ['chime', 'pop', 'ding', 'sparkle', 'off'];
const ALERT_SOUNDS = ['bell', 'alarm', 'rising', 'pulse', 'off'];

// ---- Full-screen reminder appearance -------------------------------------------------------------------------

const ALERT_FONTS = ['Segoe UI', 'Tahoma', 'Arial', 'Verdana', 'Georgia', 'Times New Roman'];
const ALERT_SCREENS = ['all', 'main'];
const TRAY_ICONS = ['normal', 'monochrome']; // the icon near the clock: the colored one, or a white / black one that follows the taskbar

const isColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const isBool = (v) => typeof v === 'boolean';
const intBetween = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
const oneOf = (list) => (v) => list.includes(v);

// Each entry: a check, or a group of entries. Used for validating, merging and cleaning.
const APPEARANCE_SCHEMA = {
  backgroundColor: isColor,
  textColor: isColor, // the details line and the labels
  accentColor: isColor, // the "STARTS NOW" label and the main button
  fontFamily: oneOf(ALERT_FONTS),
  alignment: oneOf(['left', 'center']),
  name: { size: intBetween(24, 160), color: isColor, bold: isBool, italic: isBool, uppercase: isBool },
  notes: { show: isBool, size: intBetween(14, 96), color: isColor, bold: isBool, italic: isBool },
  show: { time: isBool, duration: isBool, zone: isBool, category: isBool, priority: isBool },
  buttons: { snooze: isBool, open: isBool, done: isBool }, // "Got It" is always there, so the alert can always be closed
};

const DEFAULT_ALERT_APPEARANCE = {
  backgroundColor: '#0f172a',
  textColor: '#e2e8f0',
  accentColor: '#fbbf24',
  fontFamily: 'Segoe UI',
  alignment: 'center',
  name: { size: 80, color: '#ffffff', bold: true, italic: false, uppercase: false },
  notes: { show: true, size: 34, color: '#cbd5e1', bold: false, italic: false },
  show: { time: true, duration: true, zone: true, category: true, priority: true },
  buttons: { snooze: true, open: true, done: true },
};

// Ready-made looks (each one is a complete appearance).
const ALERT_PRESETS = {
  dark: { label: 'Dark', appearance: DEFAULT_ALERT_APPEARANCE },
  light: {
    label: 'Light',
    appearance: {
      ...DEFAULT_ALERT_APPEARANCE,
      backgroundColor: '#ffffff', textColor: '#1f2937', accentColor: '#2563eb',
      name: { ...DEFAULT_ALERT_APPEARANCE.name, color: '#111827' },
      notes: { ...DEFAULT_ALERT_APPEARANCE.notes, color: '#374151' },
    },
  },
  highContrast: {
    label: 'High Contrast',
    appearance: {
      ...DEFAULT_ALERT_APPEARANCE,
      backgroundColor: '#000000', textColor: '#ffffff', accentColor: '#ffff00',
      name: { size: 96, color: '#ffff00', bold: true, italic: false, uppercase: true },
      notes: { ...DEFAULT_ALERT_APPEARANCE.notes, size: 40, color: '#ffffff' },
    },
  },
  red: {
    label: 'Red Alert',
    appearance: {
      ...DEFAULT_ALERT_APPEARANCE,
      backgroundColor: '#7f1d1d', textColor: '#fee2e2', accentColor: '#fde047',
      name: { ...DEFAULT_ALERT_APPEARANCE.name, size: 88, color: '#ffffff' },
      notes: { ...DEFAULT_ALERT_APPEARANCE.notes, color: '#fecaca' },
    },
  },
  calm: {
    label: 'Calm Green',
    appearance: {
      ...DEFAULT_ALERT_APPEARANCE,
      backgroundColor: '#064e3b', textColor: '#d1fae5', accentColor: '#fcd34d',
      name: { ...DEFAULT_ALERT_APPEARANCE.name, color: '#ecfdf5' },
      notes: { ...DEFAULT_ALERT_APPEARANCE.notes, color: '#a7f3d0' },
    },
  },
};

// Friendly messages for anything in a (possibly partial) appearance that is not valid.
function validateAppearance(value, schema = APPEARANCE_SCHEMA, label = 'Appearance') {
  const errors = [];
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [`${label} is not valid`];
  for (const key of Object.keys(value)) {
    const rule = schema[key];
    if (rule === undefined) {
      errors.push(`${label}: unknown option "${key}"`);
    } else if (typeof rule === 'function') {
      if (!rule(value[key])) errors.push(`${label}: "${key}" is not a valid value`);
    } else {
      errors.push(...validateAppearance(value[key], rule, `${label} ${key}`));
    }
  }
  return errors;
}

// current + patch, one level at a time (only the fields in the patch change).
function mergeAppearance(current, patch) {
  const out = JSON.parse(JSON.stringify(current));
  for (const key of Object.keys(patch)) {
    if (patch[key] !== null && typeof patch[key] === 'object') out[key] = mergeAppearance(out[key] || {}, patch[key]);
    else out[key] = patch[key];
  }
  return out;
}

// Keep only valid values; use the default for everything else.
function sanitizeAppearance(raw, schema = APPEARANCE_SCHEMA, defaults = DEFAULT_ALERT_APPEARANCE) {
  const out = {};
  for (const key of Object.keys(schema)) {
    const rule = schema[key];
    const candidate = raw && typeof raw === 'object' ? raw[key] : undefined;
    if (typeof rule === 'function') out[key] = candidate !== undefined && rule(candidate) ? candidate : defaults[key];
    else out[key] = sanitizeAppearance(candidate, rule, defaults[key]);
  }
  return out;
}

const DEFAULT_SETTINGS = {
  ...DEFAULT_REMINDER_SETTINGS,
  // Prayer times
  cityName: DEFAULT_CITY,
  useCustomCity: false, // true: use customCity below instead of the list
  customCity: null, // { name, latitude, longitude, timeZone }
  countryCode: 'EG', // ISO code of the country of the city (null: a city typed in by hand); Egypt uses the built-in list
  method: 'egyptian',
  adjustments: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  hijriAdjustment: 0, // -1, 0 or +1 day
  // Application
  startWithWindows: false,
  autoUpdateCheck: false, // ask GitHub once a day for a newer version; off: only when the person presses the button
  showBackgroundMessage: true, // the "still running in the background" message on first close
  backgroundMessageShown: false,
  welcomeShown: false, // the first-run "choose your city" screen
  theme: 'system', // light or dark: one of THEMES
  look: 'breeze', // the theme of the app: one of LOOKS (looks.js)
  trayIcon: 'normal', // 'normal' (colored) or 'monochrome' (white on a dark taskbar, black on a light one)
  language: 'en', // 'en' English or 'ar' Arabic (right to left)
  workingDays: [0, 1, 2, 3, 4], // Sunday - Thursday
  weekStart: 0, // first day of the week: 6 Saturday, 0 Sunday or 1 Monday
  // Full-screen reminder at the exact start time
  alertOwnLook: false, // a ready-made look was chosen for the full-screen reminder: no theme draws it, even if its colors are the plain ones
  fullScreenAlerts: true, // master switch; each task still has its own switch
  fullScreenDefaultForNewTasks: false,
  alertScreens: 'all', // 'all' screens, or only the 'main' one
  alertSound: 'bell', // played when a full-screen alert appears: one of ALERT_SOUNDS, or the id of one of customSounds (1.7.0)
  customSounds: [], // sounds the person added: [{ id, name }] (1.7.0), see custom-sounds.js; each task can choose its own
  alertSoundVolume: 70, // 0-100
  alertSoundRepeat: false, // keep repeating until a button is pressed
  alertSoundStopMinutes: 0, // 1-10: the sound stops by itself after that many minutes (the alert stays); 0 = until a button is pressed
  // Sound when a task is marked done
  doneSound: 'chime',
  doneSoundVolume: 60, // 0-100
  alertAppearance: DEFAULT_ALERT_APPEARANCE,
  alertBackground: DEFAULT_ALERT_BACKGROUND, // a solid color or pictures (1.4.0), see alert-background.js
  // Statistics screen: the charts that are shown, in order (see STATS_CHARTS)
  statsCharts: DEFAULT_STATS_CHARTS.slice(),
  statsShort: true, // settings saved before 1.13.0 do not have it: see shortStatsCharts
  // A done task counts as late when it was ticked this many minutes after its start time (default 1 hour)
  lateAfterMinutes: 60,
  // What each task row in the Daily View shows (see TASK_INFO in task-info.js)
  taskInfo: { ...DEFAULT_TASK_INFO },
  // Daily View: empty zones, and zones that are over and fully done, are shown as one line (click to open)
  collapseZones: true,
  // Scroll bars: hidden unless switched on (scrolling itself always works)
  showPageScrollbar: false, // the main window
  showListScrollbars: false, // the windows, menus and lists inside the app
};

function isWholeNumber(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max;
}

// Checks a (possibly partial) settings object. Returns a list of friendly messages.
function validateSettings(settings) {
  const errors = [];
  const s = settings;
  for (const key of Object.keys(s)) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) errors.push(t('Unknown request.'));
  }
  if ('cityName' in s && !CITIES.some((c) => c.name === s.cityName)) errors.push(t('Please choose a city from the list'));
  if ('countryCode' in s && s.countryCode !== null && !isCountryCode(s.countryCode)) errors.push(t('Please choose a country from the list'));
  if ('customCity' in s && s.customCity !== null) errors.push(...validateCustomCity(s.customCity));
  if ('method' in s && !METHOD_KEYS.includes(s.method)) errors.push(t('Please choose a calculation method from the list'));
  if ('adjustments' in s) {
    for (const prayer of PRAYERS) {
      if (s.adjustments && prayer in s.adjustments && !isWholeNumber(s.adjustments[prayer], -120, 120)) {
        errors.push(t('The {prayer} adjustment must be a whole number of minutes between -120 and 120', { prayer: t(prayer[0].toUpperCase() + prayer.slice(1)) }));
      }
    }
  }
  if ('hijriAdjustment' in s && ![-1, 0, 1].includes(s.hijriAdjustment)) errors.push(t('Hijri adjustment must be -1, 0 or +1'));
  if ('language' in s && !['en', 'ar'].includes(s.language)) errors.push(t('Choose English or Arabic'));
  if ('theme' in s && !THEMES.includes(s.theme)) errors.push(t('Theme must be Light, Dark, Follow Windows or Automatic'));
  if ('look' in s && !LOOKS.includes(s.look)) errors.push(t('Choose one of the themes in the list'));
  if ('defaultReminderOffsetMinutes' in s && !isWholeNumber(s.defaultReminderOffsetMinutes, 0, 10080)) {
    errors.push(t('Default reminder time must be a whole number of minutes (0 or more)'));
  }
  if ('snoozeMinutes' in s && !isWholeNumber(s.snoozeMinutes, 1, 1440)) {
    errors.push(t('Snooze time must be a whole number of minutes (1 or more)'));
  }
  if ('workingDays' in s) {
    if (!Array.isArray(s.workingDays) || s.workingDays.length === 0 || !s.workingDays.every((d) => isWholeNumber(d, 0, 6))) {
      errors.push(t('Choose at least one working day'));
    }
  }
  if ('doneSound' in s && !DONE_SOUNDS.includes(s.doneSound)) errors.push(t('Choose one of the sounds in the list'));
  if ('alertSound' in s && !ALERT_SOUNDS.includes(s.alertSound) && !isCustomSoundId(s.alertSound)) errors.push(t('Choose one of the sounds in the list'));
  if ('customSounds' in s) errors.push(...validateCustomSounds(s.customSounds));
  if ('alertSoundStopMinutes' in s && !(Number.isInteger(s.alertSoundStopMinutes) && s.alertSoundStopMinutes >= 0 && s.alertSoundStopMinutes <= 10)) {
    errors.push(t('The sound can stop after 1 to 10 minutes, or keep going until a button is pressed'));
  }
  for (const key of ['doneSoundVolume', 'alertSoundVolume']) {
    if (key in s && !isWholeNumber(s[key], 0, 100)) errors.push(t('Volume must be a whole number from 0 to 100'));
  }
  if ('statsCharts' in s) {
    const list = s.statsCharts;
    if (!Array.isArray(list) || !list.every((id) => STATS_CHART_IDS.includes(id)) || new Set(list).size !== list.length) {
      errors.push(t('Choose charts from the list, each one only once'));
    }
  }
  if ('lateAfterMinutes' in s && !isWholeNumber(s.lateAfterMinutes, 0, 10080)) {
    errors.push(t('The time after which a task counts as late must be a whole number of minutes between 0 and 10080 (7 days)'));
  }
  if ('weekStart' in s && ![6, 0, 1].includes(s.weekStart)) errors.push(t('Choose Saturday, Sunday or Monday as the first day of the week'));
  if ('taskInfo' in s) errors.push(...validateTaskInfo(s.taskInfo));
  if ('alertScreens' in s && !ALERT_SCREENS.includes(s.alertScreens)) errors.push(t('Choose all screens or the main screen'));
  if ('trayIcon' in s && !TRAY_ICONS.includes(s.trayIcon)) errors.push(t('Choose the normal or the monochrome tray icon'));
  if ('alertAppearance' in s) errors.push(...validateAppearance(s.alertAppearance));
  if ('alertBackground' in s) errors.push(...validateAlertBackground(s.alertBackground));
  for (const key of ['notificationsEnabled', 'soundEnabled', 'zoneStartNotifications', 'startWithWindows', 'autoUpdateCheck', 'showBackgroundMessage', 'backgroundMessageShown', 'welcomeShown', 'alertOwnLook', 'fullScreenAlerts', 'fullScreenDefaultForNewTasks', 'alertSoundRepeat', 'useCustomCity', 'collapseZones', 'showPageScrollbar', 'showListScrollbars', 'statsShort']) {
    if (key in s && typeof s[key] !== 'boolean') errors.push(`${key} must be on or off`);
  }
  return errors;
}

// Merge a partial update into settings (adjustments merge per prayer). Throws on invalid input.
function mergeSettings(current, patch) {
  const errors = validateSettings(patch);
  if (errors.length) throw new Error(errors.join('; '));
  const merged = { ...current, ...patch };
  if (patch.customCity) merged.customCity = { ...patch.customCity, name: patch.customCity.name.trim(), timeZone: patch.customCity.timeZone.trim() };
  if (merged.useCustomCity && !merged.customCity) throw new Error(t('Enter the city name, latitude, longitude and time zone first'));
  merged.adjustments = { ...current.adjustments, ...(patch.adjustments || {}) };
  merged.taskInfo = { ...current.taskInfo, ...(patch.taskInfo || {}) };
  if (patch.workingDays) merged.workingDays = Array.from(new Set(patch.workingDays)).sort((a, b) => a - b);
  if (patch.alertAppearance) merged.alertAppearance = mergeAppearance(current.alertAppearance, patch.alertAppearance);
  if (patch.alertBackground) merged.alertBackground = sanitizeAlertBackground({ ...current.alertBackground, ...patch.alertBackground });
  return merged;
}

// Until 1.12.0 every chart was shown to everyone. A list that nobody touched since then becomes the short one, once; a list that was
// changed stays, and so do the charts of the Prayer Times & Zones page.
function shortStatsCharts(list) {
  const onPrayers = (id) => id === 'prayertimes' || id === 'zonelength';
  const all = STATS_CHART_IDS.filter((id) => !onPrayers(id));
  const same = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
  const untouched = same(list.filter((id) => !onPrayers(id)), all) || same(list, all.filter((id) => id !== 'routines')); // the first versions had no routines
  return untouched ? DEFAULT_STATS_CHARTS.filter((id) => !onPrayers(id)).concat(list.filter(onPrayers)) : list;
}

// For loading saved or imported data: keep only known, valid values; fill the rest with defaults.
function sanitizeSettings(raw) {
  const clean = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  if (!raw || typeof raw !== 'object') return clean;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (!(key in raw)) continue;
    if (key === 'alertAppearance') {
      clean.alertAppearance = sanitizeAppearance(raw.alertAppearance);
      continue;
    }
    if (key === 'alertBackground') {
      clean.alertBackground = sanitizeAlertBackground(raw.alertBackground);
      continue;
    }
    if (key === 'customSounds') {
      clean.customSounds = sanitizeCustomSounds(raw.customSounds);
      continue;
    }
    if (key === 'statsCharts' && Array.isArray(raw.statsCharts)) {
      // Without this a removed card would make the whole choice invalid, and the person's cards and their order would be reset.
      const kept = raw.statsCharts.filter((id) => !REMOVED_STATS_CHARTS.includes(id));
      if (validateSettings({ statsCharts: kept }).length === 0) clean.statsCharts = raw.statsShort === true ? kept : shortStatsCharts(kept);
      continue;
    }
    const candidate = key === 'adjustments' ? { adjustments: { ...clean.adjustments, ...raw.adjustments } }
      : key === 'taskInfo' ? { taskInfo: { ...clean.taskInfo, ...(raw.taskInfo && typeof raw.taskInfo === 'object' && !Array.isArray(raw.taskInfo) ? raw.taskInfo : {}) } }
        : { [key]: raw[key] };
    if (validateSettings(candidate).length === 0) {
      if (key === 'adjustments') clean.adjustments = candidate.adjustments;
      else if (key === 'taskInfo') clean.taskInfo = candidate.taskInfo;
      else clean[key] = raw[key];
    }
  }
  if (isCustomSoundId(clean.alertSound) && !clean.customSounds.some((x) => x.id === clean.alertSound)) clean.alertSound = DEFAULT_SETTINGS.alertSound;
  if (clean.useCustomCity && !clean.customCity) clean.useCustomCity = false;
  // Before 1.0.0 a custom city was always typed by hand; Egypt's list never uses one.
  if (clean.useCustomCity && clean.countryCode === 'EG' && !('countryCode' in raw)) clean.countryCode = null;
  return clean;
}

module.exports = {
  ALERT_FONTS,
  ALERT_SCREENS,
  TRAY_ICONS,
  ALERT_PRESETS,
  DEFAULT_ALERT_APPEARANCE,
  validateAppearance,
  mergeAppearance,
  sanitizeAppearance,
  METHOD_KEYS,
  METHOD_LABELS,
  THEMES,
  LOOKS,
  DONE_SOUNDS,
  ALERT_SOUNDS,
  STATS_CHARTS,
  STATS_CHART_IDS,
  DEFAULT_STATS_CHARTS,
  DEFAULT_SETTINGS,
  validateSettings,
  mergeSettings,
  sanitizeSettings,
};
