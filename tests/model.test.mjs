import test from "node:test";
import assert from "node:assert/strict";
import {
  bearingDegrees,
  archiveActiveRoute,
  chartItemFocusPoint,
  clusteredLabelIds,
  compassPoint,
  createChart,
  SCHEMA_VERSION,
  defaultOverlay,
  defaultRoutePanel,
  defaultTrackKeyPanel,
  defaultClimateWindsPanel,
  createFeature,
  createLine,
  createMeasure,
  importScrambledSeas,
  islandsShown,
  itemShown,
  trackLayerShown,
  revealLayer,
  shownItems,
  createRoutePoint,
  commonSearchOverlap,
  createSearch,
  createWind,
  exportFile,
  destinationPoint,
  insideSearch,
  searchExtent,
  distanceNm,
  formatDuration,
  featuresToCsv,
  followAnchors,
  importChartData,
  importLegacyMap,
  itemForRef,
  removeChartItems,
  searchesAnsweredBy,
  validateShortcuts,
  defaultShortcuts,
  savedRouteForPoint,
  locationRangeForType,
  parseBearing,
  parseCoordinate,
  parseCoordinateViewer,
  parseTrackText,
  resolveViewLayers,
  sanitizeWorkspace,
  searchAreasOverlap,
  searchEvidenceOpacity,
  searchChartLabel,
  searchIconAnchors,
  searchNameLabelIds,
  searchOverlapGroups,
  setShareViewSettings,
  summarizeRoute,
  tradeWindAt,
  translateChartItems, sanitizeChart
} from "../src/model.mjs";
import { ISLAND_CATALOG, ISLAND_GROUPS, VANILLA_ISLANDS, assignedIsland, islandContains, islandGroup, islandById, islandByName, normalizeIslandName, searchIsland, visibleIsland } from "../src/islands.mjs";
import { LOCATION_ICONS } from "../src/icons.mjs";
import { importedMapIslands, parseScrambledSeasXml } from "../src/scrambled-seas.mjs";
import { readFileSync } from "node:fs";
import { BOAT_CATALOG, assignedBoats, boatById, boatMarkerSize } from "../src/boats.mjs";
import { isLocked, legPieces, setLocked, summarizeRoute as routeSummary } from "../src/model.mjs";

test("parses decimal and degree-minute-second coordinates", () => {
  assert.equal(parseCoordinate("35.5 N", "lat"), 35.5);
  assert.equal(parseCoordinate("3° 30' W", "lon"), -3.5);
  assert.equal(parseCoordinate("-12,25", "lat"), -12.25);
  assert.throws(() => parseCoordinate("91 N", "lat"), /between/);
  assert.throws(() => parseCoordinate("12 E", "lat"), /not valid/);
});

test("uses Sailwind flat-chart distance and north-clockwise bearing", () => {
  const a = { lat: 0, lon: 0 };
  assert.equal(distanceNm(a, { lat: 1, lon: 0 }), 140);
  assert.equal(bearingDegrees(a, { lat: 1, lon: 0 }), 0);
  assert.equal(bearingDegrees(a, { lat: 0, lon: 1 }), 90);
  assert.equal(compassPoint(225), "SW");
  assert.equal(compassPoint(11.25), "NbE", "the compass names all 32 points");
  assert.equal(compassPoint(354), "NbW");
  assert.equal(parseBearing("swbs"), 213.75);
});

test("summarizes route legs and total distance", () => {
  const summary = summarizeRoute([
    { lat: 0, lon: 0 },
    { lat: 0, lon: 1 },
    { lat: 1, lon: 1 }
  ]);
  assert.equal(summary.legs.length, 2);
  assert.equal(summary.totalNm, 280);
  assert.deepEqual(summary.legs.map((leg) => leg.compass), ["E", "N"]);
});

test("parses Coordinate Viewer day, time and wind records", () => {
  const points = parseCoordinateViewer("Day: 12\n35.25 -3.5 6.5 90\n35,5 -3,0\n35.6 -3.1 6.508333 0");
  assert.equal(points.length, 3);
  assert.equal(points[0].day, "12");
  assert.equal(points[0].time, "06:30");
  // The game time keeps its full precision, as absolute hours from day 0.
  assert.equal(points[0].t, 12 * 24 + 6.5);
  assert.ok(Math.abs(points[2].t - (12 * 24 + 6.508333)) < 1e-9);
  // Coordinate Viewer's angle is measured from east, counterclockwise: 90 is a wind blowing north.
  assert.equal(points[0].wind, "N");
  assert.equal(points[0].windDeg, 0);
  assert.equal(points[2].wind, "E");
  assert.equal(points[2].windDeg, 90);
  assert.equal(points[1].lat, 35.5);
  assert.equal(points[1].t, null);
});


test("imports the useful parts of legacy Sailwind Map exports", () => {
  const chart = importLegacyMap({
    points: [{ pos: [2, 3], description: "Rock" }],
    goals: [{ pos: [4, 5], description: "Harbor" }],
    path: [{ pos: [0, 0] }, { pos: [1, 1] }],
    lines: [{ p0: [0, 0], p1: [2, 2], colour: "redline" }]
  });
  assert.equal(chart.features.length, 2);
  assert.equal(chart.route.length, 2);
  assert.equal(chart.segments.length, 1);
  assert.equal(chart.features[1].name, "Harbor");
});

test("assigns fresh identities when importing an exported workspace", () => {
  const chart = createChart({ name: "Seed 7" });
  const imported = importChartData({ activeChartId: chart.id, charts: [chart] });
  assert.equal(imported.length, 1);
  assert.notEqual(imported[0].id, chart.id);
  assert.match(imported[0].name, /imported/);
});

test("sanitizes malformed workspace data into a usable chart", () => {
  const chart = createChart({ name: "Seed 42" });
  const workspace = sanitizeWorkspace({
    activeChartId: "missing",
    layout: { leftWidth: 20, rightWidth: 900, leftOpen: false },
    charts: [{ ...chart, winds: [{ id: "wind", lat: 2, lon: 3, bearing: 450, label: "North sea" }], features: [{ lat: 200, lon: 0 }] }]
  });
  assert.equal(workspace.charts.length, 1);
  assert.equal(workspace.activeChartId, chart.id);
  assert.deepEqual(workspace.charts[0].features, []);
  assert.deepEqual(workspace.charts[0].winds, [{ id: "wind", lat: 2, lon: 3, bearing: 90, label: "North sea", day: "", time: "" }]);
  assert.deepEqual(workspace.layout, { leftWidth: 190, rightWidth: 480, leftOpen: false, rightOpen: true, toolsExpanded: false, toolbarHidden: false });
});

test("quotes CSV fields safely", () => {
  const csv = featuresToCsv([{ name: "Rock, north", lat: 1, lon: 2, day: "", time: "", boatIds: ["vanilla/dhow", "vanilla/cog"], notes: "He said \"shoal\"" }]);
  assert.match(csv, /"Rock, north"/);
  assert.match(csv, /"He said ""shoal"""/);
  assert.match(csv, /show_island,boat_ids,notes/);
  assert.match(csv, /,vanilla\/dhow vanilla\/cog,/);
  assert.doesNotMatch(csv, /boat_corner|show_boat/);
});

test("changes location type by adding or removing an area radius", () => {
  assert.equal(locationRangeForType("location", 42), 0);
  assert.equal(locationRangeForType("area", 42), 42);
  assert.equal(locationRangeForType("area", ""), 10);
});

test("plots a position from course and distance on the flat chart", () => {
  const east = destinationPoint({ lat: 10, lon: 5 }, 90, 140);
  assert.ok(Math.abs(east.lat - 10) < 1e-9);
  assert.ok(Math.abs(east.lon - 6) < 1e-9);
  const back = destinationPoint({ lat: 0, lon: 0 }, 225, distanceNm({ lat: 0, lon: 0 }, { lat: -1, lon: -1 }));
  assert.ok(Math.abs(back.lat + 1) < 1e-9 && Math.abs(back.lon + 1) < 1e-9);
});

test("a chart keeps one measure line that moves and deletes as a whole", () => {
  const chart = createChart();
  const older = createMeasure({ lat: 0, lon: 0 }, { lat: 1, lon: 1 });
  const line = createMeasure({ lat: 2, lon: 3 }, { lat: 4, lon: 7 });
  chart.measures = [older, line, { id: "broken", lat: 1, lon: 1 }];
  const [restored] = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts;
  assert.deepEqual(restored.measures, [line]);
  assert.deepEqual(chartItemFocusPoint("measure", line), { lat: 3, lon: 5 });
  translateChartItems(restored, [{ kind: "measure", id: line.id }], { lat: 1, lon: -1 }, { strict: true });
  assert.deepEqual([restored.measures[0].lat, restored.measures[0].lon, restored.measures[0].end], [3, 2, { lat: 5, lon: 6 }]);
  assert.throws(() => translateChartItems(restored, [{ kind: "measure", id: line.id }], { lat: 86, lon: 0 }, { strict: true }), /outside/, "the far end counts too");
  removeChartItems(restored, [{ kind: "measure", id: line.id }]);
  assert.deepEqual(restored.measures, []);
});

test("a search area covers its compass point and distance margin", () => {
  const search = createSearch({ lat: 0, lon: 0, bearing: parseBearing("SSE"), distanceNm: 140, boatIds: ["vanilla/dhow"] });
  const extent = searchExtent(search);
  assert.equal(extent.nearNm, 126);
  assert.ok(Math.abs(extent.farNm - 154) < 1e-9);
  assert.ok(insideSearch(search, extent.centre));
  assert.ok(insideSearch(search, destinationPoint(search, 157.5 + 11, 150)), "edge of the compass point");
  assert.ok(!insideSearch(search, destinationPoint(search, 157.5 + 12, 140)), "next compass point over");
  assert.ok(!insideSearch(search, destinationPoint(search, 157.5, 120)), "too close");
  const [restored] = sanitizeWorkspace({ charts: [{ ...createChart(), searches: [search, { ...search, distanceNm: 0 }] }] }).charts[0].searches;
  assert.deepEqual(restored, search, "saved searches survive reload; zero-distance ones are dropped");
  assert.deepEqual(assignedBoats(restored).map((boat) => boat.name), ["Dhow"]);
  // Scrambled Seas on large world scales gives missions thousands of miles away.
  const far = { ...search, distanceNm: 12500 };
  assert.equal(sanitizeWorkspace({ charts: [{ ...createChart(), searches: [far] }] }).charts[0].searches[0].distanceNm, 12500, "far searches keep their distance on reload");
});

test("removes stacked fill outside the common solution for matching search areas", () => {
  const first = createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 140 });
  const overlapping = createSearch({ lat: 0.1, lon: 0, bearing: 90, distanceNm: 140 });
  const disjoint = createSearch({ lat: 10, lon: 10, bearing: 90, distanceNm: 140 });
  assert.equal(searchAreasOverlap(first, overlapping), true);
  assert.equal(searchAreasOverlap(first, disjoint), false);
  assert.equal(searchEvidenceOpacity(false), 0.12);
  assert.equal(searchEvidenceOpacity(true), 0, "matching searches keep their lines but do not stack fill outside the common solution");
});

test("focuses search-area list entries on the searched destination rather than their origin", () => {
  const search = createSearch({ lat: 10, lon: 5, bearing: 90, distanceNm: 140 });
  assert.deepEqual(chartItemFocusPoint("search", search), searchExtent(search).centre);
  const location = { lat: 3, lon: 4 };
  assert.equal(chartItemFocusPoint("feature", location), location);
});

test("hides a label only where it would cover another and prefers key landmarks", () => {
  const visible = clusteredLabelIds([
    { id: "west", name: "West", x: 0, y: 0, width: 40 },
    { id: "gold", name: "Gold Rock", x: 30, y: 0, width: 60 },
    { id: "east", name: "East", x: 60, y: 0, width: 40 },
    { id: "far", name: "Far", x: 250, y: 0, width: 30 }
  ]);
  assert.deepEqual([...visible].sort(), ["far", "gold"]);
  const selected = clusteredLabelIds([
    { id: "gold", name: "Gold Rock", x: 0, y: 0, width: 60 },
    { id: "selected", name: "Selected", x: 10, y: 0, width: 55, selected: true }
  ]);
  assert.deepEqual([...selected], ["selected"]);
  const stacked = clusteredLabelIds([
    { id: "senna", name: "Sen’na", x: 0, y: 0, width: 40 },
    { id: "onna", name: "On’na", x: 5, y: 36, width: 36 }
  ]);
  assert.equal(stacked.size, 2, "neighbouring settlements both keep their names when the text has room");
  const semanticPriority = [
    { id: "route", name: "Route day 2", x: 0, y: 0, width: 70, priority: 30 },
    { id: "location", name: "Old Ank Town", x: 10, y: 0, width: 80, priority: 0 }
  ];
  assert.deepEqual([...clusteredLabelIds(semanticPriority)], ["location"]);
});

test("Fire Fish Lagoon islands carry only their own town and rocks", () => {
  const lagoon = ISLAND_CATALOG.filter((island) => island.region === "Fire Fish Lagoon");
  for (const island of lagoon.filter((item) => item.id !== "firefish/fire_fish_islands")) {
    const span = Math.max(island.bounds.maxLon - island.bounds.minLon, island.bounds.maxLat - island.bounds.minLat);
    assert.ok(span < 0.25, `${island.name} stays near its own land`);
    assert.ok(Math.abs(island.bounds.minLon + island.bounds.maxLon) < 1e-4, `${island.name} is drawn around its centre`);
  }
  assert.equal(lagoon.filter((island) => island.partOf === "firefish/fire_fish_islands").length, 9);
  assert.ok(islandById("firefish/fire_fish_islands"), "charts that placed the whole lagoon keep their outline");
  assert.equal(VANILLA_ISLANDS.length, ISLAND_CATALOG.filter((island) => !island.provider).length - 1, "the vanilla map draws the lagoon from its pieces, once");
  // The source map saved Sen'na by the centre of every lagoon rock; the import moves it onto the island.
  const senna = importLegacyMap({ islands: { "firefish/senna": { x: 2.9504, y: 28.1807 } } }).features[0];
  assert.ok(Math.abs(senna.lon - 2.78) < 0.01 && Math.abs(senna.lat - 28.19) < 0.01);
});

test("vanilla map layers start off and trade winds follow the game's zones", () => {
  const layers = createChart().layers;
  assert.deepEqual([layers.vanillaMap, layers.secretIslands, layers.tradeWinds], [false, false, false]);
  assert.deepEqual([layers.measure, layers.islands], [true, true]);
  const chart = createChart();
  chart.layers = { grid: true, vanillaMap: true, tradeWinds: true, measure: false, islands: false };
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].layers;
  assert.deepEqual([restored.vanillaMap, restored.secretIslands, restored.tradeWinds], [true, false, true]);
  assert.deepEqual([restored.measure, restored.islands], [false, false]);
  assert.deepEqual(tradeWindAt(40, 0), { zone: "aestrin", east: 1, north: 0.5 });
  assert.deepEqual(tradeWindAt(31, -10), { zone: "alankh", east: 0.75, north: 0.75 });
  assert.deepEqual(tradeWindAt(31, 5), { zone: "emerald", east: -1, north: -0.5 });
  assert.equal(tradeWindAt(32.5, 5), null);
  assert.equal(tradeWindAt(28, 3), null);
});

