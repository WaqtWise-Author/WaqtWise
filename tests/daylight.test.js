'use strict';

// Light and dark with the sun: when it is up, in the city of the settings, on this computer's clock.

const test = require('node:test');
const assert = require('node:assert/strict');
const { sunIsUp } = require('../src/core/daylight');
const { sanitizeSettings, DEFAULT_SETTINGS } = require('../src/core/settings');
const { createService, at } = require('../tools/ui-harness');

let adhan = true;
try { require.resolve('adhan'); } catch (error) { adhan = false; }

const provider = (key) => ({ sunrise: at(key, '06:30'), sunset: at(key, '18:00') });

test('Light from the minute of sunrise until the minute of sunset, dark through midnight', () => {
  for (const [time, up] of [['00:00', false], ['06:29', false], ['06:30', true], ['12:00', true], ['17:59', true], ['18:00', false], ['23:59', false]]) {
    assert.equal(sunIsUp(provider, at('2026-12-29', time)), up, time);
  }
});

test('A city far away: its daylight can start on one date of this computer and end on the next', () => {
  const far = (key) => { const sunrise = at(key, '20:00'); return { sunrise, sunset: new Date(sunrise.getTime() + 11 * 3600000) }; };
  assert.equal(sunIsUp(far, at('2026-12-29', '03:00')), true);
  assert.equal(sunIsUp(far, at('2026-12-29', '12:00')), false);
  assert.equal(sunIsUp(far, at('2026-12-29', '21:00')), true);
});

test('A day without sunrise or sunset: not known, and Windows decides', () => {
  const none = () => ({ sunrise: new Date(NaN), sunset: new Date(NaN) });
  assert.equal(sunIsUp(none, at('2026-12-29', '12:00')), null);
  const lastDay = (key) => (key === '2026-12-28' ? { sunrise: at(key, '11:00'), sunset: at('2026-12-29', '12:30') } : none());
  assert.equal(sunIsUp(lastDay, at('2026-12-29', '12:00')), null, 'the first such day');
  const service = createService();
  service.saveSettings({ theme: 'sun' });
  service.provider = () => none;
  assert.equal(service.themeNow(), 'system');
  assert.deepEqual(service.getDaylight(), { up: null, sunrise: '', sunset: '' });
});

test('The choice is saved, and people who did not choose it keep what they had', () => {
  assert.equal(DEFAULT_SETTINGS.theme, 'system');
  for (const theme of ['sun', 'system', 'light', 'dark']) assert.equal(sanitizeSettings({ theme }).theme, theme);
  assert.equal(sanitizeSettings({ theme: 'moon' }).theme, 'system');
  const options = { now: at('2026-10-04', '10:00') };
  const service = createService(options);
  for (const theme of ['system', 'light', 'dark']) { service.saveSettings({ theme }); assert.equal(service.themeNow(), theme); }
  service.saveSettings({ theme: 'sun' });
  assert.equal(service.themeNow(), 'light');
  options.now = at('2026-10-04', '20:00');
  assert.equal(service.themeNow(), 'dark');
  assert.equal(service.getSettings().theme, 'sun');
  assert.deepEqual(service.getDaylight(), { up: false, sunrise: '6:30 AM', sunset: '6:00 PM' });
});

test('The real sun: Cairo in winter and summer, and the minutes added to Maghrib do not move the sunset', { skip: !adhan }, () => {
  const { createPrayerProvider } = require('../src/core/prayer-adapter');
  const cairo = { latitude: 30.0444, longitude: 31.2357 };
  const hour = (date) => { const [h, m] = date.toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }).split(':').map(Number); return h + m / 60; };
  const near = (date, wanted) => assert.ok(Math.abs(hour(date) - wanted) < 0.1, `${hour(date)} is not near ${wanted}`);
  const plain = createPrayerProvider(cairo);
  near(plain('2026-12-29').sunrise, 6 + 50 / 60);
  near(plain('2026-12-29').sunset, 17 + 4 / 60);
  near(plain('2026-06-21').sunrise, 5 + 54 / 60); // summer time
  near(plain('2026-06-21').sunset, 19 + 59 / 60);
  const later = createPrayerProvider({ ...cairo, adjustments: { maghrib: 20 } });
  assert.equal(+later('2026-12-29').sunset, +plain('2026-12-29').sunset);
  assert.equal(later('2026-12-29').maghrib - plain('2026-12-29').maghrib, 20 * 60000);
});
