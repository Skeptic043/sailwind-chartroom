// Where a Virtual Crew navigator fix sits on the chart. The chart shows the reading as the navigator gave it:
// a chronocompass fix is a mark at the reported position; a quadrant or sun compass fix, which gives only a
// latitude, is a short line of latitude; a chronometer fix, only a longitude, is a short meridian. Drawing and
// clicking both use these shapes.
import { worldToScreen } from "./viewport.mjs";
import { fullyKnown, hasExactClockAt, roughTimeOfDay } from "./equipment.mjs";
import { formatDegreesMinutes } from "./format.mjs";

// How far the navigator's coordinates could be off, past their error, from rounding to a quarter degree.
export const FIX_ROUNDING_DEG = 0.125;
// A line reaches this far each side of where it's placed, in degrees, so it grows and shrinks with the chart like
// everything else drawn on it; never shorter than a few pixels each side.
const FIX_LINE_HALF_DEG = 1;
const FIX_LINE_MIN_HALF_PX = 6;
// A place older than this says little about where a line of latitude or a meridian belongs.
const FIX_ANCHOR_HOURS = 12;

const anchorCache = new WeakMap();

// For each fix that gives only one coordinate, the latest place before it that gives the other: a recorded
// position the player could have known, a DR position, or another fix. Worked out once per change.
function fixAnchors(chart) {
  const gated = chart.equipment?.enabled === true;
  const key = `${chart.track.length}|${chart.track.at(-1)?.t}|${chart.drPositions.length}|${chart.navigatorFixes.map((fix) => `${fix.id}@${fix.t}`).join()}|${gated ? JSON.stringify(chart.equipment) : ""}`;
  const cached = anchorCache.get(chart);
  if (cached?.key === key) return cached.anchors;
  const places = [
    ...chart.track.filter((point) => Number.isFinite(point.t) && (!gated || fullyKnown(chart, point))),
    ...chart.drPositions.filter((position) => Number.isFinite(position.t))
  ];
  const latest = (list, t) => list.reduce((best, item) => item.t <= t && t - item.t <= FIX_ANCHOR_HOURS && (!best || item.t > best.t) ? item : best, null);
  const withLat = places.concat(chart.navigatorFixes.filter((fix) => Number.isFinite(fix.lat)));
  const withLon = places.concat(chart.navigatorFixes.filter((fix) => Number.isFinite(fix.lon)));
  const anchors = new Map(chart.navigatorFixes.map((fix) => {
    if (Number.isFinite(fix.lat) && Number.isFinite(fix.lon)) return [fix.id, null];
    return [fix.id, Number.isFinite(fix.lat) ? latest(withLon, fix.t) : latest(withLat, fix.t)];
  }));
  anchorCache.set(chart, { key, anchors });
  return anchors;
}

// A fix's shape on screen: { kind: "point", x, y }, { kind: "lat", y, x0, x1 } or { kind: "lon", x, y0, y1 },
// plus box, the area its error and rounding allow, for when it's selected. A line without a place to sit
// reaches across the chart, dashed.
export function fixShape(chart, fix, width, height) {
  const spread = fix.error + FIX_ROUNDING_DEG;
  const hasLat = Number.isFinite(fix.lat);
  const hasLon = Number.isFinite(fix.lon);
  const anchor = fixAnchors(chart).get(fix.id) ?? null;
  const lat = hasLat ? fix.lat : anchor?.lat;
  const lon = hasLon ? fix.lon : anchor?.lon;
  const centre = worldToScreen({ lat: lat ?? chart.view.lat, lon: lon ?? chart.view.lon });
  const corner = (dLat, dLon) => worldToScreen({ lat: (lat ?? chart.view.lat) + dLat, lon: (lon ?? chart.view.lon) + dLon });
  const north = corner(spread, -spread);
  const south = corner(-spread, spread);
  if (hasLat && hasLon) return { kind: "point", x: centre.x, y: centre.y, box: { x0: north.x, y0: north.y, x1: south.x, y1: south.y } };
  const half = Math.max(FIX_LINE_MIN_HALF_PX, FIX_LINE_HALF_DEG * chart.view.zoom);
  if (hasLat) {
    const [x0, x1] = anchor ? [centre.x - half, centre.x + half] : [0, width];
    return { kind: "lat", y: centre.y, x0, x1, anchored: Boolean(anchor), box: { x0, y0: north.y, x1, y1: south.y } };
  }
  const [y0, y1] = anchor ? [centre.y - half, centre.y + half] : [0, height];
  return { kind: "lon", x: centre.x, y0, y1, anchored: Boolean(anchor), box: { x0: north.x, y0, x1: south.x, y1 } };
}