test("shows a repeated search name once per connected overlap", () => {
  const first = createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 140, label: "Happy Bay" });
  const second = createSearch({ lat: 0.05, lon: 0, bearing: 90, distanceNm: 140, label: "happy bay" });
  const separate = createSearch({ lat: 20, lon: 20, bearing: 90, distanceNm: 140, label: "Happy Bay" });
  const other = createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 140, label: "Gold Rock" });
  const visible = searchNameLabelIds([first, second, separate, other]);
  assert.equal([first, second].filter((search) => visible.has(search.id)).length, 1);
  assert.equal(visible.has(separate.id), true);
  assert.equal(visible.has(other.id), true);
  assert.equal(searchChartLabel(first, true), "Happy Bay");
  assert.equal(searchChartLabel(first, false), "", "duplicate named searches do not fall back to direction text");
});

test("reinforces only the common overlap of same-named search areas", () => {
  const same = [
    createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 140, label: "Chronos" }),
    createSearch({ lat: 0.02, lon: 0, bearing: 90, distanceNm: 140, label: "chronos" }),
    createSearch({ lat: -0.02, lon: 0, bearing: 90, distanceNm: 140, label: "Chronos" })
  ];
  const touchingDifferentName = createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 140, label: "Siren Song" });
  const groups = searchOverlapGroups([...same, touchingDifferentName]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].map((search) => search.id), same.map((search) => search.id));
  // The island and name are drawn once, where all three meet, by the search that carries the name.
  const anchors = searchIconAnchors([...same, touchingDifferentName]);
  const carried = same.filter((search) => anchors.get(search.id));
  assert.equal(carried.length, 1);
  assert.ok(same.every((search) => insideSearch(search, anchors.get(carried[0].id))), "the shared icon sits inside every search");
  assert.equal(same.filter((search) => anchors.get(search.id) === null).length, 2);
  assert.equal(anchors.has(touchingDifferentName.id), false, "a search on its own keeps its island at its centre");
  // Two wide arcs meet in a curved band whose plain middle would fall in the hole between them.
  const arcs = [0, 0.01].map((lat) => createSearch({ lat, lon: 0, bearing: 0, distanceNm: 100, spreadDeg: 90, tolerancePct: 10, label: "Arc" }));
  assert.ok(arcs.every((search) => insideSearch(search, commonSearchOverlap(arcs))));
});

test("a search area shows a chosen island, or the one it is named after, and keeps the choice", () => {
  const chart = createChart();
  chart.searches.push({ ...createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 50, label: "Dead Cove" }), islandId: "aestrin/aestra_abbey" });
  chart.searches.push({ ...createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 50, label: "Dead Cove" }), showIsland: false });
  chart.searches.push(createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 50, label: "Dead Cove" }));
  const [chosen, none, named] = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].searches;
  assert.equal(searchIsland(chosen).name, "Aestra Abbey");
  assert.equal(searchIsland(none), null);
  assert.equal(searchIsland(named).id, "emerald/dead_cove");
  assert.equal("showIsland" in named, false, "a search without a choice is saved as before");
});

test("a search snapped to a mark follows it and keeps its place when the mark is gone", () => {
  const chart = createChart();
  chart.features.push({ id: "pin", lat: 37, lon: 10.25, name: "Pin" });
  chart.searches.push(createSearch({ lat: 37, lon: 10.25, bearing: 45, distanceNm: 94, anchor: { kind: "feature", id: "pin" } }));
  chart.features[0].lat = 38;
  followAnchors(chart);
  assert.deepEqual([chart.searches[0].lat, chart.searches[0].lon], [38, 10.25]);
  const saved = sanitizeWorkspace({ charts: [JSON.parse(JSON.stringify(chart))] }).charts[0];
  assert.deepEqual(saved.searches[0].anchor, { kind: "feature", id: "pin" });
  chart.features = [];
  followAnchors(chart);
  assert.equal(chart.searches[0].anchor, undefined);
  assert.equal(chart.searches[0].lat, 38);
});

test("reads bearings as degrees or compass points", () => {
  assert.equal(parseBearing("045"), 45);
  assert.equal(parseBearing("270°"), 270);
  assert.equal(parseBearing("ne"), 45);
  assert.equal(parseBearing("360"), 0);
  assert.throws(() => parseBearing("400"), /0–360/);
});

test("wind markers have no distracting default label", () => {
  assert.equal(createWind({ lat: 1, lon: 2, bearing: 90 }).label, "");
  const chart = createChart();
  chart.winds.push({ id: "old-wind", lat: 1, lon: 2, bearing: 90, label: "Trade wind" });
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].winds[0];
  assert.equal(restored.label, "");
});

test("the island library lists islands by group, small islands and mod islands last", () => {
  const groups = ISLAND_CATALOG.map(islandGroup);
  assert.deepEqual([...new Set(groups)], ISLAND_GROUPS, "each group appears once, in menu order");
  const smallIslands = ISLAND_CATALOG.filter((island) => islandGroup(island) === "Small Islands").map((island) => island.name);
  assert.deepEqual(smallIslands, ["Chronos", "Happy Bay", "Mirage Mountain", "Oasis", "Saffron", "Eleann Island", "Rock of Despair"], "ports first, then islands without one");
  assert.equal(islandGroup(islandByName("Oracle")), "Aestrin");
  assert.equal(islandGroup(islandByName("Bone Isle")), "Aestrin");
  assert.equal(islandGroup(islandByName("Isle of Clear Mind")), "Al’Ankh");
  assert.equal(islandByName("Rock of Despair").secret, false);
  const aestrin = ISLAND_CATALOG.filter((island) => islandGroup(island) === "Aestrin").map((island) => island.name);
  assert.deepEqual(aestrin.slice(-2), ["Bone Isle", "Oracle"], "islands without a port follow the ports");
  const bottleneck = islandByName("Bottleneck Isle");
  assert.equal(islandGroup(bottleneck), "Mod Islands");
  assert.equal(VANILLA_ISLANDS.includes(bottleneck), false, "the vanilla map does not draw mod islands");
  assert.equal(islandById("firefish/fire_fish_islands/west_islet"), ISLAND_CATALOG[ISLAND_CATALOG.indexOf(islandById("firefish/fire_fish_islands")) + 1], "lagoon pieces follow the lagoon");
});

test("the island library includes Fluffy's Terra Incognita outlines", () => {
  const terra = ISLAND_CATALOG.filter((island) => island.provider === "Terra Incognita");
  assert.equal(terra.length, 42);
  assert.equal(new Set(terra.map((island) => island.id)).size, 42);
  assert.ok(terra.every((island) => island.id === `terra-incognita/${island.name.toLowerCase().replaceAll(" ", "_")}`));
  assert.ok(terra.every((island) => island.shapes.length && island.shapes.every((shape) => shape.rings.length)));

  const twin = islandById("terra-incognita/twin_13");
  assert.equal(twin.name, "Twin 13");
  assert.equal(islandGroup(twin), "Mod Islands");
  assert.equal(VANILLA_ISLANDS.includes(twin), false);
  assert.equal(islandContains(twin, { lat: 0, lon: 0 }, { lat: -0.0054, lon: -0.00803 }), true,
    "the downloaded replacement fills the transparent hole in the archived Twin 13 image");
});

test("the boat library lists stock boats by region, then each mod together, small to large", () => {
  const names = BOAT_CATALOG.map((boat) => boat.name);
  assert.deepEqual(names.slice(0, 8), ["Dhow", "Sanbuq", "Baghlah (Bigbuq)", "Kakam", "Junk", "Jong", "Cog", "Brig"]);
  const providers = BOAT_CATALOG.slice(8).map((boat) => boat.provider);
  assert.deepEqual(providers.filter((provider, index) => provider !== providers[index - 1]), [...new Set(providers)], "a mod's boats stay together");
  const rank = { Small: 0, Medium: 1, Large: 2 };
  for (const provider of new Set(providers)) {
    const sizes = BOAT_CATALOG.filter((boat) => boat.provider === provider).map((boat) => rank[boat.size]);
    assert.deepEqual(sizes, [...sizes].sort(), `${provider} runs small to large`);
  }
});

test("formats passage times", () => {
  assert.equal(formatDuration(0.5), "30m");
  assert.equal(formatDuration(2.25), "2h 15m");
  assert.equal(formatDuration(27), "1d 3h");
  assert.equal(formatDuration(0), "—");
});

test("bundles the licensed island catalog and matches location names exactly", () => {
  assert.equal(ISLAND_CATALOG.length, 96);
  assert.equal(new Set(ISLAND_CATALOG.map((island) => island.id)).size, 96);
  assert.equal(islandByName("Chronos").region, "Aestrin");
  assert.equal(islandByName("  dead COVE ").id, "emerald/dead_cove");
  const tamarack = islandByName("Tamarack");
  assert.equal(tamarack.id, "tamarack-island/tamarack");
  assert.deepEqual(tamarack.sourceCenter, { lon: 5, lat: 42 });
  assert.deepEqual(tamarack.shapes.map((shape) => shape.kind), [2, 0, 1]);
  const huelva = islandByName("Huelva");
  assert.equal(huelva.id, "age-of-exploration/huelva");
  assert.equal(huelva.provider, "Age of Exploration");
  assert.equal(huelva.port, true);
  assert.deepEqual(huelva.sourceCenter, { lon: -9.83, lat: 37.29 });
  assert.deepEqual(huelva.shapes.map((shape) => shape.kind), [0, 1]);
  assert.equal(VANILLA_ISLANDS.includes(huelva), false);
  const capeMercy = islandByName("Cape Mercy");
  assert.equal(capeMercy.id, "cape-mercy/cape-mercy");
  assert.equal(capeMercy.provider, "Cape Mercy");
  assert.equal(capeMercy.port, true);
  assert.equal(capeMercy.rootName, "Cape Mercy");
  assert.deepEqual(capeMercy.sourceCenter, { lon: -3, lat: 51 });
  assert.deepEqual(capeMercy.shapes.map((shape) => shape.kind), [3, 0]);
  assert.equal(capeMercy.shapes[0].layerKey, "modCapeMercyIce");
  assert.equal(capeMercy.bounds.minLon > -0.06 && capeMercy.bounds.maxLon < 0.06, true, "ice sheet does not inflate island bounds");
  assert.equal(VANILLA_ISLANDS.includes(capeMercy), false);
  const puertoMonteblanco = islandByName("Puerto Monteblanco");
  assert.equal(puertoMonteblanco.id, "tartessian-isles/puerto-monteblanco");
  assert.equal(puertoMonteblanco.provider, "The Tartessian Isles");
  assert.equal(puertoMonteblanco.port, true);
  assert.equal(puertoMonteblanco.rootName, "tartessian puerto_monteblanco");
  assert.deepEqual(puertoMonteblanco.sourceCenter, { lon: -6.2, lat: 36.3 });
  assert.deepEqual(puertoMonteblanco.shapes.map((shape) => shape.kind), [0, 1]);
  assert.equal(VANILLA_ISLANDS.includes(puertoMonteblanco), false);
  assert.equal(normalizeIslandName("Al’Nilem"), normalizeIslandName("Al'Nilem"));
  assert.equal(islandByName("Dead Cove harbor"), null, "partial names do not create surprising silhouettes");
  const feature = { name: "Dead Cove", showIsland: true };
  assert.equal(visibleIsland(feature).id, "emerald/dead_cove");
  feature.showIsland = false;
  assert.equal(visibleIsland(feature), null);
  feature.islandId = "aestrin/aestra_abbey";
  assert.equal(assignedIsland(feature).name, "Aestra Abbey", "an explicit choice wins over the name");
});

test("preserves island assignments and visibility through workspace sanitation", () => {
  const chart = createChart();
  chart.features.push({ id: "island", lat: 1, lon: 2, name: "My cove", notes: "", day: "", time: "", rangeNm: 0, islandId: "emerald/dead_cove", showIsland: false });
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].features[0];
  assert.equal(restored.islandId, "emerald/dead_cove");
  assert.equal(restored.showIsland, false);
});

test("preserves deliberately blank location and rough-area names", () => {
  const chart = createChart();
  chart.features.push({ id: "blank-location", lat: 1, lon: 2, name: "", rangeNm: 0 });
  chart.features.push({ id: "blank-area", lat: 2, lon: 3, name: "", rangeNm: 20 });
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].features;
  assert.deepEqual(restored.map((feature) => feature.name), ["", ""]);
});

test("bundles distinct stock and mod boat markers without Leopard's companion cutter", () => {
  assert.equal(BOAT_CATALOG.length, 30);
  assert.equal(boatById("the-starling/starling").name, "The Starling");
  assert.equal(boatById("the-starling/starling").provider, "The Starling");
  assert.equal(boatById("the-starling/starling").lengthM, 20.0);
  assert.equal(boatById("coastal-craft/lemsteraak").name, "Lemsteraak");
  assert.equal(boatById("coastal-craft/lemsteraak").provider, "Lowland Craft");
  assert.equal(boatById("lowland-craft/heerenjacht").name, "Heerenjacht");
  assert.equal(boatById("lowland-craft/heerenjacht").provider, "Lowland Craft");
  assert.equal(boatById("lowland-craft/heerenjacht").lengthM, 14.4);
  assert.equal(boatById("swan/cutter").name, "Swan Cutter");
  assert.equal(boatById("swan/cutter").provider, "Swan");
  assert.equal(boatById("swan/ships-cutter").name, "Ship's Cutter");
  assert.equal(boatById("swan/ships-cutter").lengthM, 7.7);
  assert.equal(boatById("swan/cygnet").name, "Cygnet");
  assert.equal(boatById("swan/cygnet").lengthM, 20.2);
  assert.equal(boatById("harun/harun-al-rashid").name, "Harun al-Rashid");
  assert.equal(new Set(BOAT_CATALOG.map((boat) => boat.id)).size, BOAT_CATALOG.length);
  assert.equal(BOAT_CATALOG.filter((boat) => boat.provider === "Vanilla").length, 8);
  assert.equal(boatById("dinghies/cutter").name, "Cutter");
  assert.equal(boatById("san-juan/san-juan").name, "San Juan");
  assert.equal(boatById("swan/swan").name, "Swan");
  assert.equal(boatById("age-of-exploration/cagafuego").name, "Cagafuego");
  assert.equal(boatById("age-of-exploration/cagafuego").lengthM, 43.3);
  assert.equal(BOAT_CATALOG.some((boat) => boat.id === "hms-leopard/cutter"), false);
  assert.equal(new Set(BOAT_CATALOG.map((boat) => JSON.stringify(boat.profile))).size, BOAT_CATALOG.length, "each catalog boat has its own profile");
});

