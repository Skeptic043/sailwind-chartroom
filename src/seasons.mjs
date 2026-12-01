// Seasons for recorded wind and the Climate winds layer. The player picks whose calendar to follow in Settings:
// Climate's (the default), whose year starts with winter, or Fluffy's Realistic Skies, whose 92-day year starts
// at the autumn equinox. Both use a 92-day year; Climate's calendar also has its 365-day year when Climate is set
// to one.

export const SEASONS = Object.freeze(["winter", "spring", "summer", "autumn"]);
export const SEASON_LABELS = Object.freeze({ winter: "Winter", spring: "Spring", summer: "Summer", autumn: "Autumn" });

export const SEASON_CALENDARS = Object.freeze([
  { id: "climate", label: "Climate" },
  { id: "realistic-skies", label: "Realistic Skies" }
]);
export const SEASON_CALENDAR_IDS = Object.freeze(SEASON_CALENDARS.map((calendar) => calendar.id));

// Where each season starts in the year, in order through the year. Climate's labels from its date display;
// Realistic Skies' from its sun: day 0 is the autumn equinox, day 23 the winter solstice.
const CALENDARS = Object.freeze({
  climate: Object.freeze({
    92: [["winter", 0], ["spring", 23], ["summer", 46], ["autumn", 69]],
    365: [["spring", 81], ["summer", 172], ["autumn", 264], ["winter", 355]]
  }),
  "realistic-skies": Object.freeze({
    92: [["autumn", 0], ["winter", 23], ["spring", 46], ["summer", 69]]
  })
});

// The year a calendar uses: Climate's own length when it's set to 365 days, otherwise 92.
export function yearLength(calendar, climateYearLength) {
  return calendar === "climate" && climateYearLength === 365 ? 365 : 92;
}

// The season a game day falls in, with its place in the year. `day` may have a fraction.
export function seasonAt(day, calendar = "climate", climateYearLength = 92) {
  const year = yearLength(calendar, climateYearLength);
  const starts = (CALENDARS[calendar] ?? CALENDARS.climate)[year];
  const dayOfYear = ((day % year) + year) % year;
  // The last season to have started; before the first start, the year's last season carries on from last year.
  let index = starts.length - 1;
  for (let i = 0; i < starts.length; i++) if (dayOfYear >= starts[i][1]) index = i;
  const [season, start] = starts[index];
  const end = starts[(index + 1) % starts.length][1];
  const length = ((end - start) % year + year) % year || year;
  const into = ((dayOfYear - start) % year + year) % year;
  return {
    season,
    year,
    dayOfYear,
    // Days into the season, 1 on its first day, as Climate's date display counts them.
    seasonDay: Math.floor(into) + 1,
    seasonLength: length,
    fraction: into / length,
    previous: starts[(index + starts.length - 1) % starts.length][0],
    next: starts[(index + 1) % starts.length][0]
  };
}

// The colour for a moment in the year: each season's own colour at its middle, blending into the next season's
// on either side, so the colour moves smoothly through the year. Colours are "#rrggbb", by season name.
export function seasonColour(day, colours, calendar = "climate", climateYearLength = 92) {
  const { season, fraction, previous, next } = seasonAt(day, calendar, climateYearLength);
  if (fraction < 0.5) return mixHex(colours[previous], colours[season], fraction + 0.5);
  return mixHex(colours[season], colours[next], fraction - 0.5);
}

function mixHex(from, to, amount) {
  const a = parseHex(from);
  const b = parseHex(to);
  if (!a || !b) return from ?? to;
  const part = (index) => Math.round(a[index] + (b[index] - a[index]) * amount).toString(16).padStart(2, "0");
  return `#${part(0)}${part(1)}${part(2)}`;
}

function parseHex(value) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(value ?? "").trim());
  if (!match) return null;
  const number = parseInt(match[1], 16);
  return [number >> 16, (number >> 8) & 255, number & 255];
}
