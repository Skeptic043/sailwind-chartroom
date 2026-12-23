import test from "node:test";
import assert from "node:assert/strict";
import { createChart, readVoyageRecorder, sanitizeChart, sanitizeClimate, newNavigatorFixes, newNavigatorLegs, removeChartItems } from "../src/model.mjs";
import { CLIMATE_BOX, climateSettings, climateWind, strongestClimateWind } from "../src/climate-winds.mjs";
import { seasonAt, seasonColour } from "../src/seasons.mjs";
import { addRecordingExtras } from "../src/discoveries.mjs";

// From a separate Python port of Climate 1.5.1's PressureSystem and WindService, checked against Climate's own
// tradeWinds.mp4 for every day it shows.
const REFERENCE = [
  [31, -5, 0, 12.52782138260249, 7.950457076873253],
  [39, 5, 0, 13.449727818552198, 10.066962700353837],
  [28, 10, 46, -12.203884593232692, -5.857498009757235],
  [45, -12, 23, -0.41837887872217294, -5.648020023102053],
  [35, 20, 69, 1.4506070793536137, -1.494431195417934],
  [50, 35, 10, -0.43717177627213855, 0.5227094670295835]
];

test("Climate's seasonal wind matches the reference port of its formula", () => {
  for (const [lat, lon, day, east, north] of REFERENCE) {
    const wind = climateWind(lat, lon, day);
    assert.ok(Math.abs(wind.east - east) < 1e-9 && Math.abs(wind.north - north) < 1e-9, `${lat}, ${lon} on day ${day}`);
  }
});

test("winter's southwesterly turns into summer's easterly band", () => {
  // Toward the northeast near Albacore Town in winter; toward the west-southwest at 28N in summer.
  const winter = climateWind(31, -5, 0);
  assert.ok(winter.east > 0 && winter.north > 0);
  const summer = climateWind(28, 10, 46);
  assert.ok(summer.east < 0 && summer.north < 0 && Math.abs(summer.east) > Math.abs(summer.north));
});

test("Climate has no wind outside its box, and its settings scale the wind and the year", () => {
  assert.equal(climateWind(CLIMATE_BOX.minLat - 1, 0, 0), null);
  assert.equal(climateWind(30, CLIMATE_BOX.maxLon + 0.5, 0), null);
  const doubled = climateWind(31, -5, 0, { maxWindSpeed: 44 });
  assert.ok(Math.abs(doubled.east - 2 * REFERENCE[0][3]) < 1e-9);
  // Mid-summer is day 46 of 92 and day 182.5 of 365.
  const summer92 = climateWind(28, 10, 46);
  const summer365 = climateWind(28, 10, 182.5, { yearLength: 365 });
  assert.ok(Math.abs(summer92.east - summer365.east) < 1e-9);
  // Winter's winds are stronger than summer's, so a fixed scale shows the difference.
  assert.ok(strongestClimateWind() > 20 && strongestClimateWind() < 23);
});

test("Climate's settings come from the chart's recording, with Climate's defaults", () => {
  assert.deepEqual(climateSettings(createChart()), { yearLength: 92, maxWindSpeed: 22 });
  const chart = createChart();
  chart.recording = { game: "g", climate: { version: "1.5.1", yearLength: 365, maxWindSpeed: 30 } };
  assert.deepEqual(climateSettings(chart), { yearLength: 365, maxWindSpeed: 30 });
  assert.deepEqual(sanitizeClimate({ version: "1.5.1", yearLength: 100, customWinds: "yes", maxWindSpeed: -1 }), { version: "1.5.1" });
});

test("seasons follow Climate's calendar or Realistic Skies'", () => {
  // Climate's 92-day year: winter, spring, summer, autumn, 23 days each from day 0.
  assert.equal(seasonAt(0).season, "winter");
  assert.equal(seasonAt(22.9).season, "winter");
  assert.equal(seasonAt(23).season, "spring");
  assert.equal(seasonAt(46).season, "summer");
  assert.equal(seasonAt(91).season, "autumn");
  assert.equal(seasonAt(92).season, "winter");
  assert.deepEqual([seasonAt(30).seasonDay, seasonAt(30).seasonLength], [8, 23]);
  // Climate's 365-day year, as its date display counts: winter from day 355 to 80.
  assert.deepEqual([seasonAt(10, "climate", 365).season, seasonAt(10, "climate", 365).seasonDay], ["winter", 21]);
  assert.deepEqual([seasonAt(355, "climate", 365).season, seasonAt(355, "climate", 365).seasonDay], ["winter", 1]);
  assert.equal(seasonAt(81, "climate", 365).season, "spring");
  assert.deepEqual([seasonAt(172, "climate", 365).season, seasonAt(172, "climate", 365).seasonLength], ["summer", 92]);
  assert.equal(seasonAt(264, "climate", 365).season, "autumn");
  // Realistic Skies: day 0 is the autumn equinox, one season behind Climate, and always a 92-day year.
  assert.equal(seasonAt(0, "realistic-skies").season, "autumn");
  assert.equal(seasonAt(23, "realistic-skies").season, "winter");
  assert.equal(seasonAt(46, "realistic-skies").season, "spring");
  assert.equal(seasonAt(69, "realistic-skies").season, "summer");
  assert.equal(seasonAt(10, "realistic-skies", 365).season, "autumn");
});