// How far a screen point is from a fix's mark or line, in pixels.
export function fixDistance(shape, x, y) {
  if (shape.kind === "point") return Math.hypot(shape.x - x, shape.y - y);
  if (shape.kind === "lat") return Math.hypot(Math.max(shape.x0 - x, 0, x - shape.x1), shape.y - y);
  return Math.hypot(shape.x - x, Math.max(shape.y0 - y, 0, y - shape.y1));
}

// Where to centre the chart on a fix: its reading, with the other coordinate from where its line is placed.
export function fixFocus(chart, fix) {
  const anchor = fixAnchors(chart).get(fix.id) ?? null;
  return {
    lat: Number.isFinite(fix.lat) ? fix.lat : anchor?.lat ?? chart.view.lat,
    lon: Number.isFinite(fix.lon) ? fix.lon : anchor?.lon ?? chart.view.lon
  };
}

// What a fix read, as the navigator reported it: "34° 15′ N", "6° 45′ E" or both.
export function fixReading(fix) {
  return [Number.isFinite(fix.lat) ? formatDegreesMinutes(fix.lat, "lat") : "", Number.isFinite(fix.lon) ? formatDegreesMinutes(fix.lon, "lon") : ""].filter(Boolean).join(" ");
}

// Compact day and time tag for a fix: "D-143 @ 14:32" with a chronometer (or equipment gating off),
// or "D-143 around noon" / "D-143 sometime during day" without one.
export function fixDateTime(chart, fix) {
  const day = fix.day !== "" && fix.day !== undefined && fix.day !== null
    ? String(fix.day)
    : Number.isFinite(fix.t) ? String(Math.floor(fix.t / 24)) : "";
  const dayTag = day ? `D-${day}` : "";
  const exact = hasExactClockAt(chart, fix.t) || fix.tool === "chronometer" || fix.tool === "chronocompass";
  if (exact) {
    if (dayTag && fix.time) return `${dayTag} @ ${fix.time}`;
    return dayTag || fix.time || "";
  }
  const rough = fix.sky || roughTimeOfDay(chart, { t: fix.t, lat: fix.lat ?? chart?.view?.lat, lon: fix.lon ?? chart?.view?.lon });
  return [dayTag, rough].filter(Boolean).join(" ");
}

// World-space intersection of the error boxes of two or more navigator fixes, projected to screen coordinates.
// Returns null if fewer than two fixes are given or their possible areas do not overlap.
export function fixOverlapBox(fixes, width, height) {
  if (!Array.isArray(fixes) || fixes.length < 2) return null;
  let latMin = -Infinity, latMax = Infinity;
  let lonMin = -Infinity, lonMax = Infinity;
  for (const fix of fixes) {
    const spread = (Number.isFinite(fix.error) ? fix.error : 0) + FIX_ROUNDING_DEG;
    if (Number.isFinite(fix.lat)) {
      latMin = Math.max(latMin, fix.lat - spread);
      latMax = Math.min(latMax, fix.lat + spread);
    }
    if (Number.isFinite(fix.lon)) {
      lonMin = Math.max(lonMin, fix.lon - spread);
      lonMax = Math.min(lonMax, fix.lon + spread);
    }
  }
  if (latMin > latMax || lonMin > lonMax) return null;
  const hasLat = Number.isFinite(latMin) && Number.isFinite(latMax);
  const hasLon = Number.isFinite(lonMin) && Number.isFinite(lonMax);
  if (!hasLat && !hasLon) return null;
  const nw = worldToScreen({ lat: hasLat ? latMax : 0, lon: hasLon ? lonMin : 0 });
  const se = worldToScreen({ lat: hasLat ? latMin : 0, lon: hasLon ? lonMax : 0 });
  return {
    x0: hasLon ? Math.min(nw.x, se.x) : 0,
    x1: hasLon ? Math.max(nw.x, se.x) : width,
    y0: hasLat ? Math.min(nw.y, se.y) : 0,
    y1: hasLat ? Math.max(nw.y, se.y) : height,
    latMin: hasLat ? latMin : null,
    latMax: hasLat ? latMax : null,
    lonMin: hasLon ? lonMin : null,
    lonMax: hasLon ? lonMax : null,
    bounded: hasLat && hasLon
  };
}