test("scales markers by physical length without making the smallest boats illegible", () => {
  const cutter = boatMarkerSize(boatById("dinghies/cutter"));
  const dhow = boatMarkerSize(boatById("vanilla/dhow"));
  const happyBay = boatMarkerSize(boatById("happy-bay/boat"));
  const jong = boatMarkerSize(boatById("vanilla/jong"));
  const clipper = boatMarkerSize(boatById("shattered-seas/clipper"));
  const leopard = boatMarkerSize(boatById("hms-leopard/leopard"));
  assert.ok(cutter.width < dhow.width && dhow.width < happyBay.width);
  assert.ok(happyBay.width < jong.width && jong.width < clipper.width && clipper.width < leopard.width);
  assert.ok(jong.width / dhow.width >= 1.5, "a large Jong is clearly larger than a small Dhow");
  assert.ok(cutter.width >= 20, "the Cutter remains readable on the chart");
  assert.ok(leopard.width <= 54, "the Leopard does not overwhelm nearby chart marks");
  assert.ok(cutter.height < leopard.height);
});

test("uses recognizable sail and structure features instead of ambiguous open brackets", () => {
  const cog = boatById("vanilla/cog").profile;
  assert.deepEqual(cog.rigs.map((entry) => entry.type), ["square", "staysail"]);
  assert.equal(cog.foredeck, undefined);
  assert.equal(cog.cabin, undefined);
  assert.ok(cog.structures?.length, "the Cog's raised stern is a closed silhouette");

  const happyBay = boatById("happy-bay/boat").profile;
  assert.deepEqual(happyBay.rigs.map((entry) => entry.type), ["junk", "junk", "staysail"]);
  assert.equal(happyBay.roof, undefined);
  assert.equal(happyBay.cabin, undefined);
  assert.ok(happyBay.structures?.length, "the Happy Bay deckhouse is a closed silhouette");
});

test("a place keeps several boats, and older single boats carry over", () => {
  const chart = createChart();
  chart.features.push({ id: "port", lat: 3, lon: 4, name: "Port", boatId: "old-chronian/aelasyl", boatCorner: "nw", showBoat: false });
  chart.features.push({ id: "harbour", lat: 4, lon: 5, name: "Harbour", boatIds: ["vanilla/dhow", "vanilla/cog", "vanilla/dhow", ""] });
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].features;
  assert.deepEqual(restored[0].boatIds, ["old-chronian/aelasyl"]);
  assert.equal(restored[0].boatId, undefined);
  assert.equal(restored[0].boatCorner, undefined);
  assert.deepEqual(assignedBoats(restored[1]).map((boat) => boat.name), ["Dhow", "Cog"], "duplicates and blanks are dropped");
});

test("a circumnavigation route crosses the chart edge the short way", () => {
  const route = [{ lat: 20, lon: 178 }, { lat: 20, lon: -178 }, { lat: 22, lon: -176 }];
  const flat = routeSummary(route);
  assert.ok(Math.abs(flat.legs[0].nm - 356 * 140) < 1e-6, "a flat chart goes the long way");
  const round = routeSummary(route, true);
  const [across, onward] = round.legs;
  assert.ok(Math.abs(across.nm - 4 * 140) < 1e-6);
  assert.ok(Math.abs(across.bearing - 90) < 1e-9, "heading east across the edge");
  assert.deepEqual(across.end, { lat: 20, lon: 182 });
  assert.deepEqual(across.mid, { lat: 20, lon: 180 });
  assert.deepEqual(legPieces(across), [[route[0], { lat: 20, lon: 180 }], [{ lat: 20, lon: -180 }, route[1]]], "drawn out to the edge and in from the other");
  const [out, back] = legPieces(routeSummary([{ lat: 0, lon: 170 }, { lat: 10, lon: -170 }], true).legs[0]);
  assert.deepEqual([out[1], back[0]], [{ lat: 5, lon: 180 }, { lat: 5, lon: -180 }], "both sides cross at the same latitude");
  assert.equal(onward.end, route[2], "a leg within the chart is unchanged");
  assert.deepEqual(legPieces(onward), [[route[1], route[2]]]);
  const west = routeSummary([{ lat: 0, lon: -170 }, { lat: 0, lon: 170 }], true).legs[0];
  assert.ok(Math.abs(west.nm - 20 * 140) < 1e-6);
  assert.ok(Math.abs(west.bearing - 270) < 1e-9, "heading west across the edge");
  assert.equal(sanitizeWorkspace({ charts: [{ ...createChart(), circumnavigation: true }] }).charts[0].circumnavigation, true);
  assert.equal(createChart().circumnavigation, false);
});

test("locked items stay in place until unlocked", () => {
  const chart = createChart();
  const free = createRoutePoint({ lat: 1, lon: 1 });
  const held = createRoutePoint({ lat: 2, lon: 2 });
  chart.route.push(free, held);
  chart.winds.push(createWind({ lat: 3, lon: 3, bearing: 90 }));
  const refs = [{ kind: "route", id: free.id }, { kind: "route", id: held.id }];
  setLocked(chart, [refs[1], { kind: "wind", id: chart.winds[0].id }], true);
  translateChartItems(chart, [...refs, { kind: "wind", id: chart.winds[0].id }], { lat: 1, lon: 1 });
  assert.deepEqual([free.lat, held.lat, chart.winds[0].lat], [2, 2, 3]);
  assert.ok(isLocked(chart, refs[1]) && !isLocked(chart, refs[0]));
  const [restored] = sanitizeWorkspace({ charts: [chart] }).charts;
  assert.equal(restored.route[1].locked, true, "the lock is saved");
  assert.equal(restored.route[0].locked, undefined);
  setLocked(chart, refs, false);
  translateChartItems(chart, refs, { lat: 1, lon: 0 });
  assert.deepEqual([free.lat, held.lat], [3, 3]);
});

test("imports island placements from the empty-sea legacy format", () => {
  const chart = importLegacyMap({ islands: { "emerald/dead_cove": { x: 4.5, y: 31.25 }, missing: { x: 0, y: 0 } } });
  assert.equal(chart.features.length, 1);
  assert.deepEqual(chart.features[0], {
    id: chart.features[0].id,
    lat: 31.25,
    lon: 4.5,
    name: "Dead Cove",
    notes: "",
    day: "",
    time: "",
    rangeNm: 0,
    islandId: "emerald/dead_cove",
    showIsland: true
  });
  assert.equal(islandById(chart.features[0].islandId).name, "Dead Cove");
});

test("translates a mixed selection by one exact shared delta", () => {
  const chart = createChart();
  chart.features.push({ id: "a", lat: 10, lon: 20, name: "A" }, { id: "b", lat: 12, lon: 24, name: "B" });
  chart.route.push({ id: "r", lat: 8, lon: 18, name: "" });
  chart.winds.push(createWind({ lat: 6, lon: 16, bearing: 45 }));
  translateChartItems(chart, [{ kind: "feature", id: "a" }, { kind: "feature", id: "b" }, { kind: "route", id: "r" }, { kind: "wind", id: chart.winds[0].id }], { lat: 1, lon: -2 }, { strict: true });
  assert.deepEqual(chart.features.map(({ lat, lon }) => [lat, lon]), [[11, 18], [13, 22]]);
  assert.deepEqual([chart.route[0].lat, chart.route[0].lon], [9, 16]);
  assert.deepEqual([chart.winds[0].lat, chart.winds[0].lon], [7, 14]);
  assert.throws(() => translateChartItems(chart, [{ kind: "feature", id: "a" }], { lat: 100, lon: 0 }, { strict: true }), /outside/);
});

test("archives the active route and preserves waypoint notes", () => {
  const chart = createChart();
  chart.route.push(
    createRoutePoint({ lat: 1, lon: 2, name: "Departure", notes: "Wait for daylight" }),
    createRoutePoint({ lat: 3, lon: 4, name: "Turn", notes: "Avoid shoal" })
  );
  const archived = archiveActiveRoute(chart);
  assert.equal(chart.route.length, 0);
  assert.equal(chart.savedRoutes.length, 1);
  assert.equal(archived.points[1].notes, "Avoid shoal");
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0];
  assert.equal(restored.savedRoutes[0].points[0].notes, "Wait for daylight");
});

test("moves anchored searches once with their owner and detaches them when moved alone", () => {
  const chart = createChart();
  chart.features.push({ id: "port", lat: 2, lon: 3, name: "Port" });
  chart.searches.push(createSearch({ lat: 2, lon: 3, bearing: 90, distanceNm: 100, anchor: { kind: "feature", id: "port" } }));
  const search = chart.searches[0];
  translateChartItems(chart, [{ kind: "feature", id: "port" }, { kind: "search", id: search.id }], { lat: 1, lon: 1 });
  assert.deepEqual([search.lat, search.lon], [3, 4]);
  assert.deepEqual(search.anchor, { kind: "feature", id: "port" });
  translateChartItems(chart, [{ kind: "search", id: search.id }], { lat: 1, lon: 0 });
  assert.deepEqual([search.lat, search.lon], [4, 4]);
  assert.equal(search.anchor, undefined);
  assert.equal(itemForRef(chart, { kind: "search", id: search.id }), search);
});

function chartWithSavedRoute() {
  const chart = createChart();
  chart.route.push(createRoutePoint({ lat: 0, lon: 0 }), createRoutePoint({ lat: 1, lon: 1 }), createRoutePoint({ lat: 2, lon: 0 }));
  const route = archiveActiveRoute(chart);
  return { chart, route };
}

test("saved routes and their waypoints stay selectable after saving", () => {
  const { chart, route } = chartWithSavedRoute();
  const [first] = route.points;
  assert.equal(itemForRef(chart, { kind: "saved-route", id: route.id }), route);
  assert.equal(itemForRef(chart, { kind: "saved-point", id: first.id }), first);
  assert.equal(savedRouteForPoint(chart, first.id), route);
  assert.deepEqual(chartItemFocusPoint("saved-route", route), { lat: 1, lon: 0.5 });
  assert.equal(route.hidden, false);
});

test("moving a saved route moves every waypoint, while a waypoint can move alone", () => {
  const { chart, route } = chartWithSavedRoute();
  translateChartItems(chart, [{ kind: "saved-route", id: route.id }], { lat: 1, lon: 2 });
  assert.deepEqual(route.points.map(({ lat, lon }) => [lat, lon]), [[1, 2], [2, 3], [3, 2]]);
  translateChartItems(chart, [{ kind: "saved-point", id: route.points[1].id }], { lat: -1, lon: 0 });
  assert.deepEqual(route.points.map(({ lat }) => lat), [1, 1, 3]);
});

test("deleting saved waypoints removes an emptied route", () => {
  const { chart, route } = chartWithSavedRoute();
  removeChartItems(chart, [{ kind: "saved-point", id: route.points[0].id }]);
  assert.equal(route.points.length, 2);
  removeChartItems(chart, route.points.map((point) => ({ kind: "saved-point", id: point.id })));
  assert.deepEqual(chart.savedRoutes, []);
  const second = chartWithSavedRoute();
  removeChartItems(second.chart, [{ kind: "saved-route", id: second.route.id }]);
  assert.deepEqual(second.chart.savedRoutes, []);
});

test("a search drawn from a waypoint stays locked to it after the route is saved", () => {
  const chart = createChart();
  const waypoint = createRoutePoint({ lat: 5, lon: 5 });
  chart.route.push(waypoint);
  chart.searches.push(createSearch({ lat: 5, lon: 5, bearing: 90, distanceNm: 50, anchor: { kind: "route", id: waypoint.id } }));
  archiveActiveRoute(chart);
  assert.deepEqual(chart.searches[0].anchor, { kind: "saved-point", id: waypoint.id });
  translateChartItems(chart, [{ kind: "saved-point", id: waypoint.id }], { lat: 1, lon: 0 });
  assert.equal(chart.searches[0].lat, 6);
  const restored = sanitizeWorkspace({ charts: [chart] }).charts[0];
  assert.deepEqual(restored.searches[0].anchor, { kind: "saved-point", id: waypoint.id });
});

test("keeps a saved route hidden through workspace sanitation", () => {
  const { chart, route } = chartWithSavedRoute();
  route.hidden = true;
  assert.equal(sanitizeWorkspace({ charts: [chart] }).charts[0].savedRoutes[0].hidden, true);
});