test("season colours are pure at mid-season and blend between", () => {
  const colours = { winter: "#0000ff", spring: "#00ff00", summer: "#ffff00", autumn: "#ff0000" };
  assert.equal(seasonColour(11.5, colours), "#0000ff");
  assert.equal(seasonColour(34.5, colours), "#00ff00");
  // At the start of spring, halfway from winter's colour to spring's.
  assert.equal(seasonColour(23, colours), "#008080");
  // Early winter blends back from autumn's.
  assert.equal(seasonColour(0, colours), "#800080");
});

const LOG = [
  `{"type":"header","format":"voyage-recorder","version":1,"mod":"0.3.2","slot":1}`,
  `{"type":"session","day":4,"hour":6,"game":"g","climate":{"version":"1.5.1","yearLength":92,"customWinds":true,"maxWindSpeed":22}}`,
  `{"type":"fix","day":4,"hour":12.5,"source":"virtualcrew","tool":"quadrant","lat":31.25,"error":0.75}`,
  `{"type":"fix","day":4,"hour":12.55,"source":"virtualcrew","tool":"sun-compass","lat":31,"error":1,"boat":"medi medium","course":90,"knots":5.2,"windFrom":200,"windKnots":12}`,
  `{"type":"fix","day":4,"hour":12.6,"source":"virtualcrew","tool":"chronocompass","lat":31,"lon":-2.25,"error":0}`,
  `{"type":"fix","day":4,"hour":13,"source":"virtualcrew","tool":"chronometer","error":1}`
].join("\n");

test("Voyage Recorder's Climate settings and navigator fixes are read, with the wind when each was taken", () => {
  const { session, fixes, points } = readVoyageRecorder(LOG);
  assert.deepEqual(session.climate, { version: "1.5.1", yearLength: 92, customWinds: true, maxWindSpeed: 22 });
  // A fix without a coordinate is left out, and fixes are not track positions.
  assert.equal(fixes.length, 3);
  assert.equal(points.length, 0);
  const plain = ({ id, ...fix }) => (assert.ok(id.startsWith("fix")), fix);
  assert.deepEqual(plain(fixes[0]), { t: 108.5, day: "4", time: "12:30", tool: "quadrant", lat: 31.25, error: 0.75 });
  assert.deepEqual(plain(fixes[1]), { t: 108.55, day: "4", time: "12:33", tool: "sun-compass", lat: 31, error: 1, boat: "Brig", course: 90, knots: 5.2, windFrom: 200, windKnots: 12 });
  assert.equal(fixes[2].lon, -2.25);
});

test("a Climate setting changed during a session reaches the chart", () => {
  const changed = `{"type":"climate","climate":{"version":"1.5.1","yearLength":365,"customWinds":false,"maxWindSpeed":22}}`;
  // In the same run of lines as its session, the session carries it.
  assert.equal(readVoyageRecorder(`${LOG}\n${changed}`).session.climate.yearLength, 365);
  // In a later run, it updates the chart's recording.
  const chart = createChart();
  const set = (recording) => { chart.recording = recording; };
  const add = (key, items) => chart[key].push(...items);
  addRecordingExtras(chart, readVoyageRecorder(LOG), { add, setRecording: set });
  const later = readVoyageRecorder(changed);
  assert.equal(later.session, null);
  addRecordingExtras(chart, later, { add, setRecording: set });
  assert.equal(chart.recording.climate.yearLength, 365);
  assert.equal(chart.recording.game, "g");
  assert.equal(chart.navigatorFixes.length, 3);
});

test("navigator fixes join a chart once and survive saving", () => {
  const chart = createChart();
  const { fixes } = readVoyageRecorder(LOG);
  chart.navigatorFixes.push(...newNavigatorFixes(chart, fixes));
  assert.equal(newNavigatorFixes(chart, fixes).length, 0);
  const saved = sanitizeChart(JSON.parse(JSON.stringify({ ...chart, climateDay: 40 })));
  assert.deepEqual(saved.navigatorFixes, chart.navigatorFixes);
  assert.equal(saved.climateDay, 40);
  assert.equal(sanitizeChart({ ...chart, climateDay: 400 }).climateDay, null);
  // Charts from 0.8.0 kept dead reckoning under "fixes"; those stay dead reckoning.
  assert.deepEqual(sanitizeChart({ fixes: [{ kind: "dr", lat: 30, lon: 1, t: 5 }] }).navigatorFixes, []);
});

