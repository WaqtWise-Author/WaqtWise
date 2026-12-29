'use strict';

// Is the sun up? Light and dark can follow it (settings.theme: 'sun'): light from sunrise to sunset, dark from sunset to sunrise.

const { addDaysToKey, dateKey } = require('./time');

const isMoment = (value) => value instanceof Date && !Number.isNaN(value.getTime());

// provider(dateKey) -> { sunrise, sunset, ... }. Answers true or false, or null when the day has no sunrise or sunset (very far
// north or south). The days beside today are looked at too: a city far away can have its daylight on another date than this computer.
function sunIsUp(provider, now) {
  const today = dateKey(now);
  const { sunrise, sunset } = provider(today);
  if (!isMoment(sunrise) || !isMoment(sunset)) return null;
  return [today, addDaysToKey(today, -1), addDaysToKey(today, 1)].map(provider).some((day) => now >= day.sunrise && now < day.sunset);
}

module.exports = { sunIsUp };