const fixture = async (name) => JSON.parse(await (await import("node:fs/promises")).readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

test("imports a single-chart export written by Chartroom 0.4.15", async () => {
  const [chart] = importChartData(await fixture("chartroom-0.4.15-chart.json"));
  assert.equal(chart.name, "Fixture Sea (imported)");
  assert.equal(chart.seed, "4815");
  assert.deepEqual(chart.features.map((feature) => feature.name), ["Dead Cove", ""]);
  assert.equal(chart.features[1].rangeNm, 25);
  assert.deepEqual(chart.features[1].boatIds, ["vanilla/dhow"]);
  assert.equal(chart.savedRoutes[0].points[1].notes, "Avoid shoal");
  assert.equal(chart.savedRoutes[0].hidden, false);
  assert.equal(chart.route[0].name, "Next leg");
  assert.equal(chart.searches[0].label, "Gold Rock");
  assert.equal(chart.winds[0].label, "Trades");
  assert.equal(chart.track[0].wind, "NE 4");
});

test("imports a whole-workspace backup written by Chartroom 0.4.15", async () => {
  const charts = importChartData(await fixture("chartroom-0.4.15-backup.json"));
  assert.equal(charts.length, 1);
  assert.equal(charts[0].features.length, 2);
});

test("opens a 0.4.15 workspace file unchanged apart from new defaults", async () => {
  const saved = await fixture("chartroom-0.4.15-backup.json");
  const workspace = sanitizeWorkspace(saved);
  assert.equal(workspace.activeChartId, saved.activeChartId);
  assert.equal(workspace.layout.leftWidth, 300);
  // A single boat becomes the first of a location's boats.
  const expected = saved.charts[0].features.map(({ boatId, boatCorner, showBoat, ...feature }) => boatId ? { ...feature, boatIds: [boatId] } : feature);
  assert.deepEqual(workspace.charts[0].features, expected);
});

test("labelled exports round-trip every chart item", async () => {
  const [original] = importChartData(await fixture("chartroom-0.4.15-chart.json"));
  const file = JSON.parse(JSON.stringify(exportFile([original])));
  assert.equal(file.format, "sailwind-chartroom");
  assert.ok(Number.isInteger(file.version));
  const [copy] = importChartData(file);
  const { id, name, ...rest } = copy;
  const { id: originalId, name: originalName, ...originalRest } = original;
  assert.notEqual(id, originalId);
  assert.deepEqual(rest, originalRest);
});

test("refuses files from a newer Chartroom instead of dropping what it cannot read", () => {
  assert.throws(() => importChartData({ format: "sailwind-chartroom", version: SCHEMA_VERSION + 1, charts: [createChart()] }), /newer version of Chartroom/);
  assert.throws(() => importChartData({ format: "sailwind-chartroom", version: 1, charts: [] }), /no charts/);
});

test("CSV text that a spreadsheet would run as a formula is neutralized", () => {
  const csv = featuresToCsv([{ name: "=HYPERLINK(\"x\")", lat: -12.5, lon: -3, day: "", time: "", notes: "@cmd" }]);
  const [, row] = csv.split("\r\n");
  assert.ok(row.startsWith(`"'=HYPERLINK(""x"")",-12.5,-3,`));
  assert.ok(row.endsWith(",'@cmd"));
});

test("tool shortcuts are single unique keys that leave Fit and Islands alone", async () => {
  assert.equal(validateShortcuts({ ...defaultShortcuts(), location: "K" }).location, "k");
  assert.throws(() => validateShortcuts({ ...defaultShortcuts(), location: "r" }), /can't share R/);
  assert.throws(() => validateShortcuts({ ...defaultShortcuts(), wind: "f" }), /fit the chart/);
  assert.throws(() => validateShortcuts({ ...defaultShortcuts(), wind: "" }), /Add wind/);
  const restored = sanitizeWorkspace({ charts: [createChart()], settings: { shortcuts: { location: "r" }, checkForUpdates: false, skippedUpdate: "0.6", interfaceSize: 137, theme: "neon", appearance: "dusk", searchPoints: 12 } });
  assert.deepEqual(restored.settings, { shortcuts: defaultShortcuts(), favouriteBrushes: [], collapsedItemGroups: ["hidden"], itemSort: "oldest", checkForUpdates: false, skippedUpdate: "0.6", tutorialSeen: false, interfaceSize: 0, theme: "chartroom", appearance: "system", paperTexture: "theme", sharpCorners: false, customColors: {}, searchPoints: 16, clearReachedAreas: true, navigatorFixLimitEnabled: false, navigatorFixLimit: 3, seasonCalendar: "climate", iconSize: "normal", shareViewSettings: false, followGameChart: true, followDesktopChart: true, sharedViewLayers: null, trackKey: false, recorderKeys: null, overlay: defaultOverlay(), routePanel: defaultRoutePanel(), trackKeyPanel: defaultTrackKeyPanel(), climateWindsPanel: defaultClimateWindsPanel(), climateWindsColourblind: false, rightClickTool: "", toolbarPosition: "left", routeShowSailMaster: true, routeShowGameClock: true, routeShowCircumnavigation: true, dimUnselectedSameType: true, dimUnselectedOpacity: 35 });
  assert.equal(sanitizeWorkspace({ charts: [createChart()], settings: { searchPoints: 8 } }).settings.searchPoints, 8);
  // 64 was a choice before 0.9.0.
  assert.equal(sanitizeWorkspace({ charts: [createChart()], settings: { searchPoints: 64 } }).settings.searchPoints, 32);
  assert.equal(sanitizeWorkspace({ charts: [createChart()], settings: { theme: "sailwind", appearance: "dark" } }).settings.theme, "sailwind");
  assert.equal(sanitizeWorkspace({ charts: [createChart()], settings: { theme: "vellum", paperTexture: "subtle", sharpCorners: true } }).settings.sharpCorners, true);
  assert.deepEqual(sanitizeWorkspace({ charts: [createChart()], settings: { customColors: { "vellum:dark": { panel: "#2A1F18", accent: "bad", unknown: "#112233" }, "bogus:dark": { panel: "#112233" } } } }).settings.customColors, { "vellum:dark": { panel: "#2a1f18" } });
  assert.equal(sanitizeWorkspace({ charts: [createChart()], settings: { interfaceSize: 150 } }).settings.interfaceSize, 150);
});

test("plotted track position from navigator fixes hides them and restores them on delete", () => {
  const chart = sanitizeWorkspace({
    charts: [{
      ...createChart(),
      navigatorFixes: [
        { id: "fix-1", t: 30, day: "1", time: "06:00", tool: "quadrant", lat: 32, error: 0.5, hidden: true },
        { id: "fix-2", t: 30.5, day: "1", time: "06:30", tool: "chronometer", lon: -4, error: 0.5, hidden: true }
      ],
      track: [
        { id: "track-plotted", lat: 32.1, lon: -4.1, t: 30.5, source: "plotted", event: "mark", fromFixes: ["fix-1", "fix-2"] }
      ]
    }]
  }).charts[0];
  assert.equal(shownItems(chart, "fix").length, 0);
  assert.equal(shownItems(chart, "track").length, 1);
  removeChartItems(chart, [{ kind: "track", id: "track-plotted" }]);
  assert.equal(shownItems(chart, "fix").length, 2);
});

test("resolving a named search answers every search with that name, ignoring case", () => {
  const named = (label) => createSearch({ lat: 0, lon: 0, bearing: 90, distanceNm: 50, label });
  const searches = [named("Chronos"), named(" chronos "), named("Other"), named(""), named("")];
  assert.deepEqual(searchesAnsweredBy(searches, searches[0]), searches.slice(0, 2));
  assert.deepEqual(searchesAnsweredBy(searches, searches[3]), [searches[3]]);
});

test("release notes become plain heading, bullet and text lines", async () => {
  const { releaseNoteLines } = await import("../src/format.mjs");
  assert.deepEqual(releaseNoteLines("## Added\r\n- **Tides** from [the wiki](https://example.com/x)\n\nPlain `code`"), [
    { kind: "heading", text: "Added" },
    { kind: "bullet", text: "Tides from the wiki (https://example.com/x)" },
    { kind: "text", text: "Plain code" }
  ]);
});

test("View layers hide each kind of chart item, and adding one shows its layer again", () => {
  const chart = createChart();
  chart.features.push({ id: "spot", lat: 0, lon: 0, rangeNm: 0 }, { id: "area", lat: 0, lon: 0, rangeNm: 5 });
  chart.layers.locations = false;
  assert.deepEqual(shownItems(chart, "feature").map((item) => item.id), ["area"]);
  chart.layers.locationIslands = false;
  assert.equal(islandsShown(chart, "feature", chart.features[0]), false);
  assert.equal(islandsShown(chart, "feature", chart.features[1]), true, "rough areas have their own island setting");
  chart.layers.islands = false;
  assert.equal(islandsShown(chart, "search", {}), false, "Island outlines hides every island");
  chart.layers.routes = false;
  chart.savedRoutes.push({ id: "trip", name: "Trip", hidden: false, points: [{ id: "p", lat: 0, lon: 0 }] });
  assert.deepEqual([shownItems(chart, "saved-route"), shownItems(chart, "saved-point")], [[], []]);
  chart.layers.routes = true;
  chart.layers.savedRoutes = false;
  assert.deepEqual(shownItems(chart, "saved-route"), [], "old routes hide on their own");
  revealLayer(chart, "saved-point", {});
  assert.equal(chart.layers.savedRoutes, true);
  chart.layers.routes = false;
  chart.layers.measure = false;
  assert.equal(itemShown(chart, "line", { color: "red" }), false, "kept lines sit under the measure line");
  chart.layers.measure = true;
  chart.layers.blueLines = false;
  assert.deepEqual([itemShown(chart, "line", { color: "red" }), itemShown(chart, "line", { color: "blue" })], [true, false], "each colour hides on its own");
  revealLayer(chart, "line", { color: "blue" });
  assert.equal(chart.layers.blueLines, true);
  revealLayer(chart, "feature", chart.features[0]);
  revealLayer(chart, "route", {});
  assert.deepEqual([chart.layers.locations, chart.layers.routes, chart.layers.areas], [true, true, true]);
});

test("kept lines read web map and older Chartroom lines, in three colours", () => {
  const chart = createChart();
  chart.segments = [
    { id: "old", a: { lat: 1, lon: 2 }, b: { lat: 3, lon: 4 }, color: "ink" },
    { id: "map", lat: 0, lon: 0, end: { lat: 1, lon: 1 }, color: "greenline" }
  ];
  const [restored] = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts;
  assert.deepEqual(restored.segments, [
    { id: "old", lat: 1, lon: 2, end: { lat: 3, lon: 4 }, color: "red" },
    { id: "map", lat: 0, lon: 0, end: { lat: 1, lon: 1 }, color: "green" }
  ]);
  const kept = createLine(createMeasure({ lat: 0, lon: 0 }, { lat: 2, lon: 2 }), "blue");
  assert.deepEqual([kept.end, kept.color], [{ lat: 2, lon: 2 }, "blue"]);
  translateChartItems(restored, [{ kind: "line", id: "old" }], { lat: 1, lon: 0 });
  assert.deepEqual([restored.segments[0].lat, restored.segments[0].end.lat], [2, 4]);
});

test("waypoints and winds keep a day and time", () => {
  const chart = createChart();
  chart.route.push({ id: "r", lat: 0, lon: 0, day: "3", time: "14:00" });
  chart.winds.push({ id: "w", lat: 0, lon: 0, bearing: 90, day: "4", time: "06:30" });
  const [restored] = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts;
  assert.deepEqual([restored.route[0].day, restored.route[0].time, restored.winds[0].day, restored.winds[0].time], ["3", "14:00", "4", "06:30"]);
});

// A scramble file as Scrambled Seas' XmlSerializer writes it: island N moved N degrees east and one south.
function scrambleXml(count) {
  const vectors = Array.from({ length: count }, (_, index) => `    <Vector3>
      <x>${(index + 1) * 9000}</x>
      <y>0</y>
      <z>-9000</z>
    </Vector3>`).join("\r\n");
  return ['<?xml version="1.0" encoding="utf-8"?>', '<ScrambledSeasSaveContainer xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    "  <version>60</version>", "  <worldScramblerSeed>-42</worldScramblerSeed>", "  <borderExpander>1</borderExpander>",
    "  <archOffsets />", "  <islandOffsets>", vectors, "  </islandOffsets>", "</ScrambledSeasSaveContainer>"].join("\r\n");
}

test("a linked chart keeps the save's map after reload independently of its recording", async () => {
  const { mapIslands, cloneChartAsStandalone } = await import("../src/model.mjs");
  const chart = createChart();
  chart.layers.vanillaMap = true;
  chart.gameRef = { gameId: "save", itemId: 1, layout: { kind: "scrambled", islandOffsets: [9000, -18000] } };
  const centre = islandById("alankh/gold_rock_city").sourceCenter;
  const goldRock = (target = sanitizeWorkspace({ charts: [chart] }).charts[0]) => mapIslands(target)
    .find(({ island }) => island.id === "alankh/gold_rock_city").centre;
  assert.ok(Math.abs(goldRock().lon - centre.lon - 1) < 1e-4);
  assert.ok(Math.abs(goldRock().lat - centre.lat + 2) < 1e-4);
  const standalone = cloneChartAsStandalone(chart);
  assert.equal(standalone.gameRef, null);
  assert.ok(Math.abs(goldRock(standalone).lon - centre.lon - 1) < 1e-4);
  assert.ok(Math.abs(goldRock(standalone).lat - centre.lat + 2) < 1e-4);
  chart.recording = { world: { kind: "scrambled" }, islandOffsets: [9000, 9000] };
  chart.gameRef.layout = { kind: "vanilla" };
  assert.deepEqual(goldRock(), centre);
  chart.gameRef.layout = { kind: "scrambled", islandOffsets: [9000] };
  assert.ok(Math.abs(goldRock().lat - centre.lat - 1) < 1e-4);
});

test("gameRef.layout overrides conflicting or absent recording/scramble data and rejects malformed offsets", async () => {
  const { mapIslands, cloneChartAsStandalone, sanitizeGameRef } = await import("../src/model.mjs");
  const centre = islandById("alankh/gold_rock_city").sourceCenter;
  const goldRock = (chart) => mapIslands(chart).find(({ island }) => island.id === "alankh/gold_rock_city").centre;

  // Malformed layouts are dropped instead of replacing a valid map with broken offsets.
  for (const bad of [
    { kind: "scrambled", islandOffsets: [] },
    { kind: "scrambled", islandOffsets: [9000, 9000, 9000] },
    { kind: "scrambled", islandOffsets: [9000, Number.NaN] }
  ]) {
    assert.equal(sanitizeGameRef({ gameId: "save", itemId: 1, layout: bad }).layout, undefined);
  }

  // A vanilla recording on a live scrambled save (e.g. after importing a chart) cannot un-scramble the map.
  const chart = createChart();
  chart.layers.vanillaMap = true;
  chart.recording = { game: "save", world: { kind: "vanilla" } };
  chart.gameRef = { gameId: "save", itemId: 1, layout: { kind: "scrambled", islandOffsets: [9000, -18000] } };
  const loaded = sanitizeWorkspace({ charts: [chart] }).charts[0];
  assert.ok(Math.abs(goldRock(loaded).lon - centre.lon - 1) < 1e-4);
  assert.ok(Math.abs(goldRock(loaded).lat - centre.lat + 2) < 1e-4);

  // Cloning a chart whose recording is already scrambled keeps its existing recording offsets unchanged.
  const withRecording = createChart();
  withRecording.layers.vanillaMap = true;
  withRecording.recording = { game: "save", world: { kind: "scrambled" }, islandOffsets: [18000, 0] };
  withRecording.gameRef = { gameId: "save", itemId: 1, layout: { kind: "scrambled", islandOffsets: [9000, -18000] } };
  const cloned = cloneChartAsStandalone(withRecording);
  assert.deepEqual(cloned.recording.islandOffsets, [18000, 0]);
  assert.ok(Math.abs(goldRock(cloned).lon - centre.lon - 2) < 1e-4);
});

test("a Scrambled Seas save moves each Fire Fish Lagoon islet with the island it belongs to", () => {
  // Island N moves N degrees east: the West Islet is part of Sen'na (28), the South Island of Fire Fish Town (26).
  const chart = importScrambledSeas(parseScrambledSeasXml(scrambleXml(67)));
  const moved = (id) => chart.scramble.islands.find((island) => island.id === id).lon - islandById(id).sourceCenter.lon;
  assert.ok(Math.abs(moved("firefish/fire_fish_islands/west_islet") - 28) < 1e-4);
  assert.ok(Math.abs(moved("firefish/fire_fish_islands/south_island") - 26) < 1e-4);
});

test("a Scrambled Seas save moves each island by its own offset", () => {
  const chart = importScrambledSeas(parseScrambledSeasXml(scrambleXml(68)));
  assert.equal(chart.seed, "-42");
  assert.equal(chart.layers.vanillaMap, true, "the map shows the imported world");
  assert.equal(chart.layers.expandedWinds, true, "the save says Border Expander was installed");
  const goldRock = islandById("alankh/gold_rock_city").sourceCenter;
  const moved = (id) => chart.scramble.islands.find((island) => island.id === id);
  assert.deepEqual(moved("alankh/gold_rock_city"), { id: "alankh/gold_rock_city", notes: "", lat: Math.round((goldRock.lat - 1) * 1e5) / 1e5, lon: Math.round((goldRock.lon + 1) * 1e5) / 1e5 });
  const fireFish = islandById("firefish/fire_fish_town").sourceCenter;
  assert.ok(Math.abs(moved("firefish/fire_fish_town").lon - (fireFish.lon + 26)) < 1e-4, "island 26 is Fire Fish Town");
  const map = importedMapIslands(chart);
  assert.ok(map.some(({ island }) => island.id === "better-ports/bottleneck"), "island 67 is Better Ports' Bottleneck Isle");
  assert.ok(map.some(({ island }) => island.id === "age-of-exploration/huelva"), "island 68 is Age of Exploration's Huelva");
  const restored = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0];
  assert.deepEqual(restored.scramble, chart.scramble);
  const old = sanitizeWorkspace({ charts: [{ ...createChart(), scramble: { islands: { "alankh/oasis": { lat: 1, lon: 2 } } } }] }).charts[0];
  assert.deepEqual(old.scramble.islands, [{ id: "alankh/oasis", lat: 1, lon: 2, notes: "" }], "0.6.10 charts keep their world");
  const shown = sanitizeWorkspace({ charts: [{ ...createChart(), layers: { vanillaMap: true }, scramble: { islands: { "alankh/oasis": { lat: 1, lon: 2 } } } }] }).charts[0].layers;
  assert.equal(shown.vanillaMap, true, "and show it on the map");
});

test("shared map settings keep the imported wind default until the user chooses one", () => {
  const world = importScrambledSeas(parseScrambledSeasXml(scrambleXml(67)));
  const workspace = sanitizeWorkspace({ charts: [createChart(), world] });
  setShareViewSettings(workspace, true);
  const [plain, scrambled] = workspace.charts;
  assert.equal(resolveViewLayers(plain, workspace.settings).expandedWinds, false);
  assert.equal(resolveViewLayers(scrambled, workspace.settings).expandedWinds, true);

  workspace.settings.sharedViewLayers.expandedWinds = false;
  const restored = sanitizeWorkspace(JSON.parse(JSON.stringify(workspace)));
  const [, restoredWorld] = restored.charts;
  const shared = resolveViewLayers(restoredWorld, restored.settings);
  assert.equal(shared.expandedWinds, false);
  assert.ok(shownItems(restoredWorld, "map-island", shared).length > 0, "each chart keeps its own Scrambled Seas map setting");
  restoredWorld.layers.vanillaMap = false;
  assert.deepEqual(shownItems(restoredWorld, "map-island", resolveViewLayers(restoredWorld, restored.settings)), []);
  restoredWorld.layers.vanillaMap = true;
  setShareViewSettings(restored, false);
  assert.equal(resolveViewLayers(restoredWorld, restored.settings).expandedWinds, true);
  assert.ok(shownItems(restoredWorld, "map-island").length > 0);
});

test("an imported map's islands take notes and can be removed, but stay where the world put them", () => {
  const chart = importScrambledSeas(parseScrambledSeasXml(scrambleXml(67)));
  const oasis = itemForRef(chart, { kind: "map-island", id: "alankh/oasis" });
  const before = { lat: oasis.lat, lon: oasis.lon };
  translateChartItems(chart, [{ kind: "map-island", id: oasis.id }], { lat: 1, lon: 1 });
  assert.deepEqual({ lat: oasis.lat, lon: oasis.lon }, before);
  chart.layers.vanillaMap = false;
  assert.equal(itemShown(chart, "map-island", oasis), false);
  removeChartItems(chart, [{ kind: "map-island", id: oasis.id }]);
  assert.equal(itemForRef(chart, { kind: "map-island", id: oasis.id }), null);
});

test("a Scrambled Seas preset without island positions explains what to import instead", () => {
  const preset = parseScrambledSeasXml(readFileSync(new URL("./fixtures/scrambled-seas-preset.xml", import.meta.url), "utf8"));
  assert.deepEqual([preset.seed, preset.offsets], [123456789, []]);
  assert.throws(() => importScrambledSeas(preset), /ExternalSave/);
  assert.throws(() => parseScrambledSeasXml("<other />"), /not a Scrambled Seas world/);
});

test("Border Expander adds southern trade winds to a scrambled world", () => {
  assert.equal(tradeWindAt(28, 3), null, "the game has no trade wind south of 30°N");
  assert.equal(tradeWindAt(-10, 0, true).zone, "southEasterly");
  assert.equal(tradeWindAt(-40, 0, true).zone, "southWesterly");
  assert.equal(tradeWindAt(20, 0, true), null);
  assert.equal(tradeWindAt(31, 5, true).zone, "emerald");
});

test("parses Voyage Recorder logs, splitting at sessions and skipping unreadable lines", () => {
  const text = [
    '{"type":"header","format":"voyage-recorder","version":1,"mod":"0.1.0","slot":1}',
    '{"type":"session","day":12,"hour":7.25}',
    '{"type":"position","day":12,"hour":7.25,"lat":31.5,"lon":-1.5,"event":"start","boat":"medi medium","course":214.3,"knots":5.8,"windFrom":90,"windKnots":11.2,"future":1}',
    '{"type":"position","day":12,"hour":8,"lat":31.4,"lon":-1.6,"event":"mark"}',
    '{"type":"session","day":3,"hour":6}',
    '{"type":"position","day":3,"hour":6,"lat":30,"lon":-2,"boat":"Odd Boat"}',
    '{"type":"position","day":3,"ho'
  ].join("\n");
  const points = parseTrackText(text);
  assert.equal(points.length, 3);
  assert.equal(points[0].t, 12 * 24 + 7.25);
  assert.equal(points[0].boat, "Brig");
  assert.equal(points[0].course, 214.3);
  assert.equal(points[0].knots, 5.8);
  assert.equal(points[0].event, "start");
  // Wind from the east blows toward the west.
  assert.equal(points[0].windDeg, 270);
  assert.equal(points[0].newSession, true);
  assert.equal(points[1].newSession, undefined);
  assert.equal(points[1].boat, undefined);
  assert.equal(points[1].event, "mark", "a location recorded with the key");
  assert.equal(points[2].newSession, true);
  assert.equal(points[2].boat, "Odd Boat");
  // Coordinate Viewer text still goes to its own reader.
  assert.equal(parseTrackText("Day: 3\n40.1 0.5 9.5 90").length, 1);
});

test("Voyage Recorder logs keep only the latest game in the save slot when asked", async () => {
  const { readVoyageRecorder } = await import("../src/model.mjs");
  const at = (day, lat) => `{"type":"position","day":${day},"hour":8,"lat":${lat},"lon":-1}`;
  const port = (name) => `{"type":"port","day":4,"hour":9,"port":"${name}","island":1,"lat":30,"lon":-2}`;
  const mission = '{"type":"mission","day":4,"hour":10,"origin":"Old Port","originIsland":1,"originLat":30,"originLon":-2,"destination":"Fort Aestrin","destinationIsland":15,"heading":22.5,"points":16,"miles":214}';
  const text = [
    '{"type":"session","day":2,"hour":6,"game":"aaaa"}', at(2, 11), port("Old Port"), mission,
    '{"type":"session","day":5,"hour":6,"game":"aaaa"}', at(5, 12),
    '{"type":"session","day":1,"hour":7,"game":"bbbb"}', at(1, 21), port("New Port"),
    '{"type":"session","day":2,"ho'
  ].join("\n");
  const all = readVoyageRecorder(text);
  assert.equal(all.newGames, 1);
  assert.deepEqual(all.points.map((point) => point.lat), [11, 12, 21], "without latestGame everything is read");
  const latest = readVoyageRecorder(text, undefined, { latestGame: true });
  assert.equal(latest.newGames, 1);
  assert.deepEqual(latest.points.map((point) => point.lat), [21]);
  assert.equal(latest.points[0].newSession, true);
  assert.deepEqual(latest.ports.map((visit) => visit.port), ["New Port"]);
  assert.deepEqual(latest.missions, [], "the earlier game's missions are left behind");
  // A log from before game ids, then the first game with one: the sessions without ids are an earlier game.
  const updated = readVoyageRecorder([
    '{"type":"session","day":0,"hour":10}', at(0, 10), port("Old Port"),
    '{"type":"session","day":3,"hour":5}', at(3, 11),
    '{"type":"session","day":0,"hour":9,"game":"aaaa"}', at(0, 20)
  ].join("\n"), undefined, { latestGame: true });
  assert.deepEqual([updated.newGames, updated.points.map((point) => point.lat), updated.ports], [1, [20], []]);
  // Sessions without ids only, as Voyage Recorder 0.1.8 wrote, are one game.
  const legacy = readVoyageRecorder([at(1, 10), '{"type":"session","day":1,"hour":6}', at(1, 11)].join("\n"), undefined, { latestGame: true });
  assert.deepEqual([legacy.newGames, legacy.points.length], [0, 2]);
  // Following carries the game across runs of lines, so a new game shows in a later run.
  const carry = { newSession: false };
  assert.equal(readVoyageRecorder(['{"type":"session","day":2,"hour":6,"game":"aaaa"}', at(2, 11)].join("\n"), carry).newGames, 0);
  assert.equal(readVoyageRecorder(at(2, 12), carry).newGames, 0);
  const next = readVoyageRecorder(['{"type":"session","day":1,"hour":6,"game":"bbbb"}', at(1, 30)].join("\n"), carry);
  assert.deepEqual([next.newGames, next.points[0].newSession], [1, true]);
});

test("Coordinate Viewer and Voyage Recorder positions show and hide separately", () => {
  const chart = createChart();
  const viewer = parseTrackText("Day: 3\n40.1 0.5 9.5 90");
  const recorder = parseTrackText('{"type":"position","day":3,"hour":10,"lat":40.2,"lon":0.6}');
  chart.track.push(...viewer, ...recorder);
  const shown = () => shownItems(chart, "track").length;
  assert.equal(shown(), 2);
  chart.layers.trackCoordinateViewer = false;
  assert.equal(shown(), 1);
  chart.layers.trackVoyageRecorder = false;
  assert.equal(shown(), 0);
  revealLayer(chart, "track", recorder[0]);
  assert.deepEqual(shownItems(chart, "track"), recorder);
});

test("recorded track lines start shown and keep an explicit hidden choice", () => {
  const chart = createChart();
  delete chart.layers.trackLines;
  const defaulted = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0];
  assert.equal(defaulted.layers.trackLines, true);
  defaulted.layers.trackLines = false;
  const hidden = sanitizeWorkspace({ activeChartId: defaulted.id, charts: [defaulted] }).charts[0];
  assert.equal(hidden.layers.trackLines, false);
});

