'use strict';

// Small, dependency-free time helpers. All dates are local-time JavaScript Dates.
// A "date key" is a plain calendar date string like "2026-10-04".

const { t, monthShort } = require('./i18n');

const MS_PER_MINUTE = 60000;

function pad(n) {
  return String(n).padStart(2, '0');
}

function dateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) throw new Error(`Invalid date key: ${key}`);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

// ---- Calendar-date arithmetic on date keys (uses UTC maths, so DST never interferes) ----

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function makeKey(y, m, d) {
  return `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
}

function splitKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) throw new Error(`Invalid date key: ${key}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

// Whole days since 1970-01-01 for a calendar date.
// The same few thousand dates are converted again and again (every scan of every task), so the answers are remembered.
const MEMO_LIMIT = 50000;
const dayNumberMemo = new Map();
const keyMemo = new Map();

function keyToDayNumber(key) {
  const known = dayNumberMemo.get(key);
  if (known !== undefined) return known;
  const { y, m, d } = splitKey(key); // throws for a bad key, which is then not remembered
  const value = Math.round(Date.UTC(y, m - 1, d) / 86400000);
  if (dayNumberMemo.size >= MEMO_LIMIT) dayNumberMemo.clear();
  dayNumberMemo.set(key, value);
  return value;
}

function dayNumberToKey(n) {
  const known = keyMemo.get(n);
  if (known !== undefined) return known;
  const date = new Date(n * 86400000);
  const value = makeKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  if (keyMemo.size >= MEMO_LIMIT) keyMemo.clear();
  keyMemo.set(n, value);
  return value;
}

function isValidKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return dayNumberToKey(keyToDayNumber(key)) === key;
}

function addDaysToKey(key, days) {
  return dayNumberToKey(keyToDayNumber(key) + days);
}

// 0 = Sunday ... 6 = Saturday
function weekdayOfKey(key) {
  const { y, m, d } = splitKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// "Oct 1", or "Oct 1, 2027" when withYear is true
function formatKeyShort(key, withYear = false) {
  const { y, m, d } = splitKey(key);
  return withYear ? t('{month} {day}, {year}', { month: monthShort(m - 1), day: d, year: y }) : t('{month} {day}', { month: monthShort(m - 1), day: d });
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MS_PER_MINUTE);
}

function minutesBetween(a, b) {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_MINUTE);
}

// 403 -> "6h 43m", 45 -> "45m", 0 -> "0m", 60 -> "1h 0m"
function formatDuration(totalMinutes) {
  const m = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? t('{h}h {m}m', { h, m: r }) : t('{m}m', { m: r });
}

// 12-hour clock with AM/PM, no seconds: "5:05 AM", "12:00 PM", "12:20 AM"
function formatTime12(date) {
  const hours24 = date.getHours();
  const minutes = date.getMinutes();
  const suffix = t(hours24 >= 12 ? 'PM' : 'AM');
  let hours12 = hours24 % 12;
  if (hours12 === 0) hours12 = 12;
  return `${hours12}:${pad(minutes)} ${suffix}`;
}

const zoneFormatters = new Map();

// The clock time of a moment in another time zone, written like formatTime12 ("4:35 AM").
function formatTime12InZone(date, timeZone) {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', hourCycle: 'h12' });
    zoneFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(date);
  const get = (type) => (parts.find((p) => p.type === type) || { value: '' }).value;
  return `${get('hour')}:${get('minute')} ${t(get('dayPeriod').toUpperCase())}`;
}

// A date and time as text, for example "Oct 4, 2026, 1:10 PM".
function momentText(date) {
  return [formatKeyShort(dateKey(date), true), formatTime12(date)].join(t(', '));
}

module.exports = {
  momentText,
  formatTime12InZone,
  MS_PER_MINUTE,
  MONTH_SHORT,
  dateKey,
  parseDateKey,
  makeKey,
  splitKey,
  keyToDayNumber,
  dayNumberToKey,
  isValidKey,
  weekdayOfKey,
  daysInMonth,
  formatKeyShort,
  addDaysToKey,
  addMinutes,
  minutesBetween,
  formatDuration,
  formatTime12,
};
