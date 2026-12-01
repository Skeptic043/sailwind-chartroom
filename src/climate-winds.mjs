// Climate's seasonal winds, worked out the way Climate 1.5.1 works them out (PressureSystem and WindService in its
// source), so the chart can show them for any day of the year. Only the seasonal pattern: Climate also adds a
// little daily drift to its pressure systems, moving pressure cells, and gusts, which can't be known ahead.
// Checked day by day against the tradeWinds.mp4 Climate's author made of its winds.

// Climate's large pressure systems, each with its winter and summer setting:
// [longitude, latitude, amplitude, sigma x, sigma y, tilt in degrees].
const PRESSURE_SYSTEMS = Object.freeze([
  // Azores high
  [[-3, 27, 3, 5, 3, 45], [-1, 27, 1, 7, 4, 45]],
  [[10, 33, 5, 15, 7.5, -10], [10, 36, 5, 15, 7.5, 10]],
  // North America
  [[-17, 36, 4, 4, 8, 0], [-14, 33, -4, 5, 10, 0]],
  // Iceland low
  [[-7, 41, -3, 5, 7, -45], [-6, 39, -2, 4, 6, -30]],
  [[6, 44, -5, 12, 6, 0], [12, 46, -2, 10, 7, 0]],
  // Tropics
  [[10, 5, -3, 20, 15, -10], [10, 20, -7, 20, 15, 10]],
  // Oasis
  [[-2, 33, -3.5, 5, 5, 0], [-5, 35, 0, 5, 5, 0]]
]);

// Climate turns its wind 15 degrees toward low pressure.
const INFLOW = 15 * Math.PI / 180;
const DEG = Math.PI / 180;

// Climate's wind covers whole degrees inside this box; outside it Climate has no prevailing wind.
export const CLIMATE_BOX = Object.freeze({ minLat: 25, maxLat: 50, minLon: -15, maxLon: 35 });

export const CLIMATE_DEFAULTS = Object.freeze({ yearLength: 92, maxWindSpeed: 22 });

// The wind Climate's pressure systems make at a place on a day: its east and north parts in the game's wind units
// (metres per second), pointing where the air moves. Null outside Climate's box.
export function climateWind(lat, lon, day, { yearLength = CLIMATE_DEFAULTS.yearLength, maxWindSpeed = CLIMATE_DEFAULTS.maxWindSpeed } = {}) {
  if (lat < CLIMATE_BOX.minLat || lat > CLIMATE_BOX.maxLat || lon < CLIMATE_BOX.minLon || lon > CLIMATE_BOX.maxLon) return null;
  // 0 in deep winter (day 0), 1 at high summer (half a year on).
  const alpha = 0.5 * (1 - Math.cos(2 * Math.PI * day / yearLength));
  let dPdLon = 0;
  let dPdLat = 0;
  for (const [winter, summer] of PRESSURE_SYSTEMS) {
    const blend = (index) => winter[index] + (summer[index] - winter[index]) * alpha;
    const x0 = blend(0), y0 = blend(1), amplitude = blend(2), sx2 = blend(3) ** 2, sy2 = blend(4) ** 2;
    const tilt = blend(5) * DEG;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const dx = lon - x0, dy = lat - y0;
    const xp = dx * c + dy * s;
    const yp = -dx * s + dy * c;
    const p = amplitude * Math.exp(-0.5 * (xp * xp / sx2 + yp * yp / sy2));
    dPdLon += p * (-(xp * c / sx2) + (yp * s / sy2));
    dPdLat += p * (-(xp * s / sx2) - (yp * c / sy2));
  }
  const u = -maxWindSpeed * dPdLat;
  const v = maxWindSpeed * dPdLon;
  return { east: u * Math.cos(INFLOW) - v * Math.sin(INFLOW), north: u * Math.sin(INFLOW) + v * Math.cos(INFLOW) };
}

// The strongest wind anywhere in the box over the whole year, so arrows keep one scale all year and summer's
// lighter winds look lighter than winter's.
const strongestCache = new Map();
export function strongestClimateWind(settings = {}) {
  const yearLength = settings.yearLength ?? CLIMATE_DEFAULTS.yearLength;
  const maxWindSpeed = settings.maxWindSpeed ?? CLIMATE_DEFAULTS.maxWindSpeed;
  const key = `${yearLength}|${maxWindSpeed}`;
  if (strongestCache.has(key)) return strongestCache.get(key);
  let strongest = 0;
  const step = Math.max(1, Math.round(yearLength / 46));
  for (let day = 0; day < yearLength; day += step) {
    for (let lat = CLIMATE_BOX.minLat; lat <= CLIMATE_BOX.maxLat; lat++) {
      for (let lon = CLIMATE_BOX.minLon; lon <= CLIMATE_BOX.maxLon; lon++) {
        const wind = climateWind(lat, lon, day, { yearLength, maxWindSpeed });
        strongest = Math.max(strongest, Math.hypot(wind.east, wind.north));
      }
    }
  }
  strongestCache.set(key, strongest);
  return strongest;
}

// Climate's settings from a chart's latest Voyage Recorder session, or its defaults.
export function climateSettings(chart) {
  const climate = chart?.recording?.climate;
  return {
    yearLength: climate?.yearLength === 365 ? 365 : CLIMATE_DEFAULTS.yearLength,
    maxWindSpeed: Number.isInteger(climate?.maxWindSpeed) && climate.maxWindSpeed > 0 ? climate.maxWindSpeed : CLIMATE_DEFAULTS.maxWindSpeed
  };
}