test("Voyage Recorder location choices hide whole positions, not Coordinate Viewer or race markers", () => {
  const chart = createChart();
  const viewer = { id: "viewer", lat: 1, lon: 1 };
  const automatic = { id: "automatic", lat: 1, lon: 2, source: "voyage" };
  const manual = { id: "manual", lat: 1, lon: 3, source: "voyage", event: "mark" };
  const race = { id: "race", lat: 1, lon: 4, source: "voyage", event: "race-start" };

  const shown = () => [viewer, automatic, manual, race].map((point) => itemShown(chart, "track", point));
  assert.deepEqual(shown(), [true, true, true, true]);
  chart.layers.trackVoyageAutomaticLocations = false;
  assert.deepEqual(shown(), [true, false, true, true]);
  chart.layers.trackVoyageManualLocations = false;
  assert.deepEqual(shown(), [true, false, false, true]);
  assert.equal(trackLayerShown(chart, race), true);
  chart.layers.trackVoyageRecorder = false;
  assert.deepEqual(shown(), [true, false, false, false]);
});

test("Voyage Recorder location choices start shown and keep explicit hidden choices", () => {
  const chart = createChart();
  delete chart.layers.trackVoyageAutomaticLocations;
  delete chart.layers.trackVoyageManualLocations;
  const defaulted = sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0];
  assert.deepEqual([defaulted.layers.trackVoyageAutomaticLocations, defaulted.layers.trackVoyageManualLocations], [true, true]);
  defaulted.layers.trackVoyageAutomaticLocations = false;
  defaulted.layers.trackVoyageManualLocations = false;
  const hidden = sanitizeWorkspace({ activeChartId: defaulted.id, charts: [defaulted] }).charts[0];
  assert.deepEqual([hidden.layers.trackVoyageAutomaticLocations, hidden.layers.trackVoyageManualLocations], [false, false]);
});

test("Voyage Recorder ports and missions become locations and search areas, once", async () => {
  const { readVoyageRecorder } = await import("../src/model.mjs");
  const { applyMarks, discoveredMarks } = await import("../src/discoveries.mjs");
  const { islandById } = await import("../src/islands.mjs");
  const log = [
    '{"type":"port","day":4,"hour":9.5,"port":"Gold Rock City","island":1,"lat":45.16,"lon":27.59,"portLat":45.14,"portLon":27.68,"offsetLat":14,"offsetLon":32.5}',
    '{"type":"mission","day":4,"hour":10,"origin":"Gold Rock City","originIsland":1,"originLat":45.14,"originLon":27.68,"destination":"Fort Aestrin","destinationIsland":15,"heading":22.5,"points":16,"miles":214}',
    '{"type":"mission","day":4,"hour":10,"origin":"Gold Rock City","originIsland":1,"originLat":45.14,"originLon":27.68,"destination":"Fort Aestrin","destinationIsland":15,"heading":22.5,"points":16,"miles":214}',
    '{"type":"mission","day":4,"hour":10,"origin":"Gold Rock City","originIsland":1,"originLat":45.14,"originLon":27.68,"destination":"Senna","destinationIsland":28,"approxLat":31.5,"approxLon":-3,"decimals":1}',
    '{"type":"mission","day":4,"hour":10,"origin":"Senna","originIsland":28,"originLat":31.5,"originLon":-3,"destination":"Gold Rock City","destinationIsland":1,"heading":180,"points":16,"miles":90}'
  ].join("\n");
  const found = readVoyageRecorder(log);
  assert.equal(found.points.length, 0);
  const chart = createChart();
  // A search drawn by hand for the port, written differently, and an unrelated one.
  chart.searches.push(createSearch({ lat: 46.6, lon: 26.9, bearing: 157.5, distanceNm: 232, label: "gold rock  CITY" }));
  chart.searches.push(createSearch({ lat: 46.6, lon: 26.9, bearing: 180, distanceNm: 300, label: "Oasis" }));
  const marks = discoveredMarks(chart, found);
  // The island goes where an imported Scrambled Seas world would put it: its outline's centre moved by its offset.
  const centre = islandById("alankh/gold_rock_city").sourceCenter;
  assert.deepEqual(marks.features.map((feature) => [feature.name, feature.lat, feature.lon, feature.islandId ?? "", feature.rangeNm]),
    [["Gold Rock City", centre.lat + 14, centre.lon + 32.5, "alankh/gold_rock_city", 0], ["Senna", 31.5, -3, "", 9.9]]);
  assert.deepEqual(marks.answered, [chart.searches[0].id], "the port answers its own search only");
  assert.deepEqual(marks.searches.map((search) => [search.label, search.bearing, search.distanceNm, search.spreadDeg]), [["Fort Aestrin", 22.5, 214, 11.25]],
    "Gold Rock City, reached, gets no search");
  applyMarks(chart, marks);
  assert.deepEqual(chart.searches.map((search) => search.label), ["Oasis", "Fort Aestrin"]);
  const again = discoveredMarks(chart, found);
  assert.deepEqual([again.features, again.searches, again.cleared, again.answered], [[], [], [], []], "reading the same log again changes nothing");
});