test("the navigator's dead reckoning joins a chart once, survives saving and stays apart from the player's", () => {
  const leg = (hour, values) => JSON.stringify({ type: "reckoning", day: 4, hour, source: "virtualcrew", navigator: "Sam", fromLat: 31, fromLon: -2.25, lat: 31.05, lon: -2.2, heading: 45, knots: 5.2, hours: 1.5, error: 0.8, ...values });
  const log = [
    `{"type":"session","day":4,"hour":6,"game":"g"}`,
    leg(12.4958),
    leg(14, { fromLat: 31.05, fromLon: -2.2, lat: 31.1, lon: -2.15 }),
    // A leg missing one of its ends is left out.
    leg(15, { fromLat: undefined })
  ].join("\n");
  const { legs, points, fixes } = readVoyageRecorder(log);
  assert.deepEqual([legs.length, points.length, fixes.length], [2, 0, 0]);
  const { id, ...first } = legs[0];
  // Chartroom at Sea reads the same recording and must give the leg this id, or a synced chart draws it twice.
  assert.equal(id, "leg-108.4958-31.0500--2.2000");
  assert.deepEqual(first, { t: 108.4958, day: "4", time: "12:29", fromLat: 31, fromLon: -2.25, lat: 31.05, lon: -2.2, heading: 45, knots: 5.2, hours: 1.5, error: 0.8, navigator: "Sam" });
  const chart = createChart();
  const apply = { add: (key, items) => chart[key].push(...items), setRecording: () => {} };
  addRecordingExtras(chart, readVoyageRecorder(log), apply);
  addRecordingExtras(chart, readVoyageRecorder(log), apply);
  assert.equal(chart.navigatorTrack.length, 2);
  assert.equal(chart.drPositions.length, 0);
  assert.deepEqual(newNavigatorLegs(createChart(), legs), chart.navigatorTrack);
  assert.deepEqual(sanitizeChart(JSON.parse(JSON.stringify(chart))).navigatorTrack, chart.navigatorTrack);
  assert.deepEqual(sanitizeChart({}).navigatorTrack, []);
  // A leg's name is kept, and a deleted leg stays deleted when the recording is read again.
  chart.navigatorTrack[1].name = "Past the reef";
  assert.equal(sanitizeChart(JSON.parse(JSON.stringify(chart))).navigatorTrack[1].name, "Past the reef");
  removeChartItems(chart, [{ kind: "leg", id: legs[0].id }]);
  addRecordingExtras(chart, readVoyageRecorder(log), apply);
  assert.deepEqual(chart.navigatorTrack.map((item) => item.name), ["Past the reef"]);
  // Only the latest game's legs are kept.
  assert.equal(readVoyageRecorder(`${log}\n{"type":"session","day":1,"hour":6,"game":"h"}`, undefined, { latestGame: true }).legs.length, 0);
});

test("positions past 180 degrees with Border Expander's free sailing are kept, and its wrap stays one stretch", async () => {
  const { trackSegments } = await import("../src/track.mjs");
  const lines = [
    `{"type":"session","day":4,"hour":6,"game":"g"}`,
    `{"type":"position","day":4,"hour":6,"lat":30,"lon":179.8}`,
    `{"type":"position","day":4,"hour":7,"lat":30,"lon":180.4}`,
    `{"type":"position","day":4,"hour":8,"lat":30,"lon":181.0}`,
    `{"type":"note","id":"n1","day":4,"hour":8,"lat":30,"lon":181.0,"text":"past the edge"}`,
    // Border Expander moves the boat round to the other side on waking.
    `{"type":"position","day":4,"hour":9,"lat":30,"lon":-178.9}`
  ].join("\n");
  const { points, notes } = readVoyageRecorder(lines);
  assert.deepEqual(points.map((point) => point.lon), [179.8, 180.4, 181, -178.9]);
  assert.equal(notes[0].lon, 181);
  assert.equal(trackSegments(points).length, 1);
  // They survive saving.
  const chart = createChart();
  chart.track.push(...points);
  assert.equal(sanitizeChart(JSON.parse(JSON.stringify(chart))).track.length, 4);
  // A position more than a whole way round past the edge is still not a place.
  assert.equal(readVoyageRecorder(`{"type":"position","day":4,"hour":6,"lat":30,"lon":400}`).points.length, 0);
});

