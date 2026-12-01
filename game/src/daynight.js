// The day-night cycle: where the clock stands, how dark the world is, and which phase
// of the day it is. A cycle is DAY_SECONDS long and starts at 06:00 on day 1.
import { DAY_FRACTION, DAY_SECONDS, DUSK_SECONDS } from './config.js';

const NIGHT_DARKNESS = 0.78;

/** Clock minutes since midnight for a world time in seconds. */
export function clockMinutes(timeSeconds) {
  const inCycle = ((timeSeconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS;
  return (6 * 60 + (inCycle / DAY_SECONDS) * 24 * 60) % (24 * 60);
}

/** "07:42" style clock text. */
export function clockText(timeSeconds) {
  const minutes = Math.floor(clockMinutes(timeSeconds));
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/** The day number: 1 on the first daylight, 2 after the first night, and so on. */
export function dayNumber(timeSeconds) {
  return Math.floor(timeSeconds / DAY_SECONDS) + 1;
}

/** True while the sun is up (dawn and dusk count as day for the wolves' sake). */
export function isNight(timeSeconds) {
  const inCycle = ((timeSeconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS;
  return inCycle >= DAY_SECONDS * DAY_FRACTION;
}

/**
 * Everything the renderer and the world need about the light: the phase name, the
 * darkness overlay strength (0 by day, NIGHT_DARKNESS at deep night) and the clock.
 */
export function cycleInfo(timeSeconds) {
  const inCycle = ((timeSeconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS;
  const dayEnd = DAY_SECONDS * DAY_FRACTION;
  let phase;
  let darkness;
  if (inCycle < dayEnd - DUSK_SECONDS / 2) {
    phase = 'day';
    darkness = 0;
  } else if (inCycle < dayEnd + DUSK_SECONDS / 2) {
    phase = 'dusk';
    darkness = NIGHT_DARKNESS * ((inCycle - (dayEnd - DUSK_SECONDS / 2)) / DUSK_SECONDS);
  } else if (inCycle < DAY_SECONDS - DUSK_SECONDS / 2) {
    phase = 'night';
    darkness = NIGHT_DARKNESS;
  } else {
    phase = 'dawn';
    darkness = NIGHT_DARKNESS * ((DAY_SECONDS - inCycle) / (DUSK_SECONDS / 2));
  }
  return {
    phase,
    darkness,
    night: isNight(timeSeconds),
    day: dayNumber(timeSeconds),
    clock: clockText(timeSeconds),
  };
}