test("a recording's game clock (TimeScale) sets the chart's miles, so its missions land where the game means", async () => {
  const { readVoyageRecorder, searchExtent, useGameClock } = await import("../src/model.mjs");
  const { applyMarks, discoveredMarks } = await import("../src/discoveries.mjs");
  const log = [
    '{"type":"session","day":1,"hour":7,"game":"g","world":{"kind":"vanilla"},"clock":100}',
    '{"type":"mission","day":1,"hour":8,"origin":"Here","originLat":0,"originLon":0,"destination":"There","heading":90,"points":16,"miles":70,"clock":50}'
  ].join("\n");
  const found = readVoyageRecorder(log);
  assert.equal(found.clock, 50, "the latest clock the recording gives");
  assert.equal(readVoyageRecorder('{"type":"session","day":1,"hour":7,"game":"g"}').clock, null, "older recordings give no clock");
  const chart = createChart();
  chart.clockPercent = found.clock;
  applyMarks(chart, discoveredMarks(chart, found));
  try {
    useGameClock(chart.clockPercent);
    const { centre } = searchExtent(chart.searches[0]);
    assert.ok(Math.abs(centre.lon - 1) < 0.01 && Math.abs(centre.lat) < 0.01, `70 miles at 50% landed at ${centre.lon}° instead of 1°`);
  } finally {
    useGameClock(100);
  }
});

test("a port reached removes the rough areas marked for it and charts the island", async () => {
  const { discoveredMarks, applyMarks } = await import("../src/discoveries.mjs");
  const chart = createChart();
  const area = createFeature({ lat: 31, lon: -3, name: "senna", rangeNm: 20 });
  const other = createFeature({ lat: 30, lon: -2, name: "Oasis", rangeNm: 20 });
  chart.features.push(area, other);
  const marks = discoveredMarks(chart, { ports: [{ port: "Senna", island: 28, lat: 31.2, lon: -2.9 }] });
  assert.deepEqual(marks.cleared, [area.id]);
  applyMarks(chart, marks);
  assert.deepEqual(chart.features.map((feature) => [feature.name, feature.lat, feature.lon, feature.rangeNm, feature.islandId ?? ""]),
    [["Oasis", 30, -2, 20, ""], ["Senna", 31.2, -2.9, 0, "firefish/senna"]]);
});

test("a location placed or named by hand answers the search areas and rough areas for it", async () => {
  const { answeredByLocation, removeAnswered } = await import("../src/discoveries.mjs");
  const chart = createChart();
  const byName = createSearch({ lat: 30, lon: -4, bearing: 45, distanceNm: 80, label: "Dragon CLiffs" });
  const byIsland = Object.assign(createSearch({ lat: 29, lon: -5, bearing: 90, distanceNm: 60 }), { islandId: "firefish/senna" });
  const elsewhere = createSearch({ lat: 28, lon: -6, bearing: 10, distanceNm: 40, label: "Oasis" });
  const rough = createFeature({ lat: 31, lon: -3, name: "dragon cliffs", rangeNm: 20 });
  chart.searches.push(byName, byIsland, elsewhere);
  chart.features.push(rough);
  const location = createFeature({ lat: 31.1, lon: -3.1, name: "Dragon Cliffs", islandId: "firefish/senna" });
  const marks = answeredByLocation(chart, location);
  assert.deepEqual([marks.answered, marks.cleared], [[byName.id, byIsland.id], [rough.id]]);
  removeAnswered(chart, marks);
  assert.deepEqual([chart.searches.map((search) => search.label), chart.features.length], [["Oasis"], 0]);
  // A rough area and an encounter with the same name are not the place itself.
  chart.searches.push(byName);
  const answers = (feature) => answeredByLocation(chart, feature).answered.length;
  assert.equal(answers(createFeature({ lat: 31, lon: -3, name: "Dragon Cliffs", rangeNm: 10 })), 0);
  assert.equal(answers(createFeature({ lat: 31, lon: -3, name: "Dragon Cliffs", icon: Object.keys(LOCATION_ICONS)[0] })), 0);
});

test("with clearing turned off, a port reached keeps its areas and still becomes a location", async () => {
  const { discoveredMarks } = await import("../src/discoveries.mjs");
  const chart = createChart();
  chart.features.push(createFeature({ lat: 31, lon: -3, name: "Senna", rangeNm: 20 }));
  chart.searches.push(createSearch({ lat: 30, lon: -4, bearing: 45, distanceNm: 80, label: "Senna" }));
  const marks = discoveredMarks(chart, { ports: [{ port: "Senna", island: 28, lat: 31.2, lon: -2.9 }] }, { clearReached: false });
  assert.deepEqual([marks.cleared, marks.answered], [[], []]);
  assert.deepEqual(marks.features.map((feature) => [feature.name, feature.rangeNm]), [["Senna", 0]]);
});

test("Voyage Recorder unnumbered landfall at Tamarack charts the full outline once in vanilla or scrambled worlds", async () => {
  const { discoveredMarks, applyMarks } = await import("../src/discoveries.mjs");
  const { readVoyageRecorder } = await import("../src/model.mjs");
  for (const world of [{ kind: "vanilla" }, { kind: "scrambled", seed: 42 }]) {
    const log = [
      JSON.stringify({ type: "session", day: 0, hour: 9, game: "g1", world }),
      JSON.stringify({ type: "landfall", day: 0, hour: 9.2, source: "unnumbered", islandId: "Dalkey Island (Martello Tower)", lat: 41.999, lon: 5.0002, islandLat: 42, islandLon: 5 }),
      JSON.stringify({ type: "landfall", day: 0, hour: 10.1, source: "unnumbered", islandId: "Dalkey Island (Martello Tower)", lat: 41.98, lon: 4.975, islandLat: 42, islandLon: 5 })
    ].join("\n");
    const parsed = readVoyageRecorder(log);
    const chart = createChart();
    applyMarks(chart, discoveredMarks(chart, parsed));
    assert.equal(chart.features.length, 1);
    assert.equal(chart.features[0].name, "Tamarack");
    assert.equal(chart.features[0].islandId, "tamarack-island/tamarack");
    assert.equal(chart.features[0].showIsland, true);
    assert.deepEqual([chart.features[0].lat, chart.features[0].lon], [42, 5]);
  }
});

test("the map shows where a recording's Scrambled Seas world put the islands, and Terra Incognita's on their own layer", async () => {
  const { readVoyageRecorder, mapIslands, terraIncognitaRecorded } = await import("../src/model.mjs");
  const { terraOutlineAtYaw } = await import("../src/mod-islands.mjs");
  // Every island one degree south of where the game puts it.
  const islandOffsets = Array.from({ length: 42 }, () => [0, -9000]).flat();
  const session = { type: "session", day: 1, hour: 6, game: "g1", world: { kind: "scrambled", seed: 5, layout: "00ff" }, islandOffsets,
    terraIncognita: { seed: 42, version: "0.1.2", islands: [
      { id: "terra incognita Atoll (route) #12", name: "Atoll (route) #12", prefab: "atoll_17", yaw: 90, lat: 31, lon: 2 },
      { id: "terra incognita Mesa (route) #13", lat: 32, lon: 3 }] } };
  const chart = createChart();
  assert.equal(terraIncognitaRecorded(chart), false, "a chart without a Terra Incognita recording has nothing to show");
  chart.recording = readVoyageRecorder(JSON.stringify(session)).session;
  assert.equal(terraIncognitaRecorded(chart), true);
  assert.deepEqual(sanitizeWorkspace({ activeChartId: chart.id, charts: [chart] }).charts[0].recording, chart.recording, "a chart keeps its recording's islands");
  assert.deepEqual(mapIslands(chart), [], "the map starts hidden");

  chart.layers.vanillaMap = true;
  assert.ok(mapIslands(chart).every(({ kind }) => kind === "scrambled"), "a scrambled recording shows its world in place of the vanilla map");
  const oracle = mapIslands(chart).find(({ island }) => island.id === "aestrin/oracle");
  assert.equal(oracle.centre.lat, Math.round((islandById("aestrin/oracle").sourceCenter.lat - 1) * 1e5) / 1e5);
  assert.ok(!mapIslands(chart).some(({ island }) => island.secret), "secret islands wait for their switch");
  chart.layers.secretIslands = true;
  assert.ok(mapIslands(chart).some(({ island }) => island.id === "aestrin/bone_isle"));

  chart.layers.vanillaMap = false;
  chart.layers.terraIncognita = true;
  const terra = mapIslands(chart);
  assert.equal(terra.length, 1, "an island whose variant wasn't recorded has no outline");
  assert.deepEqual([terra[0].name, terra[0].centre], ["Atoll #12", { lat: 31, lon: 2 }]);
  assert.deepEqual(terra[0].island.bounds, terraOutlineAtYaw(islandById("terra-incognita/atoll_17"), 90).bounds, "turned as the game turned it");

  chart.recording = readVoyageRecorder(JSON.stringify({ ...session, game: "g2", terraIncognita: undefined, world: { kind: "vanilla" } })).session;
  assert.equal(terraIncognitaRecorded(chart), false);
  assert.deepEqual(mapIslands(chart), [], "a later game without them shows none");
  chart.layers.vanillaMap = true;
  assert.ok(mapIslands(chart).length && mapIslands(chart).every(({ kind }) => kind === "vanilla"), "and a vanilla game shows the vanilla map");
});

test("charts from before the single map layer keep showing the map they had", () => {
  const scramble = { islands: [{ id: "alankh/oasis", lat: 1, lon: 2 }] };
  const [scrambled, vanilla, older] = sanitizeWorkspace({ charts: [
    { ...createChart(), scramble, layers: { vanillaMap: false, secretIslands: false, importedMap: true, scrambledSecrets: true, terraIncognita: false } },
    { ...createChart(), layers: { vanillaMap: true, secretIslands: false, importedMap: false, scrambledSecrets: true, terraIncognita: false } },
    // The Scrambled Seas map's switch did nothing on a vanilla chart.
    { ...createChart(), layers: { importedMap: true, secretIslands: true, terraIncognita: false } }] }).charts;
  assert.deepEqual([scrambled.layers.vanillaMap, scrambled.layers.secretIslands], [true, true], "the Scrambled Seas map and its secrets carry over");
  assert.deepEqual([vanilla.layers.vanillaMap, vanilla.layers.secretIslands], [true, false], "the vanilla map keeps its own secrets switch");
  assert.deepEqual([older.layers.vanillaMap, older.layers.secretIslands], [false, true]);
  for (const chart of [scrambled, vanilla, older]) assert.ok(!("importedMap" in chart.layers) && !("scrambledSecrets" in chart.layers));
  const again = sanitizeWorkspace(JSON.parse(JSON.stringify({ charts: [{ ...vanilla, layers: { ...vanilla.layers, vanillaMap: false } }] }))).charts[0];
  assert.equal(again.layers.vanillaMap, false, "after that the player's choices stay");
});

test("a search toward an island a map shows hides until a landfall answers it", async () => {
  const { readVoyageRecorder } = await import("../src/model.mjs");
  const { answeredByLocation, applyMarks, discoveredMarks } = await import("../src/discoveries.mjs");
  const lines = (world, extra = {}) => [
    { type: "session", day: 1, hour: 6, game: "g1", world, ...extra },
    { type: "mission", day: 1, hour: 7, source: "capital", origin: "Fort Aestrin", originIsland: 15, originLat: 40.3, originLon: 1.5, destination: "Oracle", destinationIsland: 23, heading: 90, points: 32, miles: 120 },
    { type: "mission", day: 1, hour: 7, source: "capital", origin: "Fort Aestrin", originIsland: 15, originLat: 40.3, originLon: 1.5, destination: "Bone Isle", destinationIsland: 36, heading: 135, points: 32, miles: 150 }
  ].map((line) => JSON.stringify(line)).join("\n");

  const vanilla = createChart();
  const found = readVoyageRecorder(lines({ kind: "vanilla" }));
  vanilla.recording = found.session;
  applyMarks(vanilla, discoveredMarks(vanilla, found));
  const [oracle, bone] = vanilla.searches;
  assert.deepEqual([oracle.islandId, bone.islandId, oracle.recorded], ["aestrin/oracle", "aestrin/bone_isle", true], "a recorded search knows its island");
  assert.ok(itemShown(vanilla, "search", oracle) && itemShown(vanilla, "search", bone));
  vanilla.layers.vanillaMap = true;
  assert.equal(itemShown(vanilla, "search", oracle), false, "the vanilla map shows Oracle, so its search hides");
  assert.equal(itemShown(vanilla, "search", bone), true, "a secret island's search stays while its island is hidden");
  vanilla.layers.secretIslands = true;
  assert.equal(itemShown(vanilla, "search", bone), false);
  assert.equal(vanilla.searches.length, 2, "hidden searches stay on the chart");
  assert.deepEqual(answeredByLocation(vanilla, { name: "Oracle", islandId: "aestrin/oracle" }).answered, [oracle.id], "and a landfall still answers them");
  vanilla.layers.vanillaMap = false;
  assert.equal(itemShown(vanilla, "search", oracle), true, "turning the map off shows the search again");
  const drawn = createChart();
  drawn.searches.push(createSearch({ lat: 40, lon: 1, bearing: 90, distanceNm: 100, label: "oracle" }));
  drawn.layers.vanillaMap = true;
  assert.equal(itemShown(drawn, "search", drawn.searches[0]), true, "a search the player drew stays in sight");

  const scrambled = createChart();
  const islandOffsets = Array.from({ length: 42 }, () => [9000, 0]).flat();
  const recorded = readVoyageRecorder(lines({ kind: "scrambled", seed: 5, layout: "00ff" }, { islandOffsets }));
  scrambled.recording = recorded.session;
  applyMarks(scrambled, discoveredMarks(scrambled, recorded));
  scrambled.layers.vanillaMap = true;
  assert.deepEqual(scrambled.searches.map((search) => itemShown(scrambled, "search", search)), [false, true], "the map shows where the world put Oracle, and secret islands wait for their switch");
  scrambled.layers.secretIslands = true;
  assert.ok(scrambled.searches.every((search) => !itemShown(scrambled, "search", search)));
});

