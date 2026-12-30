// Prevailing wind analysis along a measure line, route leg, or whole route.
// Pure derived calculations over tradeWindAt (model.mjs) and climateWind (climate-winds.mjs),
// with no saved chart state.
import { bearingDegrees, compassPoint, distanceNm, legEnd, legPieces, tradeWindAt } from "./model.mjs";
import { CLIMATE_BOX, climateSettings, climateWind } from "./climate-winds.mjs";
import { SEASON_LABELS, seasonAt } from "./seasons.mjs";

const VANILLA_LAT_BOUNDS = Object.freeze([30, 32, 33]);
const VANILLA_LON_BOUNDS = Object.freeze([-2]);
const EXPANDED_LAT_BOUNDS = Object.freeze([-60, -33, -30, 15, 30, 32, 33, 90]);
const EXPANDED_LON_BOUNDS = Object.freeze([-200, -2, 200]);

export const MS_TO_KNOTS = 1.943844;
const WIND_ARROWS = Object.freeze(["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"]);

export function windVectorInfo(east, north) {
  const speed = Math.hypot(east, north);
  if (speed <= 1e-9) return null;
  const towardDeg = (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
  const fromDeg = (towardDeg + 180) % 360;
  const arrow = WIND_ARROWS[Math.round(towardDeg / 45) % 8];
  return { towardDeg, fromDeg, fromCompass: compassPoint(fromDeg), arrow, speed };
}

// Classifies wind relative to course into 3 sailing sectors:
// downwind (within 45° of dead downwind), crosswind (45° to 135°), upwind (within 45° of dead upwind).
export function classifyRelativeWind(courseDeg, windTowardDeg) {
  const diff = Math.abs(((windTowardDeg - courseDeg + 540) % 360) - 180);
  if (diff <= 45) return "downwind";
  if (diff < 135) return "crosswind";
  return "upwind";
}

// Returns wind analysis options for the active wind layer, or null when no wind layer is enabled.
export function activeWindOptions(chart, layers, settings, day, { speedKn = 0 } = {}) {
  if (layers?.climateWinds) {
    const climate = climateSettings(chart);
    const calendar = climate.yearLength === 365 ? "climate" : (settings?.seasonCalendar ?? "climate");
    const { season } = seasonAt(day, calendar, climate.yearLength);
    return {
      mode: "climate",
      climateDay: day,
      climateSettings: climate,
      seasonCalendar: calendar,
      seasonLabel: SEASON_LABELS[season] ?? "",
      speedKn: Number.isFinite(speedKn) && speedKn > 0 ? speedKn : 0
    };
  }
  if (layers?.tradeWinds) {
    return {
      mode: "trade",
      borderExpander: Boolean(layers.expandedWinds)
    };
  }
  return null;
}

function climateSeasonRangeLabel(startDay, elapsedDays, calendar, yearLength, fallback) {
  if (!(yearLength > 0)) return fallback;
  if (elapsedDays >= yearLength * 0.75) return "Year-round";
  const startSeason = SEASON_LABELS[seasonAt(Math.floor(startDay), calendar, yearLength).season] ?? fallback;
  const endSeason = SEASON_LABELS[seasonAt(Math.floor(startDay + elapsedDays), calendar, yearLength).season] ?? startSeason;
  return startSeason && endSeason && endSeason !== startSeason ? `${startSeason} to ${endSeason}` : startSeason;
}

function windSplits(p0, p1, isClimate, borderExpander, pieceDays = 0) {
  const latBounds = isClimate ? [CLIMATE_BOX.minLat, CLIMATE_BOX.maxLat] : borderExpander ? EXPANDED_LAT_BOUNDS : VANILLA_LAT_BOUNDS;
  const lonBounds = isClimate ? [CLIMATE_BOX.minLon, CLIMATE_BOX.maxLon] : borderExpander ? EXPANDED_LON_BOUNDS : VANILLA_LON_BOUNDS;
  const ts = [0, 1];
  const dLat = p1.lat - p0.lat;
  const dLon = p1.lon - p0.lon;
  // Include the coverage edges even when a Climate sample straddles them, and sample densely enough for multi-day passages.
  if (isClimate) {
    const geoSteps = Math.ceil(Math.hypot(dLat, dLon) / 0.25);
    const timeSteps = pieceDays > 0 ? Math.ceil(pieceDays / 2) : 1;
    const steps = Math.min(120, Math.max(geoSteps, timeSteps));
    for (let i = 1; i < steps; i += 1) ts.push(i / steps);
  }
  if (Math.abs(dLat) > 1e-12) {
    for (const lat of latBounds) {
      const t = (lat - p0.lat) / dLat;
      if (t > 1e-9 && t < 1 - 1e-9) ts.push(t);
    }
  }
  if (Math.abs(dLon) > 1e-12) {
    for (const lon of lonBounds) {
      const t = (lon - p0.lon) / dLon;
      if (t > 1e-9 && t < 1 - 1e-9) ts.push(t);
    }
  }
  ts.sort((a, b) => a - b);
  const unique = [ts[0]];
  for (let i = 1; i < ts.length; i += 1) {
    if (ts[i] - unique[unique.length - 1] > 1e-9) unique.push(ts[i]);
  }
  return unique;
}

export function makeLeg(from, to, wrap = false) {
  const end = legEnd(from, to, wrap);
  return {
    from,
    to,
    end,
    nm: distanceNm(from, end),
    bearing: bearingDegrees(from, end)
  };
}

export function analyzeLegWind(from, to, options, wrap = false) {
  return analyzeLegsWind([makeLeg(from, to, wrap)], options);
}

export function analyzeRouteWind(points, options, wrap = false) {
  if (!Array.isArray(points) || points.length < 2) return null;
  const legs = [];
  for (let i = 1; i < points.length; i += 1) {
    legs.push(makeLeg(points[i - 1], points[i], wrap));
  }
  return analyzeLegsWind(legs, options);
}

export function analyzeLegsWind(legs, options) {
  if (!options || !Array.isArray(legs) || legs.length === 0) return null;
  const validLegs = legs.filter((leg) => leg && leg.nm > 1e-6);
  if (validLegs.length === 0) return null;

  const isClimate = options.mode === "climate";
  const borderExpander = Boolean(options.borderExpander);
  const climateDay = options.climateDay ?? 0;
  const climateCfg = options.climateSettings ?? undefined;
  const speedKn = Number.isFinite(options.speedKn) && options.speedKn > 0 ? options.speedKn : 0;
  const startOffsetNm = Number.isFinite(options.startNm) && options.startNm > 0 ? options.startNm : 0;
  const dayAtNm = (nm) => (speedKn > 0 ? climateDay + (startOffsetNm + nm) / (speedKn * 24) : climateDay);

  let totalNm = 0;
  let coveredNm = 0;
  let noWindNm = 0;
  let outsideCoverageNm = 0;
  let downwindNm = 0;
  let crosswindNm = 0;
  let upwindNm = 0;
  let speedSumNm = 0;
  let eastSumNm = 0;
  let northSumNm = 0;
  const zoneMap = new Map();

  for (const leg of validLegs) {
    const legPieceList = legPieces(leg);
    const pieceLengths = legPieceList.map(([a, b]) => distanceNm(a, b));
    const pieceTotal = pieceLengths.reduce((sum, v) => sum + v, 0);
    if (pieceTotal <= 1e-9) continue;

    for (let pIndex = 0; pIndex < legPieceList.length; pIndex += 1) {
      const [p0, p1] = legPieceList[pIndex];
      const pieceNm = pieceLengths[pIndex];
      if (pieceNm <= 1e-9) continue;
      const pieceStartNm = totalNm;
      totalNm += pieceNm;

      const pieceDays = isClimate && speedKn > 0 ? pieceNm / (speedKn * 24) : 0;
      const splits = windSplits(p0, p1, isClimate, borderExpander, pieceDays);
      for (let i = 0; i < splits.length - 1; i += 1) {
        const midT = (splits[i] + splits[i + 1]) / 2;
        const subNm = pieceNm * (splits[i + 1] - splits[i]);
        const lat = p0.lat + (p1.lat - p0.lat) * midT;
        const lon = p0.lon + (p1.lon - p0.lon) * midT;
        const sampleDay = isClimate ? dayAtNm(pieceStartNm + pieceNm * midT) : climateDay;
        const wind = isClimate ? climateWind(lat, lon, sampleDay, climateCfg) : tradeWindAt(lat, lon, borderExpander);
        const info = wind && windVectorInfo(wind.east, wind.north);
        if (!info) {
          if (isClimate) outsideCoverageNm += subNm;
          else noWindNm += subNm;
          continue;
        }
        coveredNm += subNm;
        const category = classifyRelativeWind(leg.bearing, info.towardDeg);
        if (category === "downwind") downwindNm += subNm;
        else if (category === "crosswind") crosswindNm += subNm;
        else upwindNm += subNm;

        if (isClimate) {
          speedSumNm += info.speed * subNm;
          eastSumNm += wind.east * subNm;
          northSumNm += wind.north * subNm;
          continue;
        }
        const existing = zoneMap.get(wind.zone);
        if (existing) existing.nm += subNm;
        else zoneMap.set(wind.zone, { zone: wind.zone, fromCompass: info.fromCompass, arrow: info.arrow, nm: subNm });
      }
    }
  }

  if (totalNm <= 1e-9) return null;

  const pct = (nm) => Math.round((nm / totalNm) * 100);
  const base = {
    mode: options.mode,
    totalNm,
    coveredNm,
    downwindPct: pct(downwindNm),
    crosswindPct: pct(crosswindNm),
    upwindPct: pct(upwindNm)
  };

  if (!isClimate) {
    const zones = [...zoneMap.values()]
      .sort((a, b) => b.nm - a.nm)
      .map((z) => ({ ...z, pct: pct(z.nm) }));
    return {
      ...base,
      zones,
      noWindNm,
      noWindPct: pct(noWindNm)
    };
  }

  const avgVector = coveredNm > 1e-9 ? windVectorInfo(eastSumNm / coveredNm, northSumNm / coveredNm) : null;
  const avgSpeedMs = coveredNm > 1e-9 ? speedSumNm / coveredNm : null;
  const yearLength = climateCfg?.yearLength ?? 92;
  const calendar = options.seasonCalendar ?? "climate";
  const startDay = dayAtNm(0);
  const elapsedDays = speedKn > 0 ? totalNm / (speedKn * 24) : 0;
  const seasonLabel = speedKn > 0
    ? climateSeasonRangeLabel(startDay, elapsedDays, calendar, yearLength, options.seasonLabel ?? "")
    : (options.seasonLabel ?? "");
  return {
    ...base,
    seasonLabel,
    avgFromCompass: avgVector?.fromCompass ?? "",
    avgArrow: avgVector?.arrow ?? "",
    avgSpeedMs,
    avgSpeedKn: avgSpeedMs !== null ? avgSpeedMs * MS_TO_KNOTS : null,
    outsideCoverageNm,
    outsideCoveragePct: pct(outsideCoverageNm)
  };
}
