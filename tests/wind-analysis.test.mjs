import test from "node:test";
import assert from "node:assert/strict";
import { useGameClock } from "../src/model.mjs";
import { activeWindOptions, analyzeLegWind, analyzeRouteWind, classifyRelativeWind, windVectorInfo } from "../src/wind-analysis.mjs";

test("windVectorInfo converts toward-vector into from-compass and arrow", () => {
  const alankh = windVectorInfo(0.75, 0.75);
  assert.equal(alankh.arrow, "↗");
  assert.equal(alankh.fromCompass, "SW");

  const emerald = windVectorInfo(-1, -0.5);
  assert.equal(emerald.arrow, "↙");
  assert.equal(emerald.fromCompass, "ENE");
});

test("classifyRelativeWind splits downwind, crosswind and upwind sectors", () => {
  assert.equal(classifyRelativeWind(90, 90), "downwind");
  assert.equal(classifyRelativeWind(90, 45), "downwind");
  assert.equal(classifyRelativeWind(90, 0), "crosswind");
  assert.equal(classifyRelativeWind(90, 180), "crosswind");
  assert.equal(classifyRelativeWind(90, 270), "upwind");
  assert.equal(classifyRelativeWind(90, 243), "upwind");
});

test("vanilla trade winds split 31N 6W to 31N 2E exactly at 2W", () => {
  const result = analyzeLegWind({ lat: 31, lon: -6 }, { lat: 31, lon: 2 }, { mode: "trade", borderExpander: false });
  assert.equal(result.mode, "trade");
  assert.equal(result.zones.length, 2);
  assert.equal(result.zones[0].pct, 50);
  assert.equal(result.zones[1].pct, 50);
  assert.equal(result.downwindPct, 50);
  assert.equal(result.crosswindPct, 0);
  assert.equal(result.upwindPct, 50);
  assert.equal(result.noWindPct, 0);
});

test("vanilla distinguishes areas without prevailing trade wind", () => {
  const result = analyzeLegWind({ lat: 20, lon: 0 }, { lat: 25, lon: 0 }, { mode: "trade", borderExpander: false });
  assert.equal(result.zones.length, 0);
  assert.equal(result.noWindPct, 100);
});

test("Border Expander picks up southern bands", () => {
  const result = analyzeLegWind({ lat: -40, lon: 0 }, { lat: -40, lon: 5 }, { mode: "trade", borderExpander: true });
  assert.equal(result.zones.length, 1);
  assert.equal(result.zones[0].zone, "southWesterly");
  assert.equal(result.downwindPct, 100);
});

test("Climate gives seasonal wind strength and direction for midwinter vs midsummer", () => {
  const winter = analyzeLegWind({ lat: 31, lon: -6 }, { lat: 31, lon: 2 }, {
    mode: "climate",
    climateDay: 0,
    climateSettings: { yearLength: 92, maxWindSpeed: 22 },
    seasonLabel: "Winter"
  });
  const summer = analyzeLegWind({ lat: 31, lon: -6 }, { lat: 31, lon: 2 }, {
    mode: "climate",
    climateDay: 46,
    climateSettings: { yearLength: 92, maxWindSpeed: 22 },
    seasonLabel: "Summer"
  });
  assert.ok(winter.avgSpeedMs > 12 && winter.avgSpeedMs < 18, `expected winter speed ~14.6, got ${winter.avgSpeedMs}`);
  assert.ok(summer.avgSpeedMs > 6 && summer.avgSpeedMs < 11, `expected summer speed ~8.1, got ${summer.avgSpeedMs}`);
  assert.ok(winter.downwindPct > summer.downwindPct);
  assert.equal(winter.outsideCoveragePct, 0);
});

test("Climate distinguishes legs outside its coverage box", () => {
  const outside = analyzeLegWind({ lat: 10, lon: 0 }, { lat: 15, lon: 0 }, {
    mode: "climate",
    climateDay: 0,
    climateSettings: { yearLength: 92, maxWindSpeed: 22 }
  });
  assert.equal(outside.outsideCoveragePct, 100);
  assert.equal(outside.avgSpeedMs, null);
});

test("analyzeRouteWind aggregates across multiple legs and respects circumnavigation wrapping", () => {
  const route = analyzeRouteWind([
    { lat: 31, lon: -6 },
    { lat: 31, lon: -2 },
    { lat: 31, lon: 2 }
  ], { mode: "trade", borderExpander: false });
  assert.equal(route.downwindPct, 50);
  assert.equal(route.upwindPct, 50);

  const wrapped = analyzeLegWind({ lat: 35, lon: 179 }, { lat: 35, lon: -179 }, { mode: "trade", borderExpander: false }, true);
  assert.ok(wrapped.totalNm < 400, `expected short wrapped leg, got ${wrapped.totalNm}`);
  assert.equal(wrapped.zones[0].zone, "aestrin");
});

test("activeWindOptions returns null when no wind layer is enabled and prefers Climate over Trade winds", () => {
  assert.equal(activeWindOptions({}, { tradeWinds: false, climateWinds: false }, {}, 0), null);
  assert.equal(activeWindOptions({}, { tradeWinds: true, expandedWinds: true, climateWinds: false }, {}, 0).mode, "trade");
  assert.equal(activeWindOptions({}, { tradeWinds: true, climateWinds: true }, {}, 0).mode, "climate");
});
test("Climate coverage splits short legs at the box edges", () => {
  for (const [from, to] of [
    [{ lat: 31, lon: -15.1 }, { lat: 31, lon: -14.9 }],
    [{ lat: 50.05, lon: 0 }, { lat: 49.85, lon: 0 }]
  ]) {
    const result = analyzeLegWind(from, to, { mode: "climate" });
    assert.equal(result.outsideCoveragePct, from.lat === 31 ? 50 : 25);
  }
});

test("Climate route analysis advances day along passage by speed and respects game clock scale", () => {
  const snapshot = analyzeLegWind({ lat: 31, lon: -6 }, { lat: 31, lon: 2 }, {
    mode: "climate",
    climateDay: 0,
    climateSettings: { yearLength: 92, maxWindSpeed: 22 }
  });
  const slow = analyzeLegWind({ lat: 31, lon: -6 }, { lat: 31, lon: 2 }, {
    mode: "climate",
    climateDay: 0,
    climateSettings: { yearLength: 92, maxWindSpeed: 22 },
    speedKn: 2
  });
  assert.equal(slow.seasonLabel, "Winter to Spring");
  assert.ok(Math.abs(slow.avgSpeedMs - snapshot.avgSpeedMs) > 0.5);

  try {
    useGameClock(50);
    const halfClock = analyzeLegWind({ lat: 31, lon: -6 }, { lat: 31, lon: 2 }, {
      mode: "climate",
      climateDay: 0,
      climateSettings: { yearLength: 92, maxWindSpeed: 22 },
      speedKn: 2
    });
    assert.equal(halfClock.seasonLabel, "Winter");
  } finally {
    useGameClock(100);
  }
});