test("a voyage carries its game's Terra Incognita islands, and comparing it draws them", async () => {
  const { buildVoyageFile, parseVoyageFile } = await import("../src/voyages.mjs");
  const { createComparison, mapIslands, readVoyageRecorder } = await import("../src/model.mjs");
  const terraIncognita = { seed: 42, islands: [{ id: "terra incognita Atoll (route) #12", prefab: "atoll_17", yaw: 0, lat: 31, lon: 2 }] };
  const log = [
    { type: "session", day: 1, hour: 6, game: "g1", world: { kind: "vanilla" }, terraIncognita },
    { type: "position", day: 1, hour: 6, lat: 30, lon: 1 },
    { type: "position", day: 1, hour: 7, lat: 30.1, lon: 1.1 }
  ].map((line) => JSON.stringify(line)).join("\n");
  const sailed = createChart();
  const found = readVoyageRecorder(log);
  sailed.track = found.points;
  sailed.recording = found.session;
  const file = parseVoyageFile(JSON.parse(JSON.stringify(buildVoyageFile(sailed, { from: 0, to: 1 }))));
  assert.deepEqual(file.terraIncognita, terraIncognita);

  const other = createChart();
  other.comparisons.push(createComparison(file));
  other.layers.terraIncognita = true;
  assert.deepEqual(mapIslands(other).map(({ name }) => name), ["Atoll #12"]);
  other.comparisons[0].shown = false;
  assert.deepEqual(mapIslands(other), [], "a hidden voyage hides its islands");
  other.comparisons[0].shown = true;
  other.recording = sailed.recording;
  assert.equal(mapIslands(other).length, 1, "the same game's islands are drawn once");
});

test("Show map draws a mod island only while its own switch is on, even when Voyage Recorder reports the mod", async () => {
  const { mapIslands, readVoyageRecorder } = await import("../src/model.mjs");
  const plain = createChart();
  plain.layers.vanillaMap = true;
  assert.equal(mapIslands(plain).some(({ island }) => island.id === "tamarack-island/tamarack" || island.id === "age-of-exploration/huelva" || island.id === "better-ports/bottleneck" || island.id === "cape-mercy/cape-mercy" || island.id === "tartessian-isles/puerto-monteblanco"), false);

  plain.layers.modBottleneck = true;
  plain.layers.modCapeMercy = true;
  plain.layers.modHuelva = true;
  plain.layers.modTartessianIsles = true;
  plain.layers.modTamarack = true;
  assert.deepEqual(mapIslands(plain).find(({ island }) => island.id === "better-ports/bottleneck")?.centre, { lon: 3.27618, lat: 31.1206 });
  assert.deepEqual(mapIslands(plain).find(({ island }) => island.id === "cape-mercy/cape-mercy")?.centre, { lon: -3, lat: 51 });
  assert.deepEqual(mapIslands(plain).find(({ island }) => island.id === "age-of-exploration/huelva")?.centre, { lon: -9.83, lat: 37.29 });
  assert.deepEqual(mapIslands(plain).find(({ island }) => island.id === "tartessian-isles/puerto-monteblanco")?.centre, { lon: -6.2, lat: 36.3 });
  assert.deepEqual(mapIslands(plain).find(({ island }) => island.id === "tamarack-island/tamarack")?.centre, { lon: 5, lat: 42 });
  plain.layers.vanillaMap = false;
  assert.deepEqual(mapIslands(plain).map(({ island }) => island.id).sort(),
    ["age-of-exploration/huelva", "better-ports/bottleneck", "cape-mercy/cape-mercy", "tamarack-island/tamarack", "tartessian-isles/puerto-monteblanco"],
    "mod islands show independently of Show map");
  plain.layers.modBottleneck = false;
  plain.layers.modCapeMercy = false;
  plain.layers.modHuelva = false;
  plain.layers.modTartessianIsles = false;
  plain.layers.modTamarack = false;
  assert.equal(mapIslands(plain).length, 0);

  const vanilla = createChart();
  vanilla.layers.vanillaMap = true;
  vanilla.recording = readVoyageRecorder(JSON.stringify({
    type: "session", day: 0, hour: 9, game: "g1", world: { kind: "vanilla" },
    plugins: [
      { guid: "com.dixiecapt.sailwind.martellotower", name: "Tamarack Island", version: "0.22.19" },
      { guid: "com.winter.ageofexploration", name: "Age of Exploration", version: "0.3.0" }
    ]
  })).session;
  const isModIsland = ({ island }) => island.id === "tamarack-island/tamarack" || island.id === "age-of-exploration/huelva";
  assert.equal(mapIslands(vanilla).some(isModIsland), false, "a recording that used the mods doesn't reveal their islands");
  vanilla.layers.modTamarack = true;
  vanilla.layers.modHuelva = true;
  const vanillaShown = mapIslands(vanilla);
  assert.deepEqual(vanillaShown.find(({ island }) => island.id === "tamarack-island/tamarack")?.centre, { lon: 5, lat: 42 });
  assert.deepEqual(vanillaShown.find(({ island }) => island.id === "age-of-exploration/huelva")?.centre, { lon: -9.83, lat: 37.29 });

  const scrambled = createChart();
  scrambled.layers.vanillaMap = true;
  const islandOffsets = Array.from({ length: 68 }, (_, i) => i === 67 ? [9000, -9000] : [0, 0]).flat();
  scrambled.recording = readVoyageRecorder(JSON.stringify({
    type: "session", day: 0, hour: 9, game: "g2", world: { kind: "scrambled", seed: 7 },
    islandOffsets,
    plugins: [
      { guid: "com.dixiecapt.sailwind.martellotower", name: "Tamarack Island", version: "0.22.19" },
      { guid: "com.winter.ageofexploration", name: "Age of Exploration", version: "0.3.0" }
    ]
  })).session;
  assert.equal(mapIslands(scrambled).some(({ island }) => isModIsland({ island }) || island.id === "better-ports/bottleneck"), false,
    "a scrambled world's mod islands wait for their own switches too");
  scrambled.layers.modTamarack = true;
  scrambled.layers.modHuelva = true;
  const scrambledShown = mapIslands(scrambled);
  assert.equal(scrambledShown.some(({ island }) => island.id === "better-ports/bottleneck"), false, "Bottleneck Isle stays hidden while only Huelva and Tamarack are on");
  assert.deepEqual(scrambledShown.find(({ island }) => island.id === "tamarack-island/tamarack")?.centre, { lon: 5, lat: 42 });
  const huelvaMatches = scrambledShown.filter(({ island }) => island.id === "age-of-exploration/huelva");
  assert.equal(huelvaMatches.length, 1, "Huelva is not duplicated when already in the scrambled map");
  assert.deepEqual(huelvaMatches[0].centre, { lon: -8.83, lat: 36.29 });

  const imported = createChart();
  imported.layers.vanillaMap = true;
  imported.scramble = { islands: [{ id: "age-of-exploration/huelva", lat: 36.29, lon: -8.83 }, { id: "better-ports/bottleneck", lat: 31, lon: 3 }] };
  assert.equal(mapIslands(imported).length, 0, "an imported Scrambled Seas world's mod islands wait for their switches");
  assert.equal(shownItems(imported, "map-island").length, 0, "and can't be picked while hidden");
  imported.layers.modHuelva = true;
  assert.deepEqual(mapIslands(imported).map(({ island }) => island.id), ["age-of-exploration/huelva"]);
  assert.deepEqual(shownItems(imported, "map-island").map((item) => item.id), ["age-of-exploration/huelva"]);
  imported.layers.vanillaMap = false;
  assert.deepEqual(mapIslands(imported).map(({ island }) => island.id), ["age-of-exploration/huelva"],
    "an imported mod island stays visible while Show map is off");
  assert.deepEqual(shownItems(imported, "map-island").map((item) => item.id), ["age-of-exploration/huelva"],
    "and stays pickable while Show map is off");
});

test("route legs read their heading as Measure does, compass point included", async () => {
  const { routeLegLabel } = await import("../src/format.mjs");
  assert.equal(routeLegLabel({ nm: 12.34, bearing: 45 }), "12.3 nm · 045° NE");
  assert.equal(routeLegLabel({ nm: 140, bearing: 191.25 }), "140 nm · 191° SbW");
});

test("every listed kind keeps its place in the hidden group through a save", () => {
  const at = { lat: 30, lon: 10, unlisted: true }, end = { lat: 31, lon: 11 };
  const chart = sanitizeChart({
    features: [{ id: "a", ...at }], route: [{ id: "b", ...at }], savedRoutes: [{ id: "c", unlisted: true, points: [{ id: "d", lat: 30, lon: 10 }] }],
    measures: [{ id: "e", ...at, end }], segments: [{ id: "f", ...at, end }], winds: [{ id: "g", ...at, bearing: 90 }],
    searches: [{ id: "h", ...at, bearing: 90, distanceNm: 50 }], notes: [{ id: "i", ...at, text: "x" }],
    drPositions: [{ id: "j", ...at, from: end }], strokes: [{ id: "k", ...at, points: [0, 0, 1, 1] }],
    navigatorFixes: [{ id: "l", ...at, t: 5, tool: "quadrant" }]
  });
  for (const list of ["features", "route", "savedRoutes", "measures", "segments", "winds", "searches", "notes", "drPositions", "strokes", "navigatorFixes"])
    assert.equal(chart[list][0]?.unlisted, true, list);
});

test("Virtual Crew 0.4.2 session fixes refine in place, keep custom instrument names, and respect dismissals", async () => {
  const { mergeNavigatorFixes, navigatorFixKey, navigatorToolLabel, readVoyageRecorder } = await import("../src/model.mjs");
  const { addRecordingExtras } = await import("../src/discoveries.mjs");
  assert.equal(navigatorToolLabel("star-finder"), "Star finder");
  assert.equal(navigatorToolLabel("sun-compass"), "Sun compass");

  const chart = createChart();
  const header = '{"type":"header","format":"sailwind-voyage-recorder","version":1,"mod":"0.5.4","slot":0}\n';
  const first = readVoyageRecorder(
    header + '{"type":"fix","day":5,"hour":10.0,"source":"virtualcrew","tool":"quadrant","session":"D5-Day-1","navigator":"Tobias","lat":31.25,"error":0.75}\n'
  );
  addRecordingExtras(chart, first, { add: (k, items) => chart[k].push(...items), setRecording: (r) => { chart.recording = r; } });
  assert.equal(chart.navigatorFixes.length, 1);
  assert.equal(chart.navigatorFixes[0].session, "D5-Day-1");
  assert.equal(navigatorFixKey(chart.navigatorFixes[0]), "session|D5-Day-1");

  const second = readVoyageRecorder(
    header + '{"type":"fix","day":5,"hour":11.5,"source":"virtualcrew","tool":"star-finder","session":"D5-Day-1","navigator":"Tobias","lat":31.32,"lon":-4.61,"error":0.35}\n'
  );
  const merged = mergeNavigatorFixes(chart, second.fixes);
  assert.equal(merged.added.length, 0);
  assert.equal(merged.updated.length, 1);
  addRecordingExtras(chart, second, { add: (k, items) => chart[k].push(...items), setRecording: (r) => { chart.recording = r; } });
  assert.equal(chart.navigatorFixes.length, 1);
  assert.equal(chart.navigatorFixes[0].tool, "star-finder");
  assert.equal(chart.navigatorFixes[0].lat, 31.32);
  assert.equal(chart.navigatorFixes[0].lon, -4.61);
  assert.equal(chart.navigatorFixes[0].error, 0.35);

  chart.dismissedFixes.push("session|D5-Day-1");
  chart.navigatorFixes = [];
  const third = parseOrRead(header);
  function parseOrRead(h) {
    return readVoyageRecorder(
      h + '{"type":"fix","day":5,"hour":12.0,"source":"virtualcrew","tool":"chronometer","session":"D5-Day-1","navigator":"Tobias","lat":31.30,"lon":-4.60,"error":0.25}\n'
    );
  }
  addRecordingExtras(chart, third, { add: (k, items) => chart[k].push(...items), setRecording: (r) => { chart.recording = r; } });
  assert.equal(chart.navigatorFixes.length, 0);
});