test("work from a position past 180 degrees: dead reckoning keeps it, and a route from the track lands on the chart", async () => {
  const { createDrPosition } = await import("../src/model.mjs");
  const { trackToRoutePoints } = await import("../src/track.mjs");
  const dr = createDrPosition({ lat: 30.1, lon: 181.2, from: { lat: 30, lon: 181 }, t: 30 });
  assert.ok(dr && dr.lon === 181.2 && dr.from.lon === 181);
  const { points } = readVoyageRecorder([
    `{"type":"session","day":4,"hour":6,"game":"g"}`,
    `{"type":"position","day":4,"hour":6,"lat":30,"lon":179.5}`,
    `{"type":"position","day":4,"hour":8,"lat":30.5,"lon":181}`
  ].join("\n"));
  const route = trackToRoutePoints(points, 0);
  assert.equal(route.length, 2);
  assert.ok(route.every(Boolean));
  assert.equal(route[1].lon, -179);
});

test("wind speed shows on the Windicators anemometer's scale, and older recordings in the game's own speed", async () => {
  const { anemometerWind } = await import("../src/model.mjs");
  const { points } = readVoyageRecorder([
    `{"type":"session","day":4,"hour":6,"game":"g"}`,
    `{"type":"position","day":4,"hour":6,"lat":30,"lon":1,"windFrom":90,"windKnots":38.9,"windSpeed":37.3}`,
    `{"type":"position","day":4,"hour":7,"lat":30.1,"lon":1,"windFrom":90,"windKnots":19.44}`
  ].join("\n"));
  assert.equal(anemometerWind(points[0]), 37.3);
  assert.ok(Math.abs(anemometerWind(points[1]) - 10) < 1e-9);
  assert.equal(anemometerWind({}), null);
});

test("recorded positions start locked", async () => {
  const { parseTrackText } = await import("../src/model.mjs");
  const { points } = readVoyageRecorder(`{"type":"session","day":4,"hour":6,"game":"g"}\n{"type":"position","day":4,"hour":6,"lat":30,"lon":1}`);
  assert.equal(points[0].locked, true);
  assert.equal(parseTrackText("Day: 3\n35.5 -3.2 9.5 270")[0].locked, true);
});

test("a deleted navigator fix stays deleted when the recording is read again", async () => {
  const { removeChartItems } = await import("../src/model.mjs");
  const chart = createChart();
  const { fixes } = readVoyageRecorder(LOG);
  chart.navigatorFixes.push(...newNavigatorFixes(chart, fixes));
  removeChartItems(chart, [{ kind: "fix", id: chart.navigatorFixes[0].id }]);
  assert.equal(chart.navigatorFixes.length, 2);
  assert.equal(newNavigatorFixes(chart, readVoyageRecorder(LOG).fixes).length, 0);
  assert.equal(sanitizeChart(JSON.parse(JSON.stringify(chart))).dismissedFixes.length, 1);
  // A fix saved before fixes had ids keeps the same id each time the chart opens.
  const old = { t: 5, tool: "quadrant", lat: 30, error: 1 };
  assert.equal(sanitizeChart({ navigatorFixes: [old] }).navigatorFixes[0].id, sanitizeChart({ navigatorFixes: [old] }).navigatorFixes[0].id);
});

test("navigator fix per-tool limit keeps only the N most recent fixes for each tool", async () => {
  const { recentNavigatorFixes, shownItems, defaultSettings } = await import("../src/model.mjs");
  const chart = createChart();
  chart.navigatorFixes = [
    { id: "q1", t: 10, tool: "quadrant", lat: 30, error: 1 },
    { id: "q2", t: 20, tool: "quadrant", lat: 31, error: 1 },
    { id: "q3", t: 30, tool: "quadrant", lat: 32, error: 1 },
    { id: "q4", t: 40, tool: "quadrant", lat: 33, error: 1 },
    { id: "c1", t: 15, tool: "chronometer", lon: -4, error: 1 },
    { id: "c2", t: 25, tool: "chronometer", lon: -5, error: 1 },
    { id: "c3", t: 35, tool: "chronometer", lon: -6, error: 1 },
    { id: "s1", t: 12, tool: "sun-compass", lat: 30, error: 1 }
  ];
  const off = defaultSettings();
  assert.equal(shownItems(chart, "fix", chart.layers, off).length, 8);
  const on = { ...off, navigatorFixLimitEnabled: true, navigatorFixLimit: 2 };
  const shown = shownItems(chart, "fix", chart.layers, on);
  assert.deepEqual(shown.map((f) => f.id), ["q3", "q4", "c2", "c3", "s1"]);
  assert.equal(recentNavigatorFixes(chart.navigatorFixes, 3).length, 7);
});

test("navigator fix showLabel: false persists through chart sanitization", () => {
  const chart = sanitizeChart({
    navigatorFixes: [
      { id: "f1", t: 10, tool: "quadrant", lat: 30, error: 1, showLabel: false },
      { id: "f2", t: 20, tool: "quadrant", lat: 31, error: 1 }
    ]
  });
  assert.equal(chart.navigatorFixes[0].showLabel, false);
  assert.equal("showLabel" in chart.navigatorFixes[1], false);
});