test("navigator fixes deduplicate legacy readings, guard session ordering, and preserve flags", async () => {
  const { mergeNavigatorFixes, newNavigatorFixes, readVoyageRecorder } = await import("../src/model.mjs");
  const { addRecordingExtras } = await import("../src/discoveries.mjs");
  const header = '{"type":"header","format":"voyage-recorder","version":1,"mod":"0.5.5","slot":0}\n';

  // Legacy (non-session) readings must not duplicate on reimport or live reconnect.
  const legacyChart = createChart();
  const legacyRun = readVoyageRecorder(
    header +
    '{"type":"fix","utc":1700000100,"day":2,"hour":12.0,"source":"virtualcrew","tool":"quadrant","navigator":"Tobias","lat":31.25,"error":0.75}\n' +
    '{"type":"fix","utc":1700000100,"day":2,"hour":12.0,"source":"virtualcrew","tool":"quadrant","navigator":"Tobias","lat":31.25,"error":0.75}\n'
  );
  addRecordingExtras(legacyChart, legacyRun, { add: (k, items) => legacyChart[k].push(...items), setRecording: (r) => { legacyChart.recording = r; } });
  assert.equal(legacyChart.navigatorFixes.length, 1, "duplicate legacy lines in one run add once");
  addRecordingExtras(legacyChart, legacyRun, { add: (k, items) => legacyChart[k].push(...items), setRecording: (r) => { legacyChart.recording = r; } });
  assert.equal(legacyChart.navigatorFixes.length, 1, "reimporting legacy fix produces no duplicates");
  assert.equal(newNavigatorFixes(legacyChart, legacyRun.fixes).length, 0, "newNavigatorFixes agrees with mergeNavigatorFixes");

  // File parsing rejects older readings and protects complete fixes at identical game times.
  const parsed = readVoyageRecorder(
    header +
    '{"type":"fix","utc":1700000200,"day":5,"hour":12.0,"source":"virtualcrew","tool":"chronocompass","session":"D5-Day-1","navigator":"Tobias","lat":31.30,"lon":-4.60,"error":0.25}\n' +
    '{"type":"fix","utc":1700000150,"day":5,"hour":10.0,"source":"virtualcrew","tool":"quadrant","session":"D5-Day-1","navigator":"Tobias","lat":31.25,"error":0.75}\n' +
    '{"type":"fix","utc":1700000400,"day":5,"hour":12.0,"source":"virtualcrew","tool":"quadrant","session":"D5-Day-1","navigator":"Tobias","lat":31.99,"error":0.90}\n'
  );
  assert.equal(parsed.fixes.length, 1);
  assert.equal(parsed.fixes[0].lat, 31.30, "older reading must not overwrite newer fix while parsing");
  assert.equal(parsed.fixes[0].lon, -4.60, "partial reading at same time must not overwrite complete fix while parsing");

  // Merging preserves ID and manual visibility flags, prefers later utc on tie, and refuses older/partial downgrades.
  const chart = createChart();
  addRecordingExtras(chart, readVoyageRecorder(
    header + '{"type":"fix","utc":1700000100,"day":5,"hour":10.0,"source":"virtualcrew","tool":"quadrant","session":"D5-Day-1","navigator":"Tobias","lat":31.25,"error":0.75}\n'
  ), { add: (k, items) => chart[k].push(...items), setRecording: (r) => { chart.recording = r; } });
  const originalId = chart.navigatorFixes[0].id;
  chart.navigatorFixes[0].showLabel = false;
  chart.navigatorFixes[0].hidden = true;
  chart.navigatorFixes[0].unlisted = true;

  // Equal time partial -> complete upgrades.
  const upgraded = mergeNavigatorFixes(chart, readVoyageRecorder(
    header + '{"type":"fix","utc":1700000100,"day":5,"hour":10.0,"source":"virtualcrew","tool":"star-finder","session":"D5-Day-1","navigator":"Tobias","lat":31.32,"lon":-4.61,"error":0.35}\n'
  ).fixes);
  assert.equal(upgraded.updated.length, 1);
  assert.equal(upgraded.updated[0].id, originalId);
  assert.equal(upgraded.updated[0].showLabel, false);
  assert.equal(upgraded.updated[0].hidden, true);
  assert.equal(upgraded.updated[0].unlisted, true);
  chart.navigatorFixes[0] = upgraded.updated[0];

  // Equal time later utc (both complete) updates.
  const tiedLater = mergeNavigatorFixes(chart, readVoyageRecorder(
    header + '{"type":"fix","utc":1700000250,"day":5,"hour":10.0,"source":"virtualcrew","tool":"chronocompass","session":"D5-Day-1","navigator":"Tobias","lat":31.35,"lon":-4.65,"error":0.20}\n'
  ).fixes);
  assert.equal(tiedLater.updated.length, 1);
  chart.navigatorFixes[0] = tiedLater.updated[0];
  assert.equal(chart.navigatorFixes[0].lat, 31.35);

  // Equal time earlier utc (both complete) is rejected.
  const tiedEarlier = mergeNavigatorFixes(chart, readVoyageRecorder(
    header + '{"type":"fix","utc":1700000150,"day":5,"hour":10.0,"source":"virtualcrew","tool":"chronocompass","session":"D5-Day-1","navigator":"Tobias","lat":31.01,"lon":-4.01,"error":0.99}\n'
  ).fixes);
  assert.equal(tiedEarlier.updated.length, 0);

  // Older game time is rejected.
  const olderGame = mergeNavigatorFixes(chart, readVoyageRecorder(
    header + '{"type":"fix","utc":1700000050,"day":5,"hour":9.0,"source":"virtualcrew","tool":"chronocompass","session":"D5-Day-1","navigator":"Tobias","lat":30.00,"lon":-3.00,"error":1.00}\n'
  ).fixes);
  assert.equal(olderGame.updated.length, 0);

  // Reloading an older save turns the game's clock back: the sight taken again replaces the abandoned one.
  const early = '{"type":"fix","utc":1700000100,"day":6,"hour":11.0,"source":"virtualcrew","tool":"chronocompass","session":"D6-Day-1","lat":31,"lon":-4,"error":0.25}\n';
  const retaken = '{"type":"fix","utc":1700009000,"day":6,"hour":10.5,"source":"virtualcrew","tool":"quadrant","session":"D6-Day-1","lat":33,"error":0.5}\n';
  const reloaded = readVoyageRecorder(header + early + retaken).fixes;
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].lat, 33, "a sight retaken after a reload wins while parsing");
  const live = createChart();
  live.navigatorFixes = readVoyageRecorder(header + early).fixes;
  const relived = mergeNavigatorFixes(live, readVoyageRecorder(header + retaken).fixes);
  assert.equal(relived.updated[0]?.lat, 33, "a sight retaken after a reload wins on the chart");
  live.navigatorFixes = relived.updated;
  assert.equal(mergeNavigatorFixes(live, readVoyageRecorder(header + early).fixes).updated.length, 0, "the abandoned sight does not come back");
});

test("Manual keeps race markers on replay and live follow without automatic positions", async () => {
  const { readVoyageRecorder } = await import("../src/model.mjs");
  const events = ["mark", "race-start", "race-checkpoint", "race-finish"];
  const marks = events.map((event, i) => JSON.stringify({ type: "position", event, day: 2, hour: 6 + i, lat: 30, lon: i + 1 })).join("\n");
  const manual = '{"type":"navigation","preset":"Manual","automatic":false,"manual":true}';
  const prior = '{"type":"position","day":2,"hour":5,"lat":30,"lon":0}';
  const carry = {};
  readVoyageRecorder(manual, carry);
  assert.deepEqual(readVoyageRecorder(marks, carry).points.map(p => p.event), events);
  assert.deepEqual(readVoyageRecorder([prior, manual, marks].join("\n")).points.map(p => p.event), events);
  assert.equal(readVoyageRecorder(marks + '\n{"type":"navigation","preset":"NavigatorOnly"}').points.length, 0);
});

test("blind follow excludes past positions and discoveries before plotting", async () => {
  const { readVoyageRecorder } = await import("../src/model.mjs");
  const found = readVoyageRecorder("{\"type\": \"position\", \"day\": 2, \"hour\": 6, \"lat\": 30, \"lon\": 1}\n{\"type\": \"port\", \"day\": 2, \"hour\": 6, \"port\": \"Port\", \"island\": 1, \"lat\": 30, \"lon\": 1}\n{\"type\": \"navigation\", \"preset\": \"NavigatorOnly\", \"recording\": true, \"navigator\": false, \"automatic\": false, \"manual\": false, \"ports\": false, \"landfalls\": false, \"missions\": false}", undefined, { latestGame: true });
  assert.equal(found.points.length + found.ports.length + found.visits.length, 0);
  assert.equal(found.navigation.preset, "NavigatorOnly");
});


test("individual item visibility, settings defaults, and emphasis categories", async () => {
  const model = await import("../src/model.mjs");
  const {
    createChart, createFeature, createNote, createSearch, createWind, createDrPosition,
    defaultSettings, itemShown, sanitizeChart, sanitizeWorkspace, summarizeRoute,
    isChartHidden, setChartHidden, showAllOnChart, matchChartHidden, emphasisCategory, emphasisOpacity
  } = model;

  // Selection emphasis setting defaults to enabled with 35% dimmed opacity.
  const defaults = defaultSettings();
  assert.equal(defaults.dimUnselectedSameType, true);
  assert.equal(defaults.dimUnselectedOpacity, 35);
  const reloadedWs = sanitizeWorkspace({
    version: 3,
    settings: { dimUnselectedSameType: false, dimUnselectedOpacity: 50 },
    charts: [createChart({ name: "Dixit" })]
  });
  assert.equal(reloadedWs.settings.dimUnselectedSameType, false);
  assert.equal(reloadedWs.settings.dimUnselectedOpacity, 50);

  // Dixit's chart fixture: locations, overlapping rough areas, encounter, waypoints, saved route, etc.
  const chart = createChart({ name: "Dixit" });
  const sage = createFeature({ name: "Sage Hills", lat: 36, lon: 15 });
  const dead = createFeature({ name: "Dead Cove", lat: 37, lon: 16 });
  const encounter = createFeature({ name: "Whales", lat: 35, lon: 14, icon: "whales" });
  const np1 = createFeature({ name: "New Port", lat: 36, lon: 15, rangeNm: 69 });
  const np2 = createFeature({ name: "New Port", lat: 37, lon: 16, rangeNm: 55 });
  const sanc1 = createFeature({ name: "Sanctuary", lat: 36, lon: 15, rangeNm: 97 });
  const sanc2 = createFeature({ name: "Sanctuary", lat: 37, lon: 16, rangeNm: 68 });
  chart.features.push(sage, dead, encounter, np1, np2, sanc1, sanc2);

  const wp1 = { id: "wp-1", lat: 36, lon: 15, name: "Start", notes: "", day: "", time: "" };
  const wp2 = { id: "wp-2", lat: 36.5, lon: 15.5, name: "Mid", notes: "", day: "", time: "" };
  const wp3 = { id: "wp-3", lat: 37, lon: 16, name: "End", notes: "", day: "", time: "" };
  chart.route.push(wp1, wp2, wp3);
  const savedRoute = { id: "sr-1", name: "Trade", createdAt: new Date().toISOString(), hidden: false, points: [{ id: "srp-1", lat: 35, lon: 14, name: "", notes: "", day: "", time: "" }] };
  chart.savedRoutes.push(savedRoute);
  const search = createSearch({ lat: 36, lon: 15, bearing: 90, distanceNm: 40, label: "Search" });
  chart.searches.push(search);
  const measure = { id: "m-1", lat: 36, lon: 15, end: { lat: 37, lon: 16 } };
  chart.measures.push(measure);
  const line = { id: "l-1", lat: 36, lon: 15, end: { lat: 36.5, lon: 16 }, color: "red", name: "Bearing" };
  chart.segments.push(line);
  const note = createNote({ lat: 36, lon: 15, text: "Check reefs" });
  chart.notes.push(note);
  const wind = createWind({ lat: 36, lon: 15, bearing: 180, label: "South" });
  chart.winds.push(wind);
  const dr = createDrPosition({ lat: 36.2, lon: 15.2, from: { lat: 36, lon: 15, label: "" }, course: 45, speedKn: 5, hours: 2, sigmaNm: 3, percent: 10, label: "Noon" });
  chart.drPositions.push(dr);
  const s1 = { id: "st-1", groupId: "grp-1", name: "Sketch", lat: 36, lon: 15, color: "#382718", width: 3, baseZoom: 30, opacity: 100, brush: "fountain", points: [0, 0, 1, 1] };
  const s2 = { id: "st-2", groupId: "grp-1", name: "Sketch", lat: 36, lon: 15, color: "#382718", width: 3, baseZoom: 30, opacity: 100, brush: "fountain", points: [1, 1, 2, 2] };
  chart.strokes.push(s1, s2);
  const fixManual = { id: "fix-1", t: 10, day: "1", time: "10:00", tool: "quadrant", lat: 36, error: 0.5 };
  const fixAutoHidden = { id: "fix-2", t: 12, day: "1", time: "12:00", tool: "quadrant", lat: 36.1, error: 0.5, hidden: true };
  chart.navigatorFixes.push(fixManual, fixAutoHidden);
  const leg = { id: "leg-1", t: 11, day: "1", time: "11:00", fromLat: 36, fromLon: 15, lat: 36.2, lon: 15.2, heading: 45, knots: 5, hours: 1, error: 0.2 };
  chart.navigatorTrack.push(leg);

  const fullDist = summarizeRoute(chart.route).totalNm;

  // Hide individual items across supported kinds.
  setChartHidden(chart, [
    { kind: "feature", id: np2.id },
    { kind: "route", id: wp2.id },
    { kind: "saved-route", id: savedRoute.id },
    { kind: "search", id: search.id },
    { kind: "measure", id: measure.id },
    { kind: "line", id: line.id },
    { kind: "note", id: note.id },
    { kind: "wind", id: wind.id },
    { kind: "dr", id: dr.id },
    { kind: "stroke", id: s1.id },
    { kind: "fix", id: fixManual.id },
    { kind: "leg", id: leg.id }
  ], true);

  assert.equal(itemShown(chart, "feature", np2), false);
  assert.equal(itemShown(chart, "feature", np1), true);
  assert.equal(itemShown(chart, "route", wp2), false);
  assert.equal(summarizeRoute(chart.route).totalNm, fullDist, "hiding a waypoint keeps route distance");
  assert.equal(savedRoute.hidden, true, "saved route reuses hidden");
  assert.equal("chartHidden" in savedRoute, false, "saved route has no competing chartHidden");
  assert.equal(isChartHidden("saved-route", savedRoute), true);
  assert.equal(itemShown(chart, "stroke", s1), false);
  assert.equal(itemShown(chart, "stroke", s2), false, "grouped drawing hides all parts together");
  assert.equal(itemShown(chart, "fix", fixManual), false);
  assert.equal(fixManual.hidden, undefined, "manual fix visibility does not touch automatic hidden");
  assert.equal(itemShown(chart, "leg", leg), false);

  // Layer toggle off and back on preserves individual hidden state.
  chart.layers.areas = false;
  assert.equal(itemShown(chart, "feature", np1), false);
  chart.layers.areas = true;
  assert.equal(itemShown(chart, "feature", np1), true);
  assert.equal(itemShown(chart, "feature", np2), false);

  // Save/reload via sanitizeChart preserves chartHidden and saved-route hidden.
  const reloaded = sanitizeChart(JSON.parse(JSON.stringify(chart)));
  assert.equal(itemShown(reloaded, "feature", reloaded.features.find((f) => f.id === np2.id)), false);
  assert.equal(itemShown(reloaded, "route", reloaded.route.find((p) => p.id === wp2.id)), false);
  assert.equal(reloaded.savedRoutes[0].hidden, true);
  assert.equal(itemShown(reloaded, "fix", reloaded.navigatorFixes.find((f) => f.id === fixManual.id)), false);
  assert.equal(itemShown(reloaded, "leg", reloaded.navigatorTrack[0]), false);

  // Restore All restores manual visibility without touching auto-hidden fixes or unlisted items.
  reloaded.features.find((f) => f.id === sage.id).unlisted = true;
  showAllOnChart(reloaded);
  assert.equal(itemShown(reloaded, "feature", reloaded.features.find((f) => f.id === np2.id)), true);
  assert.equal(reloaded.savedRoutes[0].hidden, false);
  assert.equal(itemShown(reloaded, "fix", reloaded.navigatorFixes.find((f) => f.id === fixManual.id)), true);
  assert.equal(reloaded.navigatorFixes.find((f) => f.id === fixAutoHidden.id).hidden, true, "auto-hidden fix stays auto-hidden");
  assert.equal(reloaded.features.find((f) => f.id === sage.id).unlisted, true, "unlisted stays untouched");

  // matchChartHidden reconciles visibility-only differences cleanly.
  const other = sanitizeChart(JSON.parse(JSON.stringify(reloaded)));
  setChartHidden(other, [{ kind: "feature", id: np2.id }], true);
  assert.equal(matchChartHidden(reloaded, other), true);
  assert.equal(itemShown(reloaded, "feature", reloaded.features.find((f) => f.id === np2.id)), false);

  // Emphasis categories keep rough areas, locations, and encounters separate.
  assert.equal(emphasisCategory("feature", sage), "location");
  assert.equal(emphasisCategory("feature", encounter), "encounter");
  assert.equal(emphasisCategory("feature", sanc1), "area");
  const selectedRefs = [{ kind: "feature", id: sanc1.id }, { kind: "feature", id: sanc2.id }];
  assert.equal(emphasisOpacity(chart, "feature", sanc1, selectedRefs, true), 1);
  assert.equal(emphasisOpacity(chart, "feature", np1, selectedRefs, true), 0.35);
  assert.equal(emphasisOpacity(chart, "feature", np1, selectedRefs, true, 0.5), 0.5);
  assert.equal(emphasisOpacity(chart, "feature", sage, selectedRefs, true), 1);
  assert.equal(emphasisOpacity(chart, "feature", encounter, selectedRefs, true), 1);
  assert.equal(emphasisOpacity(chart, "line", line, selectedRefs, true), 1);
  assert.equal(emphasisOpacity(chart, "feature", np1, selectedRefs, false), 1);
  assert.equal(emphasisOpacity(chart, "feature", np1, [], true), 1);
});
