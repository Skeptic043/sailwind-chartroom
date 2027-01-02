import { isBrush } from "./brushes.mjs";
import { VANILLA_ISLANDS, islandById } from "./islands.mjs";
import { modIslandByRootName, modIslandSwitchedOn, modMapIslands, sanitizeTerraIncognita, terraIslandName, terraMapIslands } from "./mod-islands.mjs";
import { lagoonGroup, scrambledIslands, scrambledMapIslands } from "./scrambled-seas.mjs";
import { clockText, parseDayTime } from "./gametime.mjs";
import { isLocationIcon } from "./icons.mjs";
import { defaultEquipment, fullyKnown, sanitizeEquipment } from "./equipment.mjs";
import { sanitizeFolders, settleChartFolders } from "./folders.mjs";
import { parseVoyageFile } from "./voyages.mjs";
import { SEASON_CALENDAR_IDS } from "./seasons.mjs";

// Exported files are { format, version, exportedAt, charts }. The version counts changes to the saved
// shape of a chart; when it increases, upgrade older files in importChartData before they are sanitized.
export const FILE_FORMAT = "sailwind-chartroom";
// 2: lines run from lat and lon to end, like the measure line, instead of from a to b.
// 3: track positions keep their game time and wind in degrees; earlier wind labels were read from
//    Coordinate Viewer's mathematical angle as if it were a compass bearing and are corrected on load.
// 4: notes, location icons, Voyage Recorder visits and session details, equipment readings, comparison
//    voyages and chart folders. All are new fields, so older charts load unchanged; an older Chartroom would
//    drop them, so it refuses a version 4 file instead.
export const SCHEMA_VERSION = 4;
// Miles in a degree at the game's normal clock speed.
export const NM_PER_DEGREE = 140;
// Sailwind's miles are what a 1 knot boat covers in a game hour (MissionDetailsUI: metres × the clock rate /
// 0.514444), so a slower clock makes them shorter: at 50% (TimeScale), a degree is 70 miles. Distances on
// the chart follow the open chart's game clock, set through useGameClock, so they match the mission screen,
// the chip log and a traverse board, and passage times stay miles over knots.
export let milesPerDegree = NM_PER_DEGREE;
export const MIN_CLOCK_PERCENT = 1;
export const MAX_CLOCK_PERCENT = 1000;

export function useGameClock(clockPercent = 100) {
  milesPerDegree = NM_PER_DEGREE * clockPercent / 100;
}
// Longitude reaches all the way round, so Scrambled Seas worlds as wide as the globe fit on a chart.
export const WORLD_BOUNDS = Object.freeze({ minLat: -90, maxLat: 90, minLon: -180, maxLon: 180 });
// The chart can be panned past its east and west edges as far as a recording can go (isRecordedCoordinate).
export const VIEW_LON_LIMIT = 360;
export const MIN_ZOOM = 1.5;
// Close enough in for the smallest island to fill the chart.
export const MAX_ZOOM = 100000;
export const MAX_SEARCH_NM = 180 * NM_PER_DEGREE * MAX_CLOCK_PERCENT / 100;
export const MAX_RANGE_NM = MAX_SEARCH_NM;

export function makeId(prefix = "id") {
  const token = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${token}`;
}

export function createChart({ name = "Uncharted Sea", seed = "" } = {}) {
  const now = new Date().toISOString();
  return {
    id: makeId("chart"),
    name: cleanText(name, 80) || "Uncharted Sea",
    seed: cleanText(seed, 80),
    createdAt: now,
    updatedAt: now,
    view: { lat: 10, lon: 0, zoom: 5 },
    layers: defaultLayers(),
    // A circumnavigation chart's routes take the short way round, across the east and west edges.
    circumnavigation: false,
    speedKn: 6,
    measureSpeedKn: 6,
    // The game clock's speed as a percentage of normal, for the TimeScale mod. Sets the miles in a degree
    // (useGameClock) and how fast replay runs.
    clockPercent: 100,
    // Its miles follow the game clock. Charts from 0.9.13 and 0.9.14 lack this (see sanitizeChart).
    gameMiles: true,
    features: [],
    route: [],
    savedRoutes: [],
    track: [],
    measures: [],
    winds: [],
    searches: [],
    segments: [],
    // Dead reckoning positions, and the error percentage the next one starts with.
    drPositions: [],
    drPercent: 10,
    // Persistent link to an opted-in parchment in Chartroom at Sea, or null for standalone desktop charts.
    gameRef: null,
    // Notes about places, written here or with Voyage Recorder's note key.
    strokes: [], artwork: [], imageAssets: [],
    notes: [],
    // Voyage Recorder notes deleted from this chart, by their id, so following or importing again leaves them out.
    dismissedNotes: [],
    // Navigator fixes deleted from this chart, by navigatorFixKey, so following or importing again leaves them out.
    dismissedFixes: [],
    // From Voyage Recorder: the latest session's game, world and mods, and every port arrival and departure.
    recording: null,
    visits: [],
    // Virtual Crew navigator fixes recorded by Voyage Recorder: what the navigator reported, and how far off.
    navigatorFixes: [],
    // Their dead reckoning, one leg for each chip log reading. Kept apart from drPositions, which the player plots.
    navigatorTrack: [],
    // The day of the year the Climate winds layer shows; null follows the latest recorded day.
    climateDay: null,
    // Optional: show recorded positions only as the player's instruments could find them (equipment.mjs).
    equipment: defaultEquipment(),
    // Other players' voyages imported to compare with this chart's track (voyages.mjs). Read-only.
    comparisons: [],
    // The recorded position this chart's own voyage counts elapsed time from when comparing, if picked.
    compareStartId: ""
  };
}

// The View and Map menus' layers. The first group follows the chart tools, each with its own parts beneath it;
// everything in the Map menu starts hidden. A chart imported from a Scrambled Seas file starts with its map on.
const LAYER_DEFAULTS = Object.freeze({
  locations: true, locationIslands: true,
  routes: true, routeDistances: true, savedRoutes: true,
  measure: true, redLines: true, blueLines: true, greenLines: true,
  areas: true, areaIslands: true,
  searches: true, searchLines: true, searchIslands: true, searchRedundantAreas: false,
  deadReckoning: true,
  drawings: true, artwork: true,
  notes: true,
  winds: true,
  grid: true, labels: true, boats: true, islands: true, track: true, trackLines: true, trackCoordinateViewer: true, trackVoyageRecorder: true,
  plotPorts: true, plotLandfalls: true, plotMissions: true, trackRaceMarkers: true,
  trackVoyageAutomaticLocations: true, trackVoyageManualLocations: true, trackWinds: true,
  // Recorded wind by season, from the track key.
  windWinter: true, windSpring: true, windSummer: true, windAutumn: true,
  navigatorFixes: true, navigatorTrack: true,
  // vanillaMap is Show map: the game's own map, or the chart's Scrambled Seas world when it has one.
  vanillaMap: false, secretIslands: false, modBottleneck: false, modCapeMercy: false, modCapeMercyIce: false, modHuelva: false, modTamarack: false, modTartessianIsles: false, terraIncognita: false,
  tradeWinds: false, expandedWinds: false, climateWinds: false
});

function defaultLayers() {
  return { ...LAYER_DEFAULTS };
}

// Layers each chart keeps for itself while View settings are shared: its maps belong to its own world.
const NAVIGATION_LAYERS = ["track", "trackVoyageRecorder", "trackVoyageAutomaticLocations", "trackVoyageManualLocations",
  "trackCoordinateViewer", "navigatorFixes", "navigatorTrack", "trackRaceMarkers", "plotPorts", "plotLandfalls", "plotMissions"];
const CHART_ONLY_LAYERS = new Set([...NAVIGATION_LAYERS, "vanillaMap", "modBottleneck", "modCapeMercy", "modCapeMercyIce", "modHuelva", "modTamarack", "modTartessianIsles", "terraIncognita", "notes", "drawings", "artwork"]);

export function isChartOnlyLayer(key) {
  return CHART_ONLY_LAYERS.has(key);
}

function sanitizeSharedViewLayers(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const layers = {};
  for (const [key, fallback] of Object.entries(LAYER_DEFAULTS)) {
    if (CHART_ONLY_LAYERS.has(key)) continue;
    if (typeof value[key] === "boolean") layers[key] = value[key];
    else if (key !== "expandedWinds") layers[key] = fallback;
  }
  upgradeMapLayers(layers, value);
  for (const key of CHART_ONLY_LAYERS) delete layers[key];
  return layers;
}

export function setShareViewSettings(workspace, enabled) {
  const { settings } = workspace;
  settings.shareViewSettings = enabled;
  if (!enabled || settings.sharedViewLayers) return;
  const chart = workspace.charts.find((chart) => chart.id === workspace.activeChartId);
  // Border Expander winds follow the chart's imported world until the user chooses a shared value.
  settings.sharedViewLayers = sanitizeSharedViewLayers({ ...chart.layers, expandedWinds: undefined });
}

export function resolveViewLayers(chart, settings) {
  if (!settings.shareViewSettings) return chart.layers;
  return { ...chart.layers, expandedWinds: chart.scramble?.borderExpander === true, ...settings.sharedViewLayers };
}

// Until 0.14, the Scrambled Seas map had its own layer and Secret islands switch beside the vanilla map's. One Map
// layer now shows whichever world the chart has, so a scrambled chart that showed its Scrambled Seas map keeps it
// and its secrets.
function upgradeMapLayers(layers, value, scrambled = false) {
  if (!scrambled || value?.importedMap !== true) return;
  layers.vanillaMap = true;
  if (typeof value.scrambledSecrets === "boolean") layers.secretIslands = value.scrambledSecrets;
}

// Whether a chart item is individually hidden on the chart. Saved routes reuse their existing hidden field;
// navigator fixes keep hidden for automatic plotted-position rules and use chartHidden for manual toggles.
export function isChartHidden(kind, item) {
  if (!item) return false;
  return kind === "saved-route" ? item.hidden === true : item.chartHidden === true;
}

// Whether a chart item is drawn, clickable and a magnet. Hidden items stay listed under Chart items.
export function itemShown(chart, kind, item, layers = chart.layers) {
  if (item && kind !== "map-island" && kind !== "saved-point" && isChartHidden(kind, item)) return false;
  if (kind === "feature") return item.rangeNm ? layers.areas : layers.locations;
  if (kind === "route") return layers.routes;
  if (kind === "saved-point" || kind === "saved-route") return layers.routes && layers.savedRoutes;
  if (kind === "search") return layers.searches && !searchIslandOnMap(chart, item, layers);
  if (kind === "wind") return layers.winds;
  if (kind === "measure") return layers.measure;
  if (kind === "line") return layers.measure && layers[`${item.color}Lines`];
  // With equipment readings on, a position whose place the player couldn't have found stays hidden until
  // equipment readings are turned off again. Latitude-only readings are drawn as lines of latitude instead.
  if (kind === "track") return trackLayerShown(chart, item, layers) && (!chart.equipment?.enabled || item.source === "plotted" || fullyKnown(chart, item));
  if (kind === "dr") return layers.deadReckoning;
  if (kind === "stroke") return layers.drawings;
  if (kind === "art") return layers.artwork;
  if (kind === "note") return layers.notes;
  if (kind === "fix") return layers.navigatorFixes && item?.hidden !== true;
  if (kind === "leg") return layers.navigatorTrack;
  if (kind === "map-island") {
    const island = islandById(item.id);
    return (island?.layerKey ? true : layers.vanillaMap) && (layers.secretIslands || !island?.secret) && modIslandSwitchedOn(island, layers);
  }
  return true;
}

const VANILLA_MAP = Object.freeze(VANILLA_ISLANDS.map((island) => ({ island, centre: island.sourceCenter, kind: "vanilla" })));

// The chart's map: its Scrambled Seas world ("imported" from its file, as chart items, or "scrambled" from its
// recording) when it has one, or else the game's own map ("vanilla"), plus any mod islands switched on. A
// scrambled world lists the mod islands it moved, which wait for their switches too.
function chartMap(chart, layers = chart.layers) {
  const layout = chart.gameRef?.layout;
  const scrambled = layout ? layout.kind === "scrambled" : chart.scramble || chart.recording?.world?.kind === "scrambled";
  const scrambledList = scrambled ? scrambledMapIslands(chart) : null;
  const base = layers.vanillaMap
    ? (scrambledList ? scrambledList.filter(({ island }) => !island.layerKey) : VANILLA_MAP)
    : [];
  const scrambledMods = scrambledList
    ? scrambledList.filter(({ island }) => island.layerKey && modIslandSwitchedOn(island, layers))
    : [];
  const modIslands = [...scrambledMods, ...modMapIslands(layers)];
  if (!modIslands.length) return base;
  const seen = new Set(base.map(({ island }) => island.id));
  const extra = [];
  for (const entry of modIslands) {
    if (seen.has(entry.island.id)) continue;
    seen.add(entry.island.id);
    extra.push(entry);
  }
  return extra.length ? [...base, ...extra] : base;
}

// The map islands on show, each { island, centre, kind, item?, id?, name? }: the chart's map, with secret islands
// at their switch, mod islands on their own switches, and the islands Terra Incognita built for the recorded game ("terra").
export function mapIslands(chart, layers = chart.layers) {
  return [
    ...chartMap(chart, layers).filter(({ island }) => layers.secretIslands || !island.secret),
    ...(layers.terraIncognita ? terraIslands(chart) : [])
  ];
}

// Whether the chart's recording, or a voyage shown beside it, has Terra Incognita islands to show.
export function terraIncognitaRecorded(chart) {
  return terraIslands(chart).length > 0;
}

// Terra Incognita's islands for the chart's recorded game and for each voyage shown beside it. A voyage from the
// same game lists the same islands, which are drawn once.
function terraIslands(chart) {
  const seen = new Set();
  return [chart.recording, ...(chart.comparisons ?? []).filter((comparison) => comparison.shown)].flatMap((source) =>
    terraMapIslands(source?.terraIncognita).filter(({ id }) => !seen.has(id) && seen.add(id)));
}

// A search made from a recorded mission or hint, toward an island the chart's maps already show where it is, stays on
// the chart but out of sight.
function searchIslandOnMap(chart, search, layers) {
  if (!search?.recorded) return false;
  const target = islandById(search.islandId);
  if (!target || (target.secret && !layers.secretIslands)) return false;
  return chartMap(chart, layers).some(({ island }) => island.id === target.id || island.partOf === target.id || island.id === target.partOf);
}

// The items of one kind the chart draws. A saved route also hides on its own.
export function shownItems(chart, kind, layers = chart.layers, settings = null) {
  if (kind === "saved-route") return itemShown(chart, kind, undefined, layers) ? visibleSavedRoutes(chart) : [];
  if (kind === "saved-point") return shownItems(chart, "saved-route", layers).flatMap((route) => route.points);
  const items = chartItems(chart, kind).filter((item) => itemShown(chart, kind, item, layers));
  if (kind === "fix" && settings?.navigatorFixLimitEnabled && settings.navigatorFixLimit > 0) {
    return recentNavigatorFixes(items, settings.navigatorFixLimit);
  }
  return items;
}

// Keep at most `limit` most recent navigator fixes per tool (by game time t, preserving original order).
export function recentNavigatorFixes(fixes, limit) {
  if (!Number.isInteger(limit) || limit < 1 || !Array.isArray(fixes) || fixes.length <= limit) return fixes;
  const byTool = new Map();
  fixes.forEach((fix, index) => {
    const key = fix.tool || "";
    if (!byTool.has(key)) byTool.set(key, []);
    byTool.get(key).push({ fix, index });
  });
  const keep = new Set();
  for (const entries of byTool.values()) {
    entries.sort((a, b) => (b.fix.t - a.fix.t) || (b.index - a.index));
    for (let i = 0; i < Math.min(limit, entries.length); i++) keep.add(entries[i].fix);
  }
  return fixes.filter((fix) => keep.has(fix));
}

// Whether island outlines show for a location, rough area or search area.
export function islandsShown(chart, kind, item, layers = chart.layers) {
  if (!layers.islands) return false;
  if (kind === "search") return layers.searchIslands;
  return item?.rangeNm ? layers.areaIslands : layers.locationIslands;
}

// Adding to a hidden layer shows it again, so new work never lands out of sight.
export function revealLayer(chart, kind, item) {
  const layers = chart.layers;
  if (kind === "feature") layers[item.rangeNm ? "areas" : "locations"] = true;
  if (kind === "route" || kind === "saved-point") layers.routes = true;
  if (kind === "saved-point") layers.savedRoutes = true;
  if (kind === "search") layers.searches = true;
  if (kind === "wind") layers.winds = true;
  if (kind === "measure") layers.measure = true;
  if (kind === "line") layers.measure = layers[`${item.color}Lines`] = true;
  if (kind === "dr") layers.deadReckoning = true;
  if (kind === "fix") layers.navigatorFixes = true;
  if (kind === "leg") layers.navigatorTrack = true;
  if (kind === "stroke") layers.drawings = true;
  if (kind === "art") layers.artwork = true;
  if (kind === "note") layers.notes = true;
  if (kind === "track") {
    layers.track = true;
    if (item?.source !== "plotted") layers[trackSourceLayer(item)] = true;
  }
}

// Positions from Voyage Recorder and from Coordinate Viewer show and hide separately.
function trackSourceLayer(point) {
  return point?.source === "voyage" ? "trackVoyageRecorder" : "trackCoordinateViewer";
}

// Whether View shows a recorded position, before equipment readings: its source, and for Voyage Recorder
// whether it was recorded automatically or by hand. A hidden position takes its dot, wind, line and
// arrow with it. Race markers follow only their source.
export function trackLayerShown(chart, point, layers = chart.layers) {
  if (!layers.track) return false;
  if (point?.source === "plotted") return true;
  if (!layers[trackSourceLayer(point)]) return false;
  if (point?.source !== "voyage") return true;
  if (point.event?.startsWith("race-")) return layers.trackRaceMarkers;
  return layers[point.event === "mark" ? "trackVoyageManualLocations" : "trackVoyageAutomaticLocations"];
}

export function createWorkspace() {
  const chart = createChart({ name: "My Scrambled Sea" });
  return {
    version: SCHEMA_VERSION,
    activeChartId: chart.id,
    layout: defaultLayout(),
    settings: defaultSettings(),
    folders: [],
    charts: [chart]
  };
}

// Each chart tool has one rebindable key. F (fit chart) and I (island library) stay fixed.
export const CHART_TOOLS = Object.freeze([
  { mode: "select", label: "Select & pan", key: "v" },
  { mode: "location", label: "Add location", key: "l" },
  { mode: "measure", label: "Measure", key: "m" },
  { mode: "dr", label: "Dead reckoning", key: "d" },
  { mode: "area", label: "Rough area", key: "a" },
  { mode: "route", label: "Plot route", key: "r" },
  { mode: "search", label: "Search area", key: "s" },
  { mode: "encounter", label: "Add encounter", key: "e" },
  { mode: "note", label: "Add note", key: "n" },
  { mode: "wind", label: "Add wind", key: "w" },
  { mode: "draw", label: "Draw", key: "p" }
]);
const FIXED_KEYS = new Set(["f", "i"]);

export function defaultShortcuts() {
  return Object.fromEntries(CHART_TOOLS.map((tool) => [tool.mode, tool.key]));
}

// Returns the shortcuts as lowercase single keys, or throws with a message the player can act on.
export function validateShortcuts(value) {
  const shortcuts = {};
  const owners = new Map();
  for (const tool of CHART_TOOLS) {
    const key = String(value?.[tool.mode] ?? "").trim().toLowerCase();
    if (!/^[a-z0-9]$/.test(key)) throw new Error(`Choose one letter or number for ${tool.label}.`);
    if (FIXED_KEYS.has(key)) throw new Error(`${key.toUpperCase()} is already used to ${key === "f" ? "fit the chart" : "open the island library"}.`);
    if (owners.has(key)) throw new Error(`${owners.get(key)} and ${tool.label} can't share ${key.toUpperCase()}.`);
    owners.set(key, tool.label);
    shortcuts[tool.mode] = key;
  }
  return shortcuts;
}

// Interface sizes in percent. 0 follows the Windows text size.
export const INTERFACE_SIZES = Object.freeze([0, 100, 125, 150, 175, 200]);
// Theme ids match src/theme.mjs and the [data-theme] blocks in styles.css.
export const THEME_IDS = Object.freeze(["chartroom", "sailwind", "vellum", "admiralty"]);
export const APPEARANCE_IDS = Object.freeze(["system", "light", "dark"]);
export const PAPER_TEXTURE_IDS = Object.freeze(["theme", "none", "subtle", "full"]);
export const COLOR_SLOT_IDS = Object.freeze(["panel", "paper", "ink", "accent", "route", "track", "wind", "boat"]);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function sanitizeCustomColors(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result = {};
  for (const [key, entry] of Object.entries(value)) {
    const [theme, mode] = key.split(":");
    if (!THEME_IDS.includes(theme) || (mode !== "light" && mode !== "dark")) continue;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const clean = {};
    for (const slot of COLOR_SLOT_IDS) {
      const hex = entry[slot];
      if (typeof hex === "string" && HEX_COLOR.test(hex.trim())) clean[slot] = hex.trim().toLowerCase();
    }
    if (Object.keys(clean).length > 0) result[`${theme}:${mode}`] = clean;
  }
  return result;
}

export const RIGHT_CLICK_TOOLS = Object.freeze([
  { id: "", label: "Off (right-click cancels tool)" },
  { id: "measure", label: "Measure" },
  { id: "location", label: "Add location" },
  { id: "route", label: "Plot route" },
  { id: "area", label: "Rough area" },
  { id: "search", label: "Search area" },
  { id: "encounter", label: "Add encounter" },
  { id: "note", label: "Add note" },
  { id: "wind", label: "Add wind" },
  { id: "dr", label: "Dead reckoning" }
]);
export const RIGHT_CLICK_TOOL_IDS = Object.freeze(RIGHT_CLICK_TOOLS.map((t) => t.id));
export const TOOLBAR_POSITIONS = Object.freeze([
  { id: "left", label: "Left" },
  { id: "top", label: "Top" },
  { id: "bottom", label: "Bottom" }
]);
export const TOOLBAR_POSITION_IDS = Object.freeze(TOOLBAR_POSITIONS.map((p) => p.id));

// App settings live in the workspace so the host saves them with the charts.
export function defaultSettings() {
  return { shortcuts: defaultShortcuts(), favouriteBrushes: [], collapsedItemGroups: ["hidden"], itemSort: "oldest", checkForUpdates: true, skippedUpdate: "", tutorialSeen: false, interfaceSize: 0, theme: "chartroom", appearance: "system", paperTexture: "theme", sharpCorners: false, customColors: {}, searchPoints: DEFAULT_SEARCH_POINTS, clearReachedAreas: true, navigatorFixLimitEnabled: false, navigatorFixLimit: 3, iconSize: "normal", shareViewSettings: false, followGameChart: true, followDesktopChart: true, sharedViewLayers: null, trackKey: false, recorderKeys: null, overlay: defaultOverlay(), routePanel: defaultRoutePanel(), trackKeyPanel: defaultTrackKeyPanel(), climateWindsPanel: defaultClimateWindsPanel(), seasonCalendar: "climate", climateWindsColourblind: false, rightClickTool: "", toolbarPosition: "left", routeShowSailMaster: true, routeShowGameClock: true, routeShowCircumnavigation: true, dimUnselectedSameType: true, dimUnselectedOpacity: 35 };
}

function sanitizeSettings(value) {
  return {
    shortcuts: sanitizeShortcuts(value?.shortcuts),
    favouriteBrushes: Array.isArray(value?.favouriteBrushes) ? [...new Set(value.favouriteBrushes.filter(isBrush))] : [],
    // The groups folded up in the chart items list, by item kind.
    collapsedItemGroups: Array.isArray(value?.collapsedItemGroups) ? [...new Set(value.collapsedItemGroups.filter((group) => group === "hidden" || group === "area" || ITEM_KINDS.includes(group)))] : ["hidden"],
    ...(value?.areaStyle ? { areaStyle: areaStyle(value.areaStyle) } : {}),
    itemSort: ["names", "newest"].includes(value?.itemSort) ? value.itemSort : "oldest",
    checkForUpdates: value?.checkForUpdates !== false,
    skippedUpdate: cleanText(value?.skippedUpdate, 40),
    tutorialSeen: value?.tutorialSeen === true,
    interfaceSize: INTERFACE_SIZES.includes(value?.interfaceSize) ? value.interfaceSize : 0,
    theme: THEME_IDS.includes(value?.theme) ? value.theme : "chartroom",
    appearance: APPEARANCE_IDS.includes(value?.appearance) ? value.appearance : "system",
    paperTexture: PAPER_TEXTURE_IDS.includes(value?.paperTexture) ? value.paperTexture : "theme",
    sharpCorners: value?.sharpCorners === true,
    customColors: sanitizeCustomColors(value?.customColors),
    // Before 0.9.0 the choices were 16, 32 and 64; 64 becomes the nearest, 32.
    searchPoints: SEARCH_POINT_CHOICES.includes(value?.searchPoints) ? value.searchPoints : value?.searchPoints === 64 ? 32 : DEFAULT_SEARCH_POINTS,
    clearReachedAreas: value?.clearReachedAreas !== false,
    // Opt-in limit on how many recent navigator fixes per tool are shown on the chart.
    navigatorFixLimitEnabled: value?.navigatorFixLimitEnabled === true,
    navigatorFixLimit: Math.round(clampNumber(value?.navigatorFixLimit, 1, 50, 3)),
    // Whose calendar seasons follow: Climate's, or Realistic Skies'.
    seasonCalendar: SEASON_CALENDAR_IDS.includes(value?.seasonCalendar) ? value.seasonCalendar : "climate",
    // How big locations, encounters and notes are drawn unless one has its own size.
    iconSize: Object.hasOwn(ICON_SIZES, value?.iconSize) ? value.iconSize : "normal",
    shareViewSettings: value?.shareViewSettings === true,
    followGameChart: value?.followGameChart !== false,
    followDesktopChart: value?.followDesktopChart !== false,
    sharedViewLayers: sanitizeSharedViewLayers(value?.sharedViewLayers),
    // Whether the track key panel is shown over the chart.
    trackKey: value?.trackKey === true,
    // Voyage Recorder's keys as its latest recording gave them, for the keybinding overlay.
    recorderKeys: sanitizeRecorderKeys(value?.recorderKeys),
    overlay: sanitizeOverlay(value?.overlay),
    routePanel: sanitizeRoutePanel(value?.routePanel),
    trackKeyPanel: sanitizeTrackKeyPanel(value?.trackKeyPanel),
    climateWindsPanel: sanitizeClimateWindsPanel(value?.climateWindsPanel),
    // Climate winds in ink shades instead of the usual wind-map colours.
    climateWindsColourblind: value?.climateWindsColourblind === true,
    rightClickTool: RIGHT_CLICK_TOOL_IDS.includes(value?.rightClickTool) ? value.rightClickTool : "",
    toolbarPosition: TOOLBAR_POSITION_IDS.includes(value?.toolbarPosition) ? value.toolbarPosition : "left",
    routeShowSailMaster: value?.routeShowSailMaster !== false,
    routeShowGameClock: value?.routeShowGameClock !== false,
    routeShowCircumnavigation: value?.routeShowCircumnavigation !== false,
    dimUnselectedSameType: value?.dimUnselectedSameType !== false,
    dimUnselectedOpacity: Math.round(clampNumber(value?.dimUnselectedOpacity, 5, 90, 35))
  };
}

// Tools added after 0.7.1, whose shortcuts settings saved before then lack.
const ADDED_TOOLS = new Set(["dr", "note", "encounter", "draw"]);

// A missing tool takes its default key. An added tool whose default the player already gave to another
// tool takes the first free key instead, so their own choices survive the update.
function sanitizeShortcuts(value) {
  const saved = value && typeof value === "object" ? value : {};
  const shortcuts = { ...defaultShortcuts(), ...saved };
  const isNew = (tool) => ADDED_TOOLS.has(tool.mode) && !saved[tool.mode];
  const taken = new Set(FIXED_KEYS);
  for (const tool of CHART_TOOLS) if (!isNew(tool)) taken.add(String(shortcuts[tool.mode]).toLowerCase());
  for (const tool of CHART_TOOLS) {
    if (!isNew(tool) || !taken.has(tool.key)) continue;
    shortcuts[tool.mode] = [..."abcdefghijklmnopqrstuvwxyz0123456789"].find((candidate) => !taken.has(candidate));
    taken.add(shortcuts[tool.mode]);
  }
  try {
    return validateShortcuts(shortcuts);
  } catch {
    return defaultShortcuts();
  }
}

export function sanitizeWorkspace(value) {
  if (!value || typeof value !== "object") return createWorkspace();
  const legacyWind = !(Number(value.version) >= 3);
  const charts = Array.isArray(value.charts) ? value.charts.map((chart) => sanitizeChart(chart, { legacyWind })).filter(Boolean) : [];
  if (!charts.length) return createWorkspace();
  const activeChartId = charts.some((chart) => chart.id === value.activeChartId)
    ? value.activeChartId
    : charts[0].id;
  const workspace = {
    version: SCHEMA_VERSION,
    activeChartId,
    layout: sanitizeLayout(value.layout),
    settings: sanitizeSettings(value.settings),
    folders: sanitizeFolders(value.folders),
    charts
  };
  // Preserve the previously effective settings once as navigation becomes per chart.
  if (workspace.settings.shareViewSettings && value.settings?.sharedViewLayers) {
    for (const chart of charts) for (const key of NAVIGATION_LAYERS) {
      const previous = value.settings.sharedViewLayers[key];
      if (typeof previous === "boolean") chart.layers[key] = previous;
    }
  }
  setShareViewSettings(workspace, workspace.settings.shareViewSettings);
  settleChartFolders(workspace);
  return workspace;
}

// legacyWind marks charts saved before version 3, whose recorded wind labels need correcting.
export function sanitizeGameRef(value) {
  if (!value || typeof value !== "object") return null;
  const gameId = cleanText(value.gameId, 80);
  const itemId = Number.isInteger(value.itemId) && value.itemId > 0 ? value.itemId : 0;
  if (!gameId || !itemId) return null;
  const ref = { gameId, itemId };
  if (Number.isInteger(value.saveSlot) && value.saveSlot >= 0) ref.saveSlot = value.saveSlot;
  if (value.layout?.kind === "vanilla") ref.layout = { kind: "vanilla" };
  if (value.layout?.kind === "scrambled") {
    const islandOffsets = sanitizeOffsets(value.layout.islandOffsets);
    if (islandOffsets) ref.layout = { kind: "scrambled", islandOffsets };
  }
  return ref;
}

export function cloneChartAsStandalone(chart) {
  const copy = structuredClone(chart);
  const now = new Date().toISOString();
  copy.id = makeId("chart");
  copy.gameRef = null;
  delete copy.pendingUnlisted;
  delete copy.pendingChartHidden;
  if (chart.gameRef?.layout?.kind === "scrambled" && !copy.scramble && !copy.recording?.islandOffsets?.length) {
    copy.recording = {
      ...(copy.recording && typeof copy.recording === "object" ? copy.recording : { game: "" }),
      world: copy.recording?.world?.kind === "scrambled" ? copy.recording.world : { kind: "scrambled" },
      islandOffsets: chart.gameRef.layout.islandOffsets.slice()
    };
  }
  copy.name = cleanText(`${chart.name} (copy)`, 80) || "Chart copy";
  copy.createdAt = now;
  copy.updatedAt = now;
  return sanitizeChart(copy);
}

export function sanitizeChart(value, { legacyWind = false } = {}) {
  if (!value || typeof value !== "object") return null;
  const base = createChart({ name: value.name, seed: value.seed });
  const view = value.view && typeof value.view === "object" ? value.view : {};
  base.id = cleanText(value.id, 120) || base.id;
  base.createdAt = validDate(value.createdAt) || base.createdAt;
  base.updatedAt = validDate(value.updatedAt) || base.updatedAt;
  base.view = {
    lat: clampNumber(view.lat, WORLD_BOUNDS.minLat, WORLD_BOUNDS.maxLat, base.view.lat),
    lon: clampNumber(view.lon, -VIEW_LON_LIMIT, VIEW_LON_LIMIT, base.view.lon),
    zoom: clampNumber(view.zoom, MIN_ZOOM, MAX_ZOOM, base.view.zoom)
  };
  base.layers = Object.fromEntries(Object.entries(LAYER_DEFAULTS).map(([key, shown]) => [key, shown ? value.layers?.[key] !== false : value.layers?.[key] === true]));
  upgradeMapLayers(base.layers, value.layers ?? {}, Boolean(value.scramble) || value.recording?.world?.kind === "scrambled");
  base.circumnavigation = value.circumnavigation === true;
  base.speedKn = clampNumber(value.speedKn, 0.1, 30, base.speedKn);
  base.measureSpeedKn = clampNumber(value.measureSpeedKn ?? base.speedKn, 0.1, 30, base.speedKn);
  base.clockPercent = clampNumber(value.clockPercent, MIN_CLOCK_PERCENT, MAX_CLOCK_PERCENT, base.clockPercent);
  base.features = arrayOf(value.features, sanitizeFeature);
  base.route = arrayOf(value.route, sanitizeRoutePoint);
  base.savedRoutes = arrayOf(value.savedRoutes, sanitizeSavedRoute);
  base.track = arrayOf(value.track, (point) => sanitizeTrackPoint(point, legacyWind));
  // The 0.8.0 test build kept DR positions among other plotted positions, as fixes of kind "dr".
  base.drPositions = arrayOf(value.drPositions ?? (value.fixes ?? []).filter((fix) => fix?.kind === "dr"), sanitizeDrPosition);
  base.drPercent = clampNumber(value.drPercent, 0, 100, base.drPercent);
  base.strokes = arrayOf(value.strokes, (s) => sanitizeArt(s, true));
  const assets = new Map(sanitizeImageAssets(value.imageAssets).map((asset) => [asset.id, asset]));
  base.artwork = arrayOf(value.artwork, (a) => sanitizeArt(a, false)).filter((a) => assets.has(a.assetId));
  base.imageAssets = [...assets.values()];
  pruneImages(base);
  base.notes = arrayOf(value.notes, sanitizeNote);
  base.gameRef = sanitizeGameRef(value.gameRef);
  // Items moved in or out of the list's hidden group while the game was closed, by "kind:id", for its next connection.
  const pending = base.gameRef && Object.entries(value.pendingUnlisted ?? {}).filter(([, unlisted]) => typeof unlisted === "boolean");
  if (pending?.length) base.pendingUnlisted = Object.fromEntries(pending);
  // Items hidden or shown on the chart while the game was closed, by "kind:id", for its next connection.
  const pendingHidden = base.gameRef && Object.entries(value.pendingChartHidden ?? {}).filter(([, hidden]) => typeof hidden === "boolean");
  if (pendingHidden?.length) base.pendingChartHidden = Object.fromEntries(pendingHidden);
  base.recording = sanitizeRecording(value.recording);
  base.visits = arrayOf(value.visits, sanitizeVisit);
  base.navigatorFixes = arrayOf(value.navigatorFixes, sanitizeNavigatorFix);
  base.navigatorTrack = arrayOf(value.navigatorTrack, sanitizeNavigatorLeg);
  base.climateDay = Number.isInteger(value.climateDay) && value.climateDay >= 0 && value.climateDay < 365 ? value.climateDay : null;
  base.equipment = sanitizeEquipment(value.equipment);
  base.comparisons = arrayOf(value.comparisons, sanitizeComparison).slice(0, MAX_COMPARISONS);
  base.compareStartId = cleanText(value.compareStartId, 120);
  // The folder it sits in under Manage charts; checked against the workspace's folders when it loads.
  const folderId = cleanText(value.folderId, 120);
  if (folderId) base.folderId = folderId;
  base.dismissedNotes = [...new Set(arrayOf(value.dismissedNotes, (id) => cleanText(id, 40) || null))].slice(-MAX_DISMISSED_NOTES);
  base.dismissedFixes = [...new Set(arrayOf(value.dismissedFixes, (key) => cleanText(key, 120) || null))].slice(-MAX_DISMISSED_NOTES);
  // A chart keeps one measure line; a new measurement replaces it.
  base.measures = arrayOf(value.measures, sanitizeMeasure).slice(-1);
  base.winds = arrayOf(value.winds, sanitizeWind);
  base.searches = arrayOf(value.searches, sanitizeSearch);
  base.segments = arrayOf(value.segments, sanitizeSegment);
  // Older imports saved the wind choice as a layer. Use that as the default when no import flag was saved.
  const scramble = sanitizeScramble(value.scramble, base.layers.expandedWinds);
  if (scramble) base.scramble = scramble;
  // 0.9.13 and 0.9.14 kept 140 miles a degree whatever the game clock. A search's distance came from the
  // mission screen in the game's miles, so it stays as entered and now lands where the game means. Rough areas
  // and DR error circles were sized on the chart, so they're rescaled once to stay where they were drawn.
  if (value.gameMiles !== true && base.clockPercent !== 100) {
    const scale = base.clockPercent / 100;
    for (const feature of base.features) if (feature.rangeNm > 0) feature.rangeNm = Math.min(MAX_RANGE_NM, feature.rangeNm * scale);
    for (const position of base.drPositions) position.sigmaNm = position.sigmaNm * scale;
  }
  followAnchors(base);
  return base;
}

function defaultLayout() {
  return { leftWidth: 270, rightWidth: 320, leftOpen: true, rightOpen: true, toolsExpanded: false, toolbarHidden: false };
}

function sanitizeLayout(value) {
  const fallback = defaultLayout();
  return {
    leftWidth: clampNumber(value?.leftWidth, 190, 480, fallback.leftWidth),
    rightWidth: clampNumber(value?.rightWidth, 190, 480, fallback.rightWidth),
    leftOpen: value?.leftOpen !== false,
    rightOpen: value?.rightOpen !== false,
    toolsExpanded: value?.toolsExpanded === true,
    toolbarHidden: value?.toolbarHidden === true
  };
}

export function createFeature({ lat, lon, name = "New location", notes = "", day = "", time = "", rangeNm = 0, islandId = "", showIsland = true, boatIds = [], icon = "", size = "", discovery = null }) {
  return sanitizeFeature({ id: makeId("feature"), lat, lon, name, notes, day, time, rangeNm, islandId, showIsland, boatIds, icon, size, discovery });
}

export function locationRangeForType(type, rangeNm) {
  if (type !== "area") return 0;
  const value = Number(rangeNm);
  return Number.isFinite(value) && value > 0 ? clampNumber(value, 0.1, MAX_RANGE_NM, 10) : 10;
}

// Kept lines come in the three colours the Sailwind web map draws with.
export const LINE_COLOURS = Object.freeze(["red", "blue", "green"]);

// A measure line kept on the chart as a line of its own.
export function createLine(measure, color = LINE_COLOURS[0]) {
  return sanitizeSegment({ id: makeId("line"), lat: measure.lat, lon: measure.lon, end: measure.end, color });
}

export function createMeasure(from, to) {
  return sanitizeMeasure({ id: makeId("measure"), lat: from.lat, lon: from.lon, end: { lat: to.lat, lon: to.lon } });
}

export function createWind({ lat, lon, bearing, label = "", day = "", time = "" }) {
  return sanitizeWind({ id: makeId("wind"), lat, lon, bearing, label, day, time });
}

export function createRoutePoint({ lat, lon, name = "", notes = "", day = "", time = "" }) {
  return sanitizeRoutePoint({ id: makeId("route"), lat, lon, name, notes, day, time });
}

// Saving moves the active route's waypoints, ids and all, into a separate route that stays editable.
export function archiveActiveRoute(chart) {
  if (!chart?.route?.length) return null;
  const savedRoutes = Array.isArray(chart.savedRoutes) ? chart.savedRoutes : (chart.savedRoutes = []);
  const archived = {
    id: makeId("saved-route"),
    name: `Route ${savedRoutes.length + 1}`,
    createdAt: new Date().toISOString(),
    hidden: false,
    points: chart.route.map(sanitizeRoutePoint).filter(Boolean)
  };
  savedRoutes.push(archived);
  const moved = new Set(archived.points.map((point) => point.id));
  for (const search of chart.searches ?? []) {
    if (search.anchor?.kind === "route" && moved.has(search.anchor.id)) search.anchor = { kind: "saved-point", id: search.anchor.id };
  }
  chart.route = [];
  chart.updatedAt = archived.createdAt;
  return archived;
}

export function visibleSavedRoutes(chart) {
  return chart.savedRoutes.filter((route) => !route.hidden);
}

export function savedRouteForPoint(chart, pointId) {
  return chart.savedRoutes.find((route) => route.points.some((point) => point.id === pointId)) ?? null;
}

// A search area is a rough heading and distance from where it was given: "about 120 nm SSE".
// A direction covers half the gap to the next either side (11.25° on a 16-point compass), and the
// distance is trusted to within a percentage. Searches are drawn on an 8, 16 or 32-point compass, the choices
// Scrambled Seas gives its mission directions on.
export const SEARCH_POINT_CHOICES = [8, 16, 32];
export const DEFAULT_SEARCH_POINTS = 16;
export const DEFAULT_SPREAD_DEG = 11.25;
export const DEFAULT_TOLERANCE_PCT = 10;

export function createSearch({ lat, lon, bearing, distanceNm, spreadDeg = DEFAULT_SPREAD_DEG, tolerancePct = DEFAULT_TOLERANCE_PCT, label = "", anchor = null, boatIds = [], islandId = "", recorded = false }) {
  return sanitizeSearch({ id: makeId("search"), lat, lon, bearing, distanceNm, spreadDeg, tolerancePct, label, anchor, boatIds, islandId, recorded });
}

// A search drawn from a mark or waypoint stays locked to it: its origin follows that item when it moves,
// and keeps its last position if the item is deleted.
const ANCHOR_KINDS = new Set(["feature", "route", "saved-point"]);

export function anchorTarget(chart, anchor) {
  return anchor && ANCHOR_KINDS.has(anchor.kind) ? itemForRef(chart, anchor) : null;
}

export function followAnchors(chart) {
  for (const search of chart.searches) {
    if (!search.anchor || search.locked) continue;
    const target = anchorTarget(chart, search.anchor);
    if (target) {
      search.lat = target.lat;
      search.lon = target.lon;
    } else {
      delete search.anchor;
    }
  }
  return chart;
}

// Every kind of item a selection can hold. A saved route owns its waypoints, which can also be selected alone.
const ITEM_LISTS = { feature: "features", route: "route", measure: "measures", line: "segments", wind: "winds", search: "searches", track: "track", dr: "drPositions", stroke: "strokes", art: "artwork", note: "notes", fix: "navigatorFixes", leg: "navigatorTrack" };
// An imported Scrambled Seas map's islands can be selected, noted and deleted, but never moved.
export const ITEM_KINDS = Object.freeze([...Object.keys(ITEM_LISTS), "saved-route", "saved-point", "map-island"]);
// Kinds that stay where they were worked out or imported: a DR position is where its course, speed and
// time put it, and so is a leg of the navigator's track.
const IMMOVABLE_KINDS = new Set(["map-island", "dr", "fix", "leg"]);

export function chartItems(chart, kind) {
  if (kind === "saved-route") return chart.savedRoutes;
  if (kind === "saved-point") return chart.savedRoutes.flatMap((route) => route.points);
  if (kind === "map-island") return chart.scramble?.islands ?? [];
  return chart[ITEM_LISTS[kind]] ?? [];
}

export function itemForRef(chart, ref) {
  return ref ? chartItems(chart, ref.kind).find((item) => item.id === ref.id) ?? null : null;
}

// A selected saved route stands for all of its waypoints.
function pointRefs(chart, refs) {
  return (refs ?? []).flatMap((ref) => ref?.kind === "saved-route"
    ? (itemForRef(chart, ref)?.points ?? []).map((point) => ({ kind: "saved-point", id: point.id }))
    : [ref]);
}

export function removeChartItems(chart, refs) {
  const idsOf = (kind) => new Set(refs.filter((ref) => ref.kind === kind).map((ref) => ref.id));
  const removedNotes = idsOf("note");
  const removedFixes = idsOf("fix");
  const removedLegs = idsOf("leg");
  const removedTrack = idsOf("track");
  const restoredFixIds = new Set();
  if (removedTrack.size) {
    for (const point of chart.track) {
      if (removedTrack.has(point.id) && Array.isArray(point.fromFixes)) {
        for (const fixId of point.fromFixes) restoredFixIds.add(fixId);
      }
    }
  }
  chart.dismissedFixes = [...new Set([...chart.dismissedFixes, ...chart.navigatorFixes.filter((fix) => removedFixes.has(fix.id)).map(navigatorFixKey), ...removedLegs])].slice(-MAX_DISMISSED_NOTES);
  dismissNotes(chart, chart.notes.filter((note) => removedNotes.has(note.id) && note.recorderId).map((note) => note.recorderId));
  for (const [kind, key] of Object.entries(ITEM_LISTS)) {
    const ids = idsOf(kind);
    if (ids.size) chart[key] = chart[key].filter((item) => !ids.has(item.id));
  }
  if (idsOf("art").size) pruneImages(chart);
  if (restoredFixIds.size) {
    const stillUsed = new Set(chart.track.flatMap((point) => Array.isArray(point.fromFixes) ? point.fromFixes : []));
    for (const fix of chart.navigatorFixes) {
      if (restoredFixIds.has(fix.id) && !stillUsed.has(fix.id)) delete fix.hidden;
    }
  }
  const mapIslands = idsOf("map-island");
  if (mapIslands.size && chart.scramble) chart.scramble.islands = chart.scramble.islands.filter((island) => !mapIslands.has(island.id));
  const routes = idsOf("saved-route");
  const points = idsOf("saved-point");
  for (const route of chart.savedRoutes) route.points = route.points.filter((point) => !points.has(point.id));
  chart.savedRoutes = chart.savedRoutes.filter((route) => !routes.has(route.id) && route.points.length);
  followAnchors(chart);
}

// Every kind but an imported map's islands, which never move, can be locked. A saved route is locked
// when all of its waypoints are.
export function isLocked(chart, ref) {
  const refs = pointRefs(chart, [ref]).filter((point) => point.kind !== "map-island");
  return refs.length > 0 && refs.every((point) => itemForRef(chart, point)?.locked === true);
}

export function setLocked(chart, refs, locked) {
  for (const ref of pointRefs(chart, refs)) {
    const item = ref.kind === "map-island" ? null : itemForRef(chart, ref);
    if (!item) continue;
    if (locked) item.locked = true;
    else delete item.locked;
  }
}

// The selected items the chart items list has a row for: not track positions, map islands or a saved route's waypoints.
export function listedRefs(chart, refs) {
  return refs.filter((ref) => !["track", "map-island", "saved-point"].includes(ref.kind) && itemForRef(chart, ref));
}

// Moves items in or out of the chart items list's hidden group. A saved route goes as one item.
export function setUnlisted(chart, refs, unlisted) {
  for (const ref of refs) {
    const item = itemForRef(chart, ref);
    if (!item) continue;
    if (unlisted) item.unlisted = true;
    else delete item.unlisted;
  }
}

// Gives a chart's items another copy's places in or out of the hidden group, and says whether any changed.
export function matchUnlisted(chart, other) {
  let changed = false;
  for (const kind of [...Object.keys(ITEM_LISTS), "saved-route"]) {
    const unlisted = new Set(chartItems(other, kind).filter((item) => item.unlisted).map((item) => item.id));
    for (const item of chartItems(chart, kind)) {
      if (unlisted.has(item.id) === (item.unlisted === true)) continue;
      changed = true;
      if (unlisted.has(item.id)) item.unlisted = true;
      else delete item.unlisted;
    }
  }
  return changed;
}

// Expands grouped drawings so hiding or showing any stroke in a group applies to all of its strokes.
export function expandVisibilityRefs(chart, refs) {
  const expanded = [];
  const seen = new Set();
  const add = (kind, id) => {
    const key = `${kind}:${id}`;
    if (!seen.has(key)) { seen.add(key); expanded.push({ kind, id }); }
  };
  for (const ref of refs ?? []) {
    if (!ref) continue;
    const item = itemForRef(chart, ref);
    if (!item) continue;
    if (ref.kind === "stroke" && item.groupId) {
      for (const stroke of chart.strokes) if (stroke.groupId === item.groupId) add("stroke", stroke.id);
    } else {
      add(ref.kind, ref.id);
    }
  }
  return expanded;
}

// Hides or shows individual items on the chart. Saved routes reuse their existing hidden flag.
export function setChartHidden(chart, refs, hidden) {
  for (const ref of expandVisibilityRefs(chart, refs)) {
    const item = itemForRef(chart, ref);
    if (!item) continue;
    if (ref.kind === "saved-route") item.hidden = Boolean(hidden);
    else if (hidden) item.chartHidden = true;
    else delete item.chartHidden;
  }
}

export function hasChartHiddenItems(chart) {
  for (const kind of Object.keys(ITEM_LISTS)) {
    if (chartItems(chart, kind).some((item) => item.chartHidden === true)) return true;
  }
  return chart.savedRoutes.some((route) => route.hidden === true);
}

// Restores all individually hidden items on the chart without changing layers, list hiding, or auto-hidden fixes.
export function showAllOnChart(chart) {
  for (const kind of Object.keys(ITEM_LISTS)) {
    for (const item of chartItems(chart, kind)) delete item.chartHidden;
  }
  for (const route of chart.savedRoutes) route.hidden = false;
}

// Reconciles individual chart visibility flags from another copy without raising a conflict.
export function matchChartHidden(chart, other) {
  let changed = false;
  for (const kind of Object.keys(ITEM_LISTS)) {
    const hidden = new Set(chartItems(other, kind).filter((item) => item.chartHidden === true).map((item) => item.id));
    for (const item of chartItems(chart, kind)) {
      if (hidden.has(item.id) === (item.chartHidden === true)) continue;
      changed = true;
      if (hidden.has(item.id)) item.chartHidden = true;
      else delete item.chartHidden;
    }
  }
  const hiddenRoutes = new Set(other.savedRoutes.filter((route) => route.hidden === true).map((route) => route.id));
  for (const route of chart.savedRoutes) {
    if (hiddenRoutes.has(route.id) === (route.hidden === true)) continue;
    changed = true;
    route.hidden = hiddenRoutes.has(route.id);
  }
  return changed;
}

// Category for temporary selection emphasis: rough areas, locations, and encounters are separate categories.
export function emphasisCategory(kind, item) {
  if (kind === "feature") return item?.rangeNm ? "area" : item?.icon ? "encounter" : "location";
  if (kind === "saved-point") return "saved-route";
  return kind;
}

export const EMPHASIS_DIM_ALPHA = 0.35;

// Returns dimAlpha for unselected items in a category that has a selected item when dimming is enabled; otherwise 1.
export function emphasisOpacity(chart, kind, item, refs, enabled, dimAlpha = EMPHASIS_DIM_ALPHA) {
  if (!enabled || !refs?.length || !item) return 1;
  const categories = new Set();
  const keys = new Set();
  const groups = new Set();
  const savedRoutes = new Set();
  for (const ref of refs) {
    const target = itemForRef(chart, ref);
    if (!target) continue;
    categories.add(emphasisCategory(ref.kind, target));
    keys.add(`${ref.kind}:${ref.id}`);
    if (ref.kind === "stroke" && target.groupId) groups.add(target.groupId);
    if (ref.kind === "saved-route") savedRoutes.add(ref.id);
    if (ref.kind === "saved-point") {
      const owner = savedRouteForPoint(chart, ref.id);
      if (owner) savedRoutes.add(owner.id);
    }
  }
  const category = emphasisCategory(kind, item);
  if (!categories.has(category)) return 1;
  if (keys.has(`${kind}:${item.id}`)) return 1;
  if (kind === "stroke" && item.groupId && groups.has(item.groupId)) return 1;
  if (kind === "saved-route" && savedRoutes.has(item.id)) return 1;
  if (kind === "saved-point" && savedRoutes.has(savedRouteForPoint(chart, item.id)?.id)) return 1;
  return dimAlpha;
}

export function translateChartItems(chart, refs, delta, { strict = false } = {}) {
  const unique = new Map();
  for (const ref of pointRefs(chart, refs)) {
    if (IMMOVABLE_KINDS.has(ref.kind)) continue;
    const item = itemForRef(chart, ref);
    if (item && !item.locked) unique.set(`${ref.kind}:${ref.id}`, { ref, item });
  }
  const selected = new Set(unique.keys());
  const moving = [...unique.values()].filter(({ ref, item }) => {
    if (ref.kind !== "search" || !item.anchor) return true;
    return !selected.has(`${item.anchor.kind}:${item.anchor.id}`);
  });
  const world = moving.filter(({ ref, item }) => !(ref.kind === "art" && item.fixed));
  const pinned = moving.filter(({ ref, item }) => ref.kind === "art" && item.fixed);
  let lat = Number(delta?.lat) || 0;
  let lon = Number(delta?.lon) || 0;
  // A measure line moves both of its ends.
  const limits = world.flatMap(({ item }) => item.end ? [item, item.end] : [item]).reduce((result, point) => ({
    minLat: Math.max(result.minLat, WORLD_BOUNDS.minLat - point.lat),
    maxLat: Math.min(result.maxLat, WORLD_BOUNDS.maxLat - point.lat),
    minLon: Math.max(result.minLon, WORLD_BOUNDS.minLon - point.lon),
    maxLon: Math.min(result.maxLon, WORLD_BOUNDS.maxLon - point.lon)
  }), { minLat: -Infinity, maxLat: Infinity, minLon: -Infinity, maxLon: Infinity });
  if (strict && (lat < limits.minLat || lat > limits.maxLat || lon < limits.minLon || lon > limits.maxLon)) {
    throw new Error("That move would put part of the selection outside the chart.");
  }
  lat = clampNumber(lat, limits.minLat, limits.maxLat, 0);
  lon = clampNumber(lon, limits.minLon, limits.maxLon, 0);
  for (const { ref, item } of world) {
    item.lat += lat;
    item.lon += lon;
    if (item.end) {
      item.end.lat += lat;
      item.end.lon += lon;
    }
    if (ref.kind === "search" && item.anchor) delete item.anchor;
  }
  const sdx = Number(delta?.screenX) || 0;
  const sdy = Number(delta?.screenY) || 0;
  if (sdx || sdy) {
    for (const { item } of pinned) {
      item.screenX = Math.round(clampNumber((item.screenX ?? 0.5) + sdx, 0, 1, 0.5) * 1e6) / 1e6;
      item.screenY = Math.round(clampNumber((item.screenY ?? 0.5) + sdy, 0, 1, 0.5) * 1e6) / 1e6;
    }
  }
  followAnchors(chart);
  return { lat, lon };
}

function sanitizeAnchor(value) {
  const id = cleanText(value?.id, 120);
  return id && ANCHOR_KINDS.has(value.kind) ? { kind: value.kind, id } : null;
}

function sanitizeSearch(value) {
  const bearing = sanitizeBearing(value);
  if (!bearing) return null;
  const distance = clampNumber(value.distanceNm, 0, MAX_SEARCH_NM, 0);
  if (!distance) return null;
  const anchor = sanitizeAnchor(value.anchor);
  const boatIds = sanitizeBoatIds(value);
  const islandId = cleanText(value.islandId, 120);
  return {
    ...bearing,
    ...(islandId && { islandId }),
    ...(value.recorded === true && { recorded: true }),
    ...(value.showIsland === false && { showIsland: false }),
    distanceNm: distance,
    spreadDeg: clampNumber(value.spreadDeg, 0, 90, DEFAULT_SPREAD_DEG),
    tolerancePct: clampNumber(value.tolerancePct, 0, 90, DEFAULT_TOLERANCE_PCT),
    ...(anchor && { anchor }),
    ...(boatIds.length && { boatIds }),
    ...itemFlags(value)
  };
}

// Halfway round the world at the fastest game clock: no mission can be farther than that.
// (Defined alongside MAX_RANGE_NM at the top of this file.)

export function searchExtent(search) {
  const marginNm = search.distanceNm * search.tolerancePct / 100;
  return {
    nearNm: Math.max(0, search.distanceNm - marginNm),
    farNm: search.distanceNm + marginNm,
    fromDeg: search.bearing - search.spreadDeg,
    toDeg: search.bearing + search.spreadDeg,
    centre: destinationPoint(search, search.bearing, search.distanceNm),
    // Across the wedge at its far edge: the widest stretch you may have to sweep.
    widthNm: 2 * (search.distanceNm + marginNm) * Math.sin(Math.min(search.spreadDeg, 90) * Math.PI / 180)
  };
}

export function insideSearch(search, point) {
  const { nearNm, farNm } = searchExtent(search);
  const nm = distanceNm(search, point);
  if (nm < nearNm || nm > farNm) return false;
  const offset = Math.abs(((bearingDegrees(search, point) - search.bearing + 540) % 360) - 180);
  return offset <= search.spreadDeg;
}

function searchPolygon(search) {
  const { nearNm, farNm, fromDeg, toDeg } = searchExtent(search);
  const steps = Math.max(2, Math.ceil((toDeg - fromDeg) / 2));
  const arc = (nm, reverse) => Array.from({ length: steps + 1 }, (_, index) => {
    const degrees = reverse ? toDeg - (toDeg - fromDeg) * index / steps : fromDeg + (toDeg - fromDeg) * index / steps;
    return destinationPoint(search, degrees, nm);
  });
  return [...arc(farNm, false), ...arc(nearNm, true)];
}

function segmentsIntersect(a, b, c, d) {
  const cross = (p, q, r) => (q.lon - p.lon) * (r.lat - p.lat) - (q.lat - p.lat) * (r.lon - p.lon);
  const onSegment = (p, q, r) => q.lon >= Math.min(p.lon, r.lon) - 1e-9 && q.lon <= Math.max(p.lon, r.lon) + 1e-9
    && q.lat >= Math.min(p.lat, r.lat) - 1e-9 && q.lat <= Math.max(p.lat, r.lat) + 1e-9;
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
  return (Math.abs(abC) < 1e-9 && onSegment(a, c, b))
    || (Math.abs(abD) < 1e-9 && onSegment(a, d, b))
    || (Math.abs(cdA) < 1e-9 && onSegment(c, a, d))
    || (Math.abs(cdB) < 1e-9 && onSegment(c, b, d));
}

function segmentIntersectionPoint(a, b, c, d) {
  const r = { x: b.lon - a.lon, y: b.lat - a.lat };
  const s = { x: d.lon - c.lon, y: d.lat - c.lat };
  const denominator = r.x * s.y - r.y * s.x;
  if (Math.abs(denominator) < 1e-12) return null;
  const offset = { x: c.lon - a.lon, y: c.lat - a.lat };
  const t = (offset.x * s.y - offset.y * s.x) / denominator;
  const u = (offset.x * r.y - offset.y * r.x) / denominator;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { lat: a.lat + r.y * t, lon: a.lon + r.x * t };
}

function searchBounds(search) {
  const radiusDeg = (search.distanceNm * (1 + search.tolerancePct / 100)) / milesPerDegree;
  return {
    minLat: search.lat - radiusDeg,
    maxLat: search.lat + radiusDeg,
    minLon: search.lon - radiusDeg,
    maxLon: search.lon + radiusDeg
  };
}

export function searchAreasOverlap(first, second) {
  const aBounds = searchBounds(first);
  const bBounds = searchBounds(second);
  if (aBounds.maxLat < bBounds.minLat || bBounds.maxLat < aBounds.minLat
    || aBounds.maxLon < bBounds.minLon || bBounds.maxLon < aBounds.minLon) return false;
  const a = searchPolygon(first);
  const b = searchPolygon(second);
  if (a.some((point) => insideSearch(second, point)) || b.some((point) => insideSearch(first, point))) return true;
  for (let ai = 0; ai < a.length; ai += 1) {
    const aNext = (ai + 1) % a.length;
    for (let bi = 0; bi < b.length; bi += 1) {
      if (segmentsIntersect(a[ai], a[aNext], b[bi], b[(bi + 1) % b.length])) return true;
    }
  }
  return false;
}

// The middle of the stretch every one of these searches covers, or null when they share none.
export function commonSearchOverlap(searches) {
  if (!Array.isArray(searches) || searches.length < 2) return null;
  const polygons = searches.map(searchPolygon);
  const candidates = [
    ...polygons.flat(),
    ...searches.map((search) => searchExtent(search).centre)
  ];
  for (let first = 0; first < polygons.length; first += 1) {
    for (let second = first + 1; second < polygons.length; second += 1) {
      const a = polygons[first];
      const b = polygons[second];
      for (let ai = 0; ai < a.length; ai += 1) {
        for (let bi = 0; bi < b.length; bi += 1) {
          const point = segmentIntersectionPoint(a[ai], a[(ai + 1) % a.length], b[bi], b[(bi + 1) % b.length]);
          if (point) candidates.push(point);
        }
      }
    }
  }
  // The shared stretch's corners: outline points and crossings that lie inside every search.
  const shared = candidates.filter((point) => searches.every((search) => insideSearch(search, point)));
  if (!shared.length) return null;
  const middle = {
    lat: shared.reduce((sum, point) => sum + point.lat, 0) / shared.length,
    lon: shared.reduce((sum, point) => sum + point.lon, 0) / shared.length
  };
  if (searches.every((search) => insideSearch(search, middle))) return middle;
  // A curved stretch can leave its middle outside it; the nearest corner is always inside.
  const distance = (point) => Math.hypot(point.lat - middle.lat, point.lon - middle.lon);
  return shared.reduce((nearest, point) => distance(point) < distance(nearest) ? point : nearest);
}

// Searches for the same place that overlap share one island and name, drawn where they all meet.
// Maps each such search to that point for the one that carries the name, and to null for the rest.
export function searchIconAnchors(searches) {
  const named = searchNameLabelIds(searches);
  const anchors = new Map();
  for (const group of searchOverlapGroups(searches)) {
    const centre = commonSearchOverlap(group);
    for (const search of group) anchors.set(search.id, named.has(search.id) ? centre : null);
  }
  return anchors;
}

// Resolving a named search answers every search with that name. An unnamed search stands alone.
export function searchesAnsweredBy(searches, search) {
  const name = cleanText(search.label, 100).toLowerCase();
  return name ? searches.filter((other) => cleanText(other.label, 100).toLowerCase() === name) : [search];
}

export function searchOverlapGroups(searches) {
  const named = (searches ?? []).filter((search) => search?.id && cleanText(search.label, 100));
  const remaining = new Set(named.map((_, index) => index));
  const groups = [];
  while (remaining.size) {
    const seed = remaining.values().next().value;
    const label = cleanText(named[seed].label, 100).toLowerCase();
    const component = [];
    const queue = [seed];
    remaining.delete(seed);
    while (queue.length) {
      const index = queue.shift();
      component.push(named[index]);
      for (const other of [...remaining]) {
        if (cleanText(named[other].label, 100).toLowerCase() !== label || !searchAreasOverlap(named[index], named[other])) continue;
        remaining.delete(other);
        queue.push(other);
      }
    }
    if (component.length > 1 && commonSearchOverlap(component)) groups.push(component);
  }
  return groups;
}

export function searchEvidenceOpacity(hasOverlap) {
  return hasOverlap ? 0 : 0.12;
}

let cachedOverlapKey = "";
let cachedOverlapLayout = null;

// Memoizes overlap groups, shared anchors and visible names so panning, zooming and pointer moves
// do not re-run polygon intersections every frame when the search areas themselves have not changed.
export function searchOverlapLayout(searches) {
  const list = searches ?? [];
  const key = `${milesPerDegree}|` + list.map((s) => `${s?.id ?? ""}:${cleanText(s?.label, 100).toLowerCase()}:${s?.lat}:${s?.lon}:${s?.bearing}:${s?.distanceNm}:${s?.spreadDeg}:${s?.tolerancePct}`).join(";");
  if (cachedOverlapLayout && key === cachedOverlapKey) return cachedOverlapLayout;
  const namedLabels = searchNameLabelIds(list);
  const groups = searchOverlapGroups(list);
  const overlapCentres = new Map();
  const anchors = new Map();
  const overlapById = new Map();
  for (const group of groups) {
    const centre = commonSearchOverlap(group);
    for (const search of group) {
      overlapCentres.set(search.id, centre);
      anchors.set(search.id, namedLabels.has(search.id) ? centre : null);
      overlapById.set(search.id, group);
    }
  }
  cachedOverlapKey = key;
  cachedOverlapLayout = { groups, namedLabels, anchors, overlapCentres, overlapById };
  return cachedOverlapLayout;
}

export function chartItemFocusPoint(kind, item) {
  if (kind === "search") return searchExtent(item).centre;
  if (kind === "leg") return { lat: (item.fromLat + item.lat) / 2, lon: (item.fromLon + item.lon) / 2 };
  if (kind === "measure" || kind === "line") return { lat: (item.lat + item.end.lat) / 2, lon: (item.lon + item.end.lon) / 2 };
  if (kind === "saved-route") {
    const lats = item.points.map((point) => point.lat);
    const lons = item.points.map((point) => point.lon);
    return { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lon: (Math.min(...lons) + Math.max(...lons)) / 2 };
  }
  return item;
}

const LANDMARK_LABEL_PRIORITY = new Map([
  ["gold rock", 0],
  ["dragon cliffs", 1],
  ["kicia", 2],
  ["fort aestrin", 3]
]);

// Border Expander's trade winds: the game's three, and two more in the south. Where they overlap,
// the smallest wins, as in Border Expander.
const BORDER_EXPANDER_WINDS = Object.freeze([
  { zone: "aestrin", minLon: -200, maxLon: 200, minLat: 33, maxLat: 90, east: 1, north: 0.5 },
  { zone: "alankh", minLon: -200, maxLon: -2, minLat: 30, maxLat: 33, east: 0.75, north: 0.75 },
  { zone: "emerald", minLon: -2, maxLon: 200, minLat: 30, maxLat: 32, east: -1, north: -0.5 },
  { zone: "southEasterly", minLon: -200, maxLon: 200, minLat: -30, maxLat: 15, east: -1, north: 0.5 },
  { zone: "southWesterly", minLon: -200, maxLon: 200, minLat: -60, maxLat: -33, east: 1, north: -0.5 }
].sort((a, b) => (a.maxLon - a.minLon) * (a.maxLat - a.minLat) - (b.maxLon - b.minLon) * (b.maxLat - b.minLat)));

// The game's permanent trade wind at a position: which of its wind zones this is, and the east and
// north parts of the direction the wind blows toward. Null where there is none: the game has no trade
// wind south of 30°N, and Border Expander adds its own bands.
export function tradeWindAt(lat, lon, borderExpander = false) {
  if (borderExpander) {
    const band = BORDER_EXPANDER_WINDS.find((wind) => lon >= wind.minLon && lon < wind.maxLon && lat >= wind.minLat && lat < wind.maxLat);
    return band ? { zone: band.zone, east: band.east, north: band.north } : null;
  }
  if (lat < 30) return null;
  if (lat > 33) return { zone: "aestrin", east: 1, north: 0.5 };
  if (lon < -2) return { zone: "alankh", east: 0.75, north: 0.75 };
  if (lat < 32) return { zone: "emerald", east: -1, north: -0.5 };
  return null;
}

const LABEL_GAP_PX = 6;
const LABEL_HEIGHT_PX = 14;

// The labels that fit without covering one another. Each item is the centre of its label's top edge
// and the label's width; where two would overlap, the selected, landmark or higher-priority one stays.
export function clusteredLabelIds(items) {
  const candidates = (items ?? []).filter((item) => item?.id && String(item.name ?? "").trim()
    && Number.isFinite(Number(item.x)) && Number.isFinite(Number(item.y)));
  const width = (item) => Number(item.width) > 0 ? Number(item.width) : String(item.name).trim().length * 6.5;
  const ranked = candidates.map((item, index) => ({ item, index }))
    .sort((a, b) => Number(Boolean(b.item.selected)) - Number(Boolean(a.item.selected))
    || (LANDMARK_LABEL_PRIORITY.get(String(a.item.name).trim().toLowerCase()) ?? 99)
      - (LANDMARK_LABEL_PRIORITY.get(String(b.item.name).trim().toLowerCase()) ?? 99)
    || (Number.isFinite(Number(a.item.priority)) ? Number(a.item.priority) : 50)
      - (Number.isFinite(Number(b.item.priority)) ? Number(b.item.priority) : 50)
    || a.index - b.index);
  const accepted = [];
  const visible = new Set();
  for (const { item } of ranked) {
    if (accepted.some((other) => Math.abs(Number(item.x) - Number(other.x)) < (width(item) + width(other)) / 2 + LABEL_GAP_PX
      && Math.abs(Number(item.y) - Number(other.y)) < LABEL_HEIGHT_PX + LABEL_GAP_PX)) continue;
    accepted.push(item);
    visible.add(item.id);
  }
  return visible;
}

export function searchNameLabelIds(searches) {
  const named = (searches ?? []).filter((search) => search?.id && cleanText(search.label, 100));
  const remaining = new Set(named.map((_, index) => index));
  const visible = new Set();
  while (remaining.size) {
    const seed = remaining.values().next().value;
    const label = cleanText(named[seed].label, 100).toLowerCase();
    const component = [];
    const queue = [seed];
    remaining.delete(seed);
    while (queue.length) {
      const index = queue.shift();
      component.push(index);
      for (const other of [...remaining]) {
        if (cleanText(named[other].label, 100).toLowerCase() !== label || !searchAreasOverlap(named[index], named[other])) continue;
        remaining.delete(other);
        queue.push(other);
      }
    }
    const centres = component.map((index) => searchExtent(named[index]).centre);
    const centre = centres.reduce((sum, point) => ({
      lat: sum.lat + point.lat / centres.length,
      lon: sum.lon + point.lon / centres.length
    }), { lat: 0, lon: 0 });
    const winner = component.map((index, position) => ({ index, point: centres[position] }))
      .sort((a, b) => Math.hypot(a.point.lat - centre.lat, a.point.lon - centre.lon)
        - Math.hypot(b.point.lat - centre.lat, b.point.lon - centre.lon)
        || a.index - b.index)[0];
    visible.add(named[winner.index].id);
  }
  return visible;
}

export function searchChartLabel(search, showName = true) {
  return showName ? cleanText(search?.label, 100) : "";
}

// A location's or encounter's notes, written in its inspector or an encounter's popout.
export const MAX_ENCOUNTER_NOTES = 1000;

// An encounter is a location drawn with what was seen there; a rough area with an icon is still an area.
export function isEncounter(feature) {
  return Boolean(feature?.icon) && !(feature.rangeNm > 0);
}

function areaStyle(value) {
  return {
    ...(LINE_COLOURS.includes(value?.areaColor) ? { areaColor: value.areaColor } : {}),
    ...(value?.areaFill === false ? { areaFill: false } : {})
  };
}

function sanitizeFeature(value) {
  if (!value || !isFiniteCoordinate(value.lat, value.lon)) return null;
  const islandId = cleanText(value.islandId, 120);
  const boatIds = sanitizeBoatIds(value);
  const discovery = sanitizeDiscovery(value.discovery) ?? sanitizeDiscovery(value.landfall);
  const pin = value.discovery?.pin;
  if (discovery && Number.isFinite(pin?.lat) && Number.isFinite(pin?.lon) && isFiniteCoordinate(pin.lat, pin.lon)) {
    discovery.pin = { lat: pin.lat, lon: pin.lon };
  }
  return {
    id: cleanText(value.id, 120) || makeId("feature"),
    lat: Number(value.lat),
    lon: Number(value.lon),
    name: discoveryLabel(cleanText(value.name, 100), discovery),
    notes: cleanText(value.notes, MAX_ENCOUNTER_NOTES),
    day: cleanText(value.day, 30),
    time: cleanText(value.time, 30),
    ...areaStyle(value),
    rangeNm: clampNumber(value.rangeNm, 0, MAX_RANGE_NM, 0),
    ...(islandId && { islandId }),
    showIsland: value.showIsland !== false,
    ...(value.showName === false && { showName: false }),
    ...(boatIds.length && { boatIds }),
    // An icon for what was seen there, drawn instead of the plain mark (icons.mjs).
    ...(isLocationIcon(value.icon) && { icon: value.icon }),
    ...(discovery && { discovery }),
    ...sizeField(value),
    ...itemFlags(value)
  };
}

function discoveryLabel(name, discovery) {
  if (discovery?.source !== "terra-incognita") return name;
  const generated = /^terra incognita (.+)$/.exec(discovery.islandId);
  if (!generated || (name !== cleanText(generated[1], 100) && name !== cleanText(discovery.islandId, 100))) return name;
  return terraIslandName(discovery.islandId) ?? name;
}

// The recorder's identity and island root stay with the location when the player renames or moves it.
// A "piece" discovery is a Fire Fish Lagoon islet, part of a numbered island in the game: its id is the chart's
// island id for it, and its island position is where that islet's outline sits.
function sanitizeDiscovery(value) {
  if (value?.source !== "native" && value?.source !== "terra-incognita" && value?.source !== "piece") return null;
  const { source, islandLat, islandLon } = value;
  if (!Number.isFinite(islandLat) || !Number.isFinite(islandLon) || !isFiniteCoordinate(islandLat, islandLon)) return null;
  const islandId = typeof value.islandId === "string" ? cleanText(value.islandId, 120) : "";
  if (!islandId || (source === "native" && !/^[1-9]\d*$/.test(islandId)) || (source === "piece" && !islandById(islandId))) return null;
  const { prefab, yaw } = value;
  return { source, islandId, islandLat, islandLon,
    ...(source === "terra-incognita" && typeof prefab === "string" && /^[a-z]+_\d+$/.test(prefab) &&
      Number.isInteger(yaw) && yaw >= 0 && yaw <= 270 && yaw % 90 === 0 && { prefab, yaw })
  };
}

// The boats at a location or search area, in the order they were added. Charts from before 0.6.14
// held one boat as boatId.
export const MAX_BOATS = 12;

function sanitizeBoatIds(value) {
  const ids = Array.isArray(value?.boatIds) ? value.boatIds : [value?.boatId];
  return [...new Set(ids.map((id) => cleanText(id, 120)).filter(Boolean))].slice(0, MAX_BOATS);
}

// A locked item stays where it is until it is unlocked. An unlisted one sits in the chart items list's
// hidden group; the chart still shows it.
function itemFlags(value) {
  return { ...(value?.locked === true && { locked: true }), ...unlistedFlag(value), ...chartHiddenFlag(value) };
}

function unlistedFlag(value) {
  return value?.unlisted === true ? { unlisted: true } : {};
}

function chartHiddenFlag(value) {
  return value?.chartHidden === true ? { chartHidden: true } : {};
}

function sanitizeBearing(value) {
  const point = sanitizePoint(value, "bearing");
  if (!point || !Number.isFinite(Number(value.bearing))) return null;
  return {
    id: point.id,
    lat: point.lat,
    lon: point.lon,
    bearing: ((Number(value.bearing) % 360) + 360) % 360,
    label: cleanText(value.label, 100)
  };
}

function sanitizeMeasure(value) {
  const point = sanitizePoint(value, "measure");
  if (!point || !isFiniteCoordinate(value.end?.lat, value.end?.lon)) return null;
  return { id: point.id, lat: point.lat, lon: point.lon, end: { lat: Number(value.end.lat), lon: Number(value.end.lon) }, ...itemFlags(value) };
}

function sanitizeWind(value) {
  const wind = sanitizeBearing(value);
  if (!wind) return null;
  const label = cleanText(value.label, 100);
  return {
    id: cleanText(value.id, 120) || makeId("wind"),
    lat: wind.lat,
    lon: wind.lon,
    bearing: wind.bearing,
    label: label.toLowerCase() === "trade wind" ? "" : label,
    day: cleanText(value.day, 30),
    time: cleanText(value.time, 30),
    ...itemFlags(value)
  };
}

// A note about a place: free text, with the details of where and when it was written. A note from Voyage
// Recorder keeps its id there as recorderId, and what the recorder noted beside it.
export const MAX_NOTE_LENGTH = 20000;
const MAX_DISMISSED_NOTES = 5000;

export function createNote(values) {
  return sanitizeNote({ ...values, id: makeId("note") });
}

function sanitizeNote(value) {
  const point = sanitizePoint(value, "note", isRecordedCoordinate);
  if (!point) return null;
  const recorderId = cleanText(value.recorderId, 40);
  const boat = cleanText(value.boat, 60);
  return {
    ...point,
    text: String(value.text ?? "").slice(0, MAX_NOTE_LENGTH),
    day: cleanText(value.day, 30),
    time: cleanText(value.time, 30),
    t: Number.isFinite(value.t) && value.t >= 0 ? Number(value.t) : null,
    ...(recorderId && { recorderId }),
    ...(boat && { boat }),
    ...(Number.isFinite(value.course) && { course: normalizeDegrees(value.course) }),
    ...(Number.isFinite(value.knots) && value.knots >= 0 && { knots: Number(value.knots) }),
    ...(Number.isFinite(value.hull) && value.hull >= 0 && value.hull <= 100 && { hull: Math.round(value.hull) }),
    ...(Number.isFinite(value.windDeg) && { windDeg: normalizeDegrees(value.windDeg) }),
    ...sizeField(value),
    ...itemFlags(value)
  };
}

// How big a location's mark, an encounter or a note's icon is drawn. An item without its own size follows the
// default icon size in Settings.
export const ICON_SIZES = Object.freeze({ tiny: 0.55, small: 0.75, normal: 1, large: 1.4 });
export const ICON_SIZE_CHOICES = Object.freeze([
  { id: "tiny", label: "Tiny" }, { id: "small", label: "Small" }, { id: "normal", label: "Normal" }, { id: "large", label: "Large" }
]);

export function iconScale(item, defaultSize = "normal") {
  return ICON_SIZES[item?.size] ?? ICON_SIZES[defaultSize] ?? 1;
}

function sizeField(value) {
  return Object.hasOwn(ICON_SIZES, value?.size) ? { size: value.size } : {};
}

function dismissNotes(chart, recorderIds) {
  if (!recorderIds.length) return;
  chart.dismissedNotes = [...new Set([...chart.dismissedNotes, ...recorderIds])].slice(-MAX_DISMISSED_NOTES);
}

// The Voyage Recorder notes not yet on the chart and not deleted from it, as chart notes.
export function newRecorderNotes(chart, recorded) {
  const known = new Set([...chart.notes.map((note) => note.recorderId).filter(Boolean), ...chart.dismissedNotes]);
  const notes = [];
  for (const entry of recorded) {
    if (!entry.recorderId || known.has(entry.recorderId)) continue;
    known.add(entry.recorderId);
    const note = createNote(entry);
    if (note) notes.push(note);
  }
  return notes;
}

export function sanitizeImageAssets(list) {
  return arrayOf(list, (asset) => {
    const id = cleanText(asset?.id, 120);
    return id && pngSize(asset?.png) ? { id, png: asset.png } : null;
  });
}

function pruneImages(chart) {
  const used = new Set(chart.artwork.map((a) => a.assetId));
  chart.imageAssets = chart.imageAssets.filter((asset) => used.has(asset.id));
}

// Reject oversized embedded images before handing them to the browser decoder.
export function pngSize(png) {
  if (typeof png !== "string" || png.length < 60 || png.length > 6000000 || !png.startsWith("iVBORw0KGgoAAAANSUhEUg")) return null;
  try {
    const bytes = new DataView(Uint8Array.from(atob(png.slice(0, 32)), (c) => c.charCodeAt(0)).buffer);
    const width = bytes.getUint32(16), height = bytes.getUint32(20);
    return width && height && width <= 1024 && height <= 1024 ? { width, height } : null;
  } catch { return null; }
}

function sanitizeArt(value, stroke) {
  const point = sanitizePoint(value, stroke ? "stroke" : "art");
  if (!point) return null;
  const { id, lat, lon, name } = point;
  const common = {
    id, lat, lon, ...itemFlags(value),
    color: /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : "#382718",
    width: clampNumber(value.width, 1, stroke ? 40 : 2048, 3),
    baseZoom: clampNumber(value.baseZoom, 1, 100000, 30),
    opacity: clampNumber(value.opacity, 0, 100, 100)
  };
  if (stroke) {
    const p = value.points;
    if (!Array.isArray(p) || p.length < 2 || p.length > 32768 || p.length % 2 || !p.every((n) => Number.isFinite(n) && Math.abs(n) <= 720)) return null;
    const rawPressures = value.pressures;
    const pressures = Array.isArray(rawPressures) && rawPressures.length * 2 === p.length && rawPressures.every((n) => Number.isFinite(n))
      ? rawPressures.map((n) => Math.round(clampNumber(n, 0.05, 1, 0.5) * 100) / 100)
      : null;
    return { ...common, ...(cleanText(value.groupId,120) && { groupId: cleanText(value.groupId,120), name: name || "Drawing" }), brush: isBrush(value.brush) ? value.brush : "fountain", points: p.slice(), ...(pressures && { pressures }) };
  }
  return {
    ...common, name, assetId: cleanText(value.assetId, 120),
    rotation: Number.isFinite(value.rotation) ? value.rotation % 360 : 0, fixed: value.fixed === true,
    ...(value.fixed === true && {
      screenX: clampNumber(value.screenX, 0, 1, 0.5),
      screenY: clampNumber(value.screenY, 0, 1, 0.5)
    }),
    style: ["ink", "parchment", "oil"].includes(value.style) ? value.style : "original"
  };
}

function sanitizePoint(value, prefix, valid = isFiniteCoordinate) {
  if (!value || !valid(value.lat, value.lon)) return null;
  return {
    id: cleanText(value.id, 120) || makeId(prefix),
    lat: Number(value.lat),
    lon: Number(value.lon),
    name: cleanText(value.name, 100)
  };
}

function sanitizeRoutePoint(value) {
  const point = sanitizePoint(value, "route");
  return point ? { ...point, notes: cleanText(value.notes, 1000), day: cleanText(value.day, 30), time: cleanText(value.time, 30), ...itemFlags(value) } : null;
}

function sanitizeSavedRoute(value) {
  const points = arrayOf(value?.points, sanitizeRoutePoint);
  if (!points.length) return null;
  return {
    id: cleanText(value.id, 120) || makeId("saved-route"),
    name: cleanText(value.name, 100) || "Saved route",
    createdAt: validDate(value.createdAt) || new Date().toISOString(),
    hidden: value.hidden === true,
    ...unlistedFlag(value),
    points
  };
}

// Race markers come from Voyage Recorder's marker menu (0.2.1 on).
const TRACK_EVENTS = ["start", "stop", "sleep", "wake", "mark", "race-start", "race-checkpoint", "race-finish"];

// A recorded position. t is absolute game hours (see gametime.mjs) and windDeg the direction the wind
// blows toward, in degrees; day, time and wind are their display text. Positions from charts saved
// before both were kept get t from their day and time text, and their wind labels corrected.
function sanitizeTrackPoint(value, legacyWind = false) {
  const point = sanitizePoint(value, "track", isRecordedCoordinate);
  if (!point) return null;
  const day = cleanText(value.day, 30);
  const time = cleanText(value.time, 30);
  let wind = cleanText(value.wind, 30);
  let windDeg = Number.isFinite(value.windDeg) ? normalizeDegrees(value.windDeg) : null;
  if (windDeg === null && legacyWind && COMPASS_POINTS.includes(wind)) windDeg = windFromMathAngle(COMPASS_POINTS.indexOf(wind) * COMPASS_STEP_DEG);
  if (windDeg !== null && (legacyWind || !wind)) wind = compassPoint(windDeg);
  const t = Number.isFinite(value.t) && value.t >= 0 ? Number(value.t) : parseDayTime(day, time);
  // What Voyage Recorder adds: the boat, its course and speed over ground, sleep and recording events,
  // and the first position after a load or new game, where the track always breaks.
  const boat = cleanText(value.boat, 60);
  const event = TRACK_EVENTS.includes(value.event) ? value.event : "";
  return {
    ...point,
    day,
    time,
    wind,
    t,
    windDeg,
    ...(boat && { boat }),
    ...(Number.isFinite(value.course) && { course: value.course >= 0 && value.course < 360 ? Number(value.course) : normalizeDegrees(value.course) }),
    ...(Number.isFinite(value.knots) && value.knots >= 0 && { knots: Number(value.knots) }),
    ...(Number.isFinite(value.hull) && value.hull >= 0 && value.hull <= 100 && { hull: Math.round(value.hull) }),
    ...(event && { event }),
    ...(value.newSession === true && { newSession: true }),
    // The first position of another game in the same save slot. What the chart knows of the game (its world,
    // mods and id) is the latest game's, so voyages are exported from the latest game only.
    ...(value.newGame === true && { newGame: true }),
    // The player connected this position to the one before it across a gap in the track, drawn solid.
    ...(value.joinPrevious === true && { joinPrevious: true }),
    // A recorded location or race marker's id from Voyage Recorder, so its undo can find it.
    ...(cleanText(value.markId, 40) && { markId: cleanText(value.markId, 40) }),
    ...((value.source === "voyage" || value.source === "plotted") && { source: value.source }),
    // Navigator fix ids hidden when this position was plotted from them, so deleting it brings them back.
    ...(Array.isArray(value.fromFixes) && value.fromFixes.length && {
      fromFixes: [...new Set(value.fromFixes.map((id) => cleanText(id, 120)).filter(Boolean))]
    }),
    // Real time (Unix seconds) and wind strength, from Voyage Recorder 0.2.0 on.
    ...(Number.isFinite(value.utc) && value.utc > 0 && { utc: Number(value.utc) }),
    ...(Number.isFinite(value.windKnots) && value.windKnots >= 0 && { windKnots: Number(value.windKnots) }),
    ...(Number.isFinite(value.windSpeed) && value.windSpeed >= 0 && { windSpeed: Number(value.windSpeed) }),
    ...itemFlags(value)
  };
}

function normalizeDegrees(value) {
  return ((Number(value) % 360) + 360) % 360;
}

// Coordinate Viewer writes the wind as atan2(z, x) of Sailwind's wind vector: degrees from east,
// counterclockwise, x being east and z north. The game moves air along that vector (sails feel it less
// the boat's own velocity), so it points downwind. As a compass bearing it blows toward 90 - angle.
export function windFromMathAngle(degrees) {
  return normalizeDegrees(90 - Number(degrees));
}

// A dead reckoning position: where course, speed and hours sailed put the boat from its starting point.
// sigmaNm is how far off it may be, t its game time when known.
export function createDrPosition(values) {
  return sanitizeDrPosition({ ...values, id: makeId("dr"), createdAt: new Date().toISOString() });
}

function sanitizeDrPosition(value) {
  if (!value || typeof value !== "object") return null;
  // Positions from the 0.8.0 test build kept what they were worked out from in inputs.
  const worked = value.inputs ?? value;
  const from = value.from ?? { lat: worked.fromLat, lon: worked.fromLon, label: worked.from };
  // Reckoned from a recorded position, which can be past the chart's edge.
  if (!isRecordedCoordinate(value.lat, value.lon) || !isRecordedCoordinate(from?.lat, from?.lon)) return null;
  return {
    id: cleanText(value.id, 120) || makeId("dr"),
    lat: Number(value.lat),
    lon: Number(value.lon),
    t: Number.isFinite(value.t) && value.t >= 0 ? Number(value.t) : null,
    sigmaNm: clampNumber(value.sigmaNm, 0, MAX_RANGE_NM, 0),
    label: cleanText(value.label, 100),
    course: normalizeDegrees(Number(worked.course) || 0),
    speedKn: clampNumber(worked.speedKn, 0, 40, 0),
    hours: clampNumber(worked.hours, 0, 1000, 0),
    percent: clampNumber(worked.percent, 0, 100, 0),
    from: { lat: Number(from.lat), lon: Number(from.lon), label: cleanText(from.label, 120) },
    createdAt: validDate(value.createdAt) || new Date().toISOString(),
    ...itemFlags(value)
  };
}

// Lines share the measure line's shape. Lines from older charts and web map files ran from a to b, and
// web map colours are names such as "redline"; anything else becomes the first colour.
function sanitizeSegment(value) {
  const start = value?.a ?? value;
  const end = value?.b ?? value?.end;
  if (!value || !isFiniteCoordinate(start?.lat, start?.lon) || !isFiniteCoordinate(end?.lat, end?.lon)) return null;
  const colour = String(value.color ?? "").toLowerCase();
  return {
    id: cleanText(value.id, 120) || makeId("line"),
    lat: Number(start.lat),
    lon: Number(start.lon),
    end: { lat: Number(end.lat), lon: Number(end.lon) },
    ...(value.name ? { name: cleanText(value.name, 100) } : {}),
    ...(value.showName === true ? { showName: true } : {}),
    color: LINE_COLOURS.find((name) => colour.includes(name)) ?? LINE_COLOURS[0],
    ...itemFlags(value)
  };
}

export function parseCoordinate(input, axis) {
  if (typeof input === "number") return validateAxis(input, axis);
  let text = String(input ?? "").trim().toUpperCase().replaceAll(",", ".");
  if (!text) throw new Error(`${axisLabel(axis)} is required.`);

  const cardinalMatch = text.match(/[NSEW]/g) ?? [];
  const cardinal = cardinalMatch.at(-1) ?? "";
  text = text.replace(/[NSEW]/g, " ");
  const numbers = text.match(/[-+]?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (!numbers.length || numbers.some((number) => !Number.isFinite(number))) {
    throw new Error(`Could not read ${axisLabel(axis).toLowerCase()}.`);
  }

  let sign = numbers[0] < 0 ? -1 : 1;
  let value = Math.abs(numbers[0]);
  if (numbers.length > 1) value += Math.abs(numbers[1]) / 60;
  if (numbers.length > 2) value += Math.abs(numbers[2]) / 3600;
  if (cardinal === "S" || cardinal === "W") sign = -1;
  if (cardinal === "N" || cardinal === "E") sign = 1;
  if ((axis === "lat" && /[EW]/.test(cardinal)) || (axis === "lon" && /[NS]/.test(cardinal))) {
    throw new Error(`${cardinal} is not valid for ${axisLabel(axis).toLowerCase()}.`);
  }
  return validateAxis(sign * value, axis);
}

export function formatCoordinate(value, axis, precision = 2) {
  const numeric = validateAxis(Number(value), axis);
  const cardinal = axis === "lat" ? (numeric < 0 ? "S" : "N") : (numeric < 0 ? "W" : "E");
  return `${Math.abs(numeric).toFixed(precision)}° ${cardinal}`;
}

export function distanceNm(a, b) {
  return Math.hypot(Number(b.lon) - Number(a.lon), Number(b.lat) - Number(a.lat)) * milesPerDegree;
}

export function bearingDegrees(a, b) {
  const radians = Math.atan2(Number(b.lon) - Number(a.lon), Number(b.lat) - Number(a.lat));
  return (radians * 180 / Math.PI + 360) % 360;
}

export function destinationPoint(origin, bearing, nm) {
  const radians = Number(bearing) * Math.PI / 180;
  const degrees = Number(nm) / milesPerDegree;
  return {
    lat: Number(origin.lat) + Math.cos(radians) * degrees,
    lon: Number(origin.lon) + Math.sin(radians) * degrees
  };
}

export function parseBearing(input) {
  const text = String(input ?? "").trim().toUpperCase().replaceAll(",", ".");
  if (!text) throw new Error("Bearing is required.");
  const compassIndex = COMPASS_POINTS.findIndex((point) => point.toUpperCase() === text);
  if (compassIndex >= 0) return compassIndex * COMPASS_STEP_DEG;
  const numeric = Number(text.replace(/[°\sT]+$/u, ""));
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 360) throw new Error("Bearing must be 0–360° or a compass point such as NE or NbE.");
  return numeric % 360;
}

export function formatDuration(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return "—";
  const totalMinutes = Math.round(hours * 60);
  const days = Math.floor(totalMinutes / 1440);
  const h = Math.floor((totalMinutes % 1440) / 60);
  const m = totalMinutes % 60;
  if (days) return `${days}d ${h}h`;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

// The 32 points of the compass, 11.25° apart: "NbE" is north by east.
const COMPASS_POINTS = ["N", "NbE", "NNE", "NEbN", "NE", "NEbE", "ENE", "EbN", "E", "EbS", "ESE", "SEbE", "SE", "SEbS", "SSE", "SbE", "S", "SbW", "SSW", "SWbS", "SW", "SWbW", "WSW", "WbS", "W", "WbN", "WNW", "NWbW", "NW", "NWbN", "NNW", "NbW"];
export const COMPASS_STEP_DEG = 360 / COMPASS_POINTS.length;

export function compassPoint(degrees) {
  return COMPASS_POINTS[Math.round(((degrees % 360) + 360) % 360 / COMPASS_STEP_DEG) % COMPASS_POINTS.length];
}

// A track position's wind named as weather charts name it, by where it comes from. windDeg is where it blows
// toward, as its arrow points; wind text without a bearing shows as it was written.
export function trackWindText(point) {
  return Number.isFinite(point.windDeg) ? compassPoint(point.windDeg + 180) : point.wind;
}

const WORLD_WIDTH = WORLD_BOUNDS.maxLon - WORLD_BOUNDS.minLon;

// Where a leg from one point heads for the other. Around the world, a leg more than half the chart
// wide goes the other way instead, out past one edge to a copy of its end beyond it.
export function legEnd(from, to, wrap = false) {
  const lon = Number(to.lon) - Number(from.lon);
  if (!wrap || Math.abs(lon) <= WORLD_WIDTH / 2) return to;
  return { lat: to.lat, lon: to.lon - Math.sign(lon) * WORLD_WIDTH };
}

function wrapLon(lon) {
  return lon > WORLD_BOUNDS.maxLon ? lon - WORLD_WIDTH : lon < WORLD_BOUNDS.minLon ? lon + WORLD_WIDTH : lon;
}

// The stretches a leg draws as: one, or for a leg across the edge, one out to the edge it crosses
// and one in from the opposite edge.
export function legPieces(leg) {
  if (leg.end === leg.to) return [[leg.from, leg.to]];
  const edge = leg.end.lon > leg.from.lon ? WORLD_BOUNDS.maxLon : WORLD_BOUNDS.minLon;
  const lat = leg.from.lat + (leg.end.lat - leg.from.lat) * (edge - leg.from.lon) / (leg.end.lon - leg.from.lon);
  return [[leg.from, { lat, lon: edge }], [{ lat, lon: edge + leg.to.lon - leg.end.lon }, leg.to]];
}

export function summarizeRoute(route, wrap = false) {
  const legs = [];
  let totalNm = 0;
  for (let index = 1; index < route.length; index += 1) {
    const from = route[index - 1];
    const to = route[index];
    const end = legEnd(from, to, wrap);
    const nm = distanceNm(from, end);
    const bearing = bearingDegrees(from, end);
    totalNm += nm;
    const mid = { lat: (from.lat + end.lat) / 2, lon: wrapLon((from.lon + end.lon) / 2) };
    legs.push({ index, from, to, end, mid, nm, bearing, compass: compassPoint(bearing) });
  }
  return { legs, totalNm };
}

export function parseCoordinateViewer(text) {
  const points = [];
  let day = "";
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const dayMatch = line.match(/^Day\s*:\s*(.+)$/i);
    if (dayMatch) {
      day = cleanText(dayMatch[1], 30);
      continue;
    }
    const normalized = line.replace(/(?<=\d),(?=\d)/g, ".");
    const parts = normalized.split(/\s+/);
    if (parts.length < 2) continue;
    const lat = Number(parts[0]);
    const lon = Number(parts[1]);
    if (!isRecordedCoordinate(lat, lon)) continue;
    // Each position keeps its game time to the full precision written, and the wind as a bearing.
    let time = "";
    let wind = "";
    let t = null;
    let windDeg = null;
    if (parts.length >= 4 && Number.isFinite(Number(parts[2])) && Number.isFinite(Number(parts[3]))) {
      const hours = Number(parts[2]);
      t = day ? parseDayTime(day, hours) : null;
      time = clockText(hours);
      windDeg = windFromMathAngle(Number(parts[3]));
      wind = compassPoint(windDeg);
    }
    // Recorded positions start locked, so a stray drag can't move where you really were.
    points.push({ id: makeId("track"), lat, lon, name: "", day, time, wind, t, windDeg, locked: true });
  }
  if (!points.length) throw new Error("No valid Coordinate Viewer positions were found.");
  return points;
}

// Voyage Recorder writes one JSON object per line (its FORMAT.md). Unknown lines and fields are ignored and a
// line that does not parse, such as one still being written, is skipped. A session line marks a load or new
// game, so the next position starts a new stretch of track. Live following passes the same carry to every
// run of lines, so a session line whose position arrives in the next run still breaks the track.
export function parseVoyageRecorder(text, carry = { newSession: false }) {
  const { points } = readVoyageRecorder(text, carry);
  if (!points.length) throw new Error("No valid Voyage Recorder positions were found.");
  return points;
}

// Everything a Voyage Recorder log holds: positions, landfalls, ports reached and missions read from the mission
// book (FORMAT.md). A run of lines can hold ports or missions without any position.
// A save slot's log holds every game played in it. Session lines name their game, and newGames counts the
// changes from one game to another; with latestGame only what follows the last change is kept. Sessions
// without a game (Voyage Recorder 0.1.8 and earlier) count as one earlier game of their own. With stopAtNewGame,
// reading stops where a different game begins, and stoppedAtNewGame says so.
export function readVoyageRecorder(text, carry = { newSession: false }, { latestGame = false, stopAtNewGame = false } = {}) {
  let points = [];
  let navigation = null;
  let ports = [];
  let landfalls = [];
  let missions = [];
  let notes = [];
  // Every arrival and departure, timed, for comparing and sharing voyages.
  let visits = [];
  // What the latest session line says about the game: its world, loaded mods and Voyage Recorder's keys.
  let session = null;
  // Voyage Recorder's keys as last written, on a session line or a keys line.
  let keys = null;
  // The game clock the recording's miles were read at (TimeScale), the latest one given, or null.
  let clock = null;
  // Climate's settings when a climate line changed them after the latest session line.
  let climate = null;
  let fixes = [];
  let legs = [];
  let newSession = carry.newSession === true;
  // null until a session line has been read.
  let game = typeof carry.game === "string" ? carry.game : null;
  let vanilla = carry.vanilla === true;
  let newGames = 0;
  // The next position is the first of a different game from the one before it.
  let newGame = false;
  let stoppedAtNewGame = false;
  // Marks taken back with Voyage Recorder's undo that weren't in this text; the caller removes them from the chart.
  const undone = [];
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (record?.type === "navigation") {
      navigation = record;
      continue;
    }
    if (record?.type === "session") {
      newSession = true;
      const named = typeof record.game === "string" ? record.game : "";
      if (game !== null && named !== game) {
        if (stopAtNewGame) {
          stoppedAtNewGame = true;
          break;
        }
        newGames++;
        newGame = true;
        if (latestGame) {
          points = [];
          ports = [];
          landfalls = [];
          missions = [];
          notes = [];
          visits = [];
          fixes = [];
          legs = [];
        }
      }
      navigation = null;
      game = named;
      session = sanitizeRecording({ ...record, game: named });
      vanilla = session.world?.kind === "vanilla";
      climate = null;
    }
    if (record?.type === "climate") {
      const changed = sanitizeClimate(record.climate);
      if (changed && session) session = { ...session, climate: changed };
      else if (changed) climate = changed;
      continue;
    }
    if ((record?.type === "session" || record?.type === "keys") && record.keys) keys = sanitizeRecorderKeys(record.keys) ?? keys;
    if ((record?.type === "session" || record?.type === "mission") && Number.isFinite(record.clock) && record.clock > 0) {
      clock = clampNumber(record.clock, MIN_CLOCK_PERCENT, MAX_CLOCK_PERCENT, 100);
    }
    if (record?.type === "undo" && cleanText(record.id, 40)) {
      const id = cleanText(record.id, 40);
      const index = points.findIndex((point) => point.markId === id);
      if (index >= 0) points.splice(index, 1); else undone.push(id);
      continue;
    }
    const day = Number.isInteger(record?.day) && record.day >= 0 ? String(record.day) : "";
    const hours = Number(record?.hour);
    const t = day && Number.isFinite(hours) ? parseDayTime(day, hours) : null;
    const when = { day, time: t === null ? "" : clockText(hours) };
    const utc = Number.isFinite(record?.utc) && record.utc > 0 ? Number(record.utc) : null;
    if (record?.type === "landfall") {
      if (t !== null && Number.isFinite(record.hour) && hours >= 0 && hours < 24 &&
          Number.isFinite(record.lat) && Number.isFinite(record.lon) && isFiniteCoordinate(record.lat, record.lon)) {
        // Reaching any part of a Fire Fish Lagoon island with islets charts the whole island.
        // Unnumbered mod islands with a known root name (such as Tamarack) map directly to their mod outline.
        const modMatch = record.source === "unnumbered" ? modIslandByRootName(record.islandId) : null;
        const resolved = lagoonGroup(record, vanilla) ?? (modMatch ? [{ source: "piece", islandId: modMatch.id, islandLat: record.islandLat, islandLon: record.islandLon }] : [record]);
        for (const identity of resolved) {
          const landfall = sanitizeDiscovery(identity);
          if (!landfall) continue;
          const offset = landfall.source !== "terra-incognita" && Number.isFinite(identity.offsetLat) && Number.isFinite(identity.offsetLon)
            ? { offsetLat: identity.offsetLat, offsetLon: identity.offsetLon } : {};
          const boats = Array.isArray(record.boats) ? record.boats.filter((b) => typeof b === "string" && b.trim()) : [];
          landfalls.push({ ...landfall, ...when, ...offset, name: identity === record ? cleanText(record.name, 100) : "", lat: record.lat, lon: record.lon, vanilla, ...(boats.length && { boats }) });
        }
      }
      continue;
    }
    if (record?.type === "fix") {
      const fix = sanitizeNavigatorFix({ ...record, t, ...when, ...(utc && { utc }) });
      if (fix) {
        const sameSession = fix.session ? fixes.findIndex((existing) => existing.session === fix.session) : -1;
        if (sameSession >= 0) {
          if (shouldReplaceSessionFix(fixes[sameSession], fix)) {
            fixes[sameSession] = { ...fix, id: fixes[sameSession].id };
          }
        } else {
          fixes.push(fix);
        }
      }
      continue;
    }
    if (record?.type === "reckoning") {
      const leg = sanitizeNavigatorLeg({ ...record, id: "", t, ...when });
      if (leg) legs.push(leg);
      continue;
    }
    if ((record?.type === "port" || record?.type === "depart") && cleanText(record.port, 100) && t !== null) {
      visits.push({ kind: record.type === "port" ? "arrive" : "depart", port: cleanText(record.port, 100), island: Number.isInteger(record.island) ? record.island : -1, t, ...(utc && { utc }) });
    }
    if (record?.type === "note" && isRecordedCoordinate(record.lat, record.lon) && cleanText(record.id, 40)) {
      notes.push({
        ...when,
        t,
        recorderId: cleanText(record.id, 40),
        lat: record.lat,
        lon: record.lon,
        text: String(record.text ?? "").slice(0, MAX_NOTE_LENGTH),
        boat: recordedBoatName(record.boat),
        course: record.course,
        knots: record.knots,
        hull: record.hull,
        windDeg: Number.isFinite(record.windFrom) ? normalizeDegrees(record.windFrom + 180) : null
      });
      continue;
    }
    if (record?.type === "port" && isFiniteCoordinate(record.lat, record.lon) && cleanText(record.port, 100)) {
      const boats = Array.isArray(record.boats) ? record.boats.filter((b) => typeof b === "string" && b.trim()) : [];
      ports.push({
        ...when,
        port: cleanText(record.port, 100),
        island: Number.isInteger(record.island) ? record.island : -1,
        lat: record.lat,
        lon: record.lon,
        vanilla,
        ...(Number.isFinite(record.offsetLat) && Number.isFinite(record.offsetLon) && { offsetLat: record.offsetLat, offsetLon: record.offsetLon }),
        ...(boats.length && { boats })
      });
      // A port on a Fire Fish Lagoon island with islets charts its islets as well.
      const group = lagoonGroup({ source: "native", islandId: String(record.island), islandLat: record.lat, islandLon: record.lon,
        offsetLat: record.offsetLat, offsetLon: record.offsetLon }, vanilla) ?? [];
      for (const identity of group.slice(1)) {
        landfalls.push({ ...sanitizeDiscovery(identity), ...when, offsetLat: identity.offsetLat, offsetLon: identity.offsetLon, name: "", lat: record.lat, lon: record.lon, vanilla });
      }
      continue;
    }
    if (record?.type === "mission" && isFiniteCoordinate(record.originLat, record.originLon) && cleanText(record.destination, 100)) {
      missions.push({
        ...when,
        origin: cleanText(record.origin, 100),
        originLat: record.originLat,
        originLon: record.originLon,
        destination: cleanText(record.destination, 100),
        destinationIsland: Number.isInteger(record.destinationIsland) ? record.destinationIsland : -1,
        ...(Number.isFinite(record.heading) && Number.isInteger(record.points) && record.points > 0 && { heading: normalizeDegrees(record.heading), points: record.points }),
        ...(isFiniteCoordinate(record.approxLat, record.approxLon) && Number.isInteger(record.decimals) && { approxLat: record.approxLat, approxLon: record.approxLon, decimals: record.decimals }),
        ...(Number.isFinite(record.miles) && record.miles > 0 && { miles: record.miles })
      });
      continue;
    }
    if (record?.type !== "position" || !isRecordedCoordinate(record.lat, record.lon)) continue;
    // The file says where the wind comes from; the chart shows where it blows toward.
    const windDeg = Number.isFinite(record.windFrom) ? normalizeDegrees(record.windFrom + 180) : null;
    const point = sanitizeTrackPoint({
      id: makeId("track"),
      // Recorded positions start locked, so a stray drag can't move where you really were.
      locked: true,
      lat: record.lat,
      lon: record.lon,
      day,
      time: t === null ? "" : clockText(hours),
      t,
      windDeg,
      wind: windDeg === null ? "" : compassPoint(windDeg),
      boat: recordedBoatName(record.boat),
      course: record.course,
      knots: record.knots,
      hull: record.hull,
      event: record.event,
      newSession,
      newGame,
      markId: record.id,
      source: "voyage",
      utc,
      windKnots: record.windKnots,
      windSpeed: record.windSpeed
    });
    if (!point) continue;
    points.push(point);
    newSession = false;
    newGame = false;
  }
  carry.newSession = newSession;
  carry.game = game;
  carry.vanilla = vanilla;
  // A newly followed file can contain earlier, more permissive sessions in the same world.
  if (navigation) {
    const blind = navigation.preset === "NavigatorOnly";
    const hideAutomatic = blind || navigation.automatic === false;
    const hideManual = blind || navigation.manual === false;
    if (hideAutomatic || hideManual) {
      points = points.filter((p) => {
        const manual = p.event === "mark" || p.event?.startsWith("race-");
        return manual ? !hideManual : !hideAutomatic;
      });
    }
    if (hideManual) notes = [];
    if (blind || navigation.ports === false) { ports = []; visits = []; }
    if (blind || navigation.landfalls === false) landfalls = [];
    if (blind || navigation.missions === false) missions = [];
  }
  return { points, ports, landfalls, missions, notes, visits, fixes, legs, session, climate, keys, clock, newGames, undone, stoppedAtNewGame, ...(navigation && { navigation }) };
}

// East and north in metres, one pair per island in game order.
function sanitizeOffsets(offsets) {
  return Array.isArray(offsets) && offsets.length > 0 && offsets.length <= 400 &&
    offsets.length % 2 === 0 && offsets.every(Number.isFinite) ? offsets.slice() : null;
}

// What a Voyage Recorder session line says about the game it records: which game, the world (vanilla or a
// Scrambled Seas world) and the loaded mods. Recordings from before 0.2.0 have only the game.
export function sanitizeRecording(value) {
  if (!value || typeof value !== "object") return null;
  const world = value.world?.kind === "vanilla" ? { kind: "vanilla" }
    : value.world?.kind === "scrambled" ? Object.fromEntries(Object.entries(value.world).filter(([key, entry]) => WORLD_FIELDS.has(key) && (Number.isInteger(entry) || typeof entry === "string")).map(([key, entry]) => [key, typeof entry === "string" ? cleanText(entry, 40) : entry]))
    : null;
  const plugins = Array.isArray(value.plugins) ? value.plugins.slice(0, 500).map((plugin) => ({
    guid: cleanText(plugin?.guid, 200), name: cleanText(plugin?.name, 200), version: cleanText(plugin?.version, 40)
  })).filter((plugin) => plugin.guid) : null;
  const climate = sanitizeClimate(value.climate);
  const offsets = world?.kind === "scrambled" ? sanitizeOffsets(value.islandOffsets) : null;
  const terra = sanitizeTerraIncognita(value.terraIncognita);
  return {
    game: cleanText(value.game, 40),
    ...(world && { world }),
    ...(offsets?.length && { islandOffsets: offsets }),
    ...(terra && { terraIncognita: terra }),
    ...(plugins && { plugins }),
    ...(climate && { climate })
  };
}

// Climate's wind settings as Voyage Recorder read them: a setting it couldn't read is left out.
export function sanitizeClimate(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return {
    version: cleanText(value.version, 40),
    ...((value.yearLength === 92 || value.yearLength === 365) && { yearLength: value.yearLength }),
    ...(typeof value.customWinds === "boolean" && { customWinds: value.customWinds }),
    ...(Number.isInteger(value.maxWindSpeed) && value.maxWindSpeed > 0 && value.maxWindSpeed <= 200 && { maxWindSpeed: value.maxWindSpeed })
  };
}

export const NAVIGATOR_TOOLS = Object.freeze({
  quadrant: "Quadrant", "sun-compass": "Sun compass", chronometer: "Chronometer", chronocompass: "Chronocompass"
});

export function navigatorToolLabel(tool) {
  const slug = cleanText(tool, 40).toLowerCase();
  if (!slug) return "Navigator";
  if (NAVIGATOR_TOOLS[slug]) return NAVIGATOR_TOOLS[slug];
  const words = slug.replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Navigator";
}

// A Virtual Crew navigator fix: the tool, the latitude and/or longitude it gave, and how far off either could be.
function sanitizeNavigatorFix(value) {
  if (!value || !Number.isFinite(value.t)) return null;
  const lat = Number.isFinite(value.lat) && Math.abs(value.lat) <= 90 ? Number(value.lat) : null;
  const lon = Number.isFinite(value.lon) && Math.abs(value.lon) <= 360 ? Number(value.lon) : null;
  if (lat === null && lon === null) return null;
  const tool = cleanText(value.tool, 40).toLowerCase();
  const session = cleanText(value.session, 40);
  return {
    id: cleanText(value.id, 120) || (session ? `fix-session-${session}` : `fix-${String(value.tool ?? "").slice(0, 20)}-${Number(value.t).toFixed(4)}`),
    t: Number(value.t),
    ...(Number.isFinite(value.utc) && value.utc > 0 && { utc: Number(value.utc) }),
    day: cleanText(value.day, 12),
    time: cleanText(value.time, 12),
    tool,
    ...(session && { session }),
    ...(lat !== null && { lat }),
    ...(lon !== null && { lon }),
    error: Number.isFinite(value.error) ? clampNumber(value.error, 0, 30, 0) : 0,
    ...(cleanText(value.navigator, 60) && { navigator: cleanText(value.navigator, 60) }),
    ...(cleanText(value.sky, 40) && { sky: cleanText(value.sky, 40) }),
    ...(value.showLabel === false && { showLabel: false }),
    ...(value.hidden === true && { hidden: true }),
    ...unlistedFlag(value),
    ...chartHiddenFlag(value),
    // The boat, course, speed and wind when it was taken, as on a recorded position.
    ...(cleanText(value.boat, 60) && { boat: recordedBoatName(value.boat) }),
    ...(Number.isFinite(value.course) && { course: normalizeDegrees(value.course) }),
    ...(Number.isFinite(value.knots) && value.knots >= 0 && { knots: Number(value.knots) }),
    ...(Number.isFinite(value.windFrom) && { windFrom: normalizeDegrees(value.windFrom) }),
    ...(Number.isFinite(value.windKnots) && value.windKnots >= 0 && { windKnots: Number(value.windKnots) }),
    ...(Number.isFinite(value.windSpeed) && value.windSpeed >= 0 && { windSpeed: Number(value.windSpeed) })
  };
}

// Fixes have no id; one tool's reading at one game time is the same fix wherever it came from.
// Virtual Crew 0.4.2+ session fixes share one key per sight session so later readings refine the same fix.
export const navigatorFixKey = (fix) => fix.session
  ? `session|${fix.session}`
  : `${fix.tool}|${fix.t.toFixed(4)}|${fix.lat ?? ""}|${fix.lon ?? ""}`;

// Recorded fixes not already on the chart (delegates to mergeNavigatorFixes so deduplication lives in one place).
export function newNavigatorFixes(chart, fixes) {
  return mergeNavigatorFixes(chart, fixes).added;
}

function shouldReplaceSessionFix(existing, incoming) {
  if (!existing) return true;
  if (!incoming) return false;
  const existingUtc = Number.isFinite(existing.utc) && existing.utc > 0 ? existing.utc : null;
  const incomingUtc = Number.isFinite(incoming.utc) && incoming.utc > 0 ? incoming.utc : null;
  if (incoming.t !== existing.t) {
    // The later recording wins: reloading an older save turns the game's clock back, and the sight is taken again.
    if (existingUtc !== null && incomingUtc !== null && incomingUtc !== existingUtc) return incomingUtc > existingUtc;
    return incoming.t > existing.t;
  }
  // Equal game time: protect a complete fix from being replaced by a partial one.
  const existingComplete = Number.isFinite(existing.lat) && Number.isFinite(existing.lon);
  const incomingComplete = Number.isFinite(incoming.lat) && Number.isFinite(incoming.lon);
  if (existingComplete && !incomingComplete) return false;
  if (incomingComplete && !existingComplete) return true;
  // Same game time and completeness: prefer the later recording timestamp where available.
  if (existingUtc !== null && incomingUtc !== null) return incomingUtc > existingUtc;
  if (incomingUtc !== null && existingUtc === null) return true;
  return false;
}

// Splits incoming fixes into new additions and in-place refinements of existing sight sessions.
export function mergeNavigatorFixes(chart, fixes) {
  const dismissed = new Set(chart.dismissedFixes);
  const bySession = new Map(chart.navigatorFixes.filter((fix) => fix.session).map((fix) => [fix.session, fix]));
  const known = new Set([...chart.navigatorFixes.map(navigatorFixKey), ...chart.dismissedFixes]);
  const added = [];
  const updated = [];
  for (const raw of fixes) {
    const fix = sanitizeNavigatorFix(raw);
    if (!fix) continue;
    const key = navigatorFixKey(fix);
    if (dismissed.has(key)) continue;
    const existing = fix.session ? bySession.get(fix.session) : null;
    if (existing) {
      if (!shouldReplaceSessionFix(existing, fix)) continue;
      const merged = {
        ...fix,
        id: existing.id,
        ...(existing.showLabel === false && { showLabel: false }),
        ...(existing.hidden === true && { hidden: true }),
        ...(existing.unlisted === true && { unlisted: true }),
        ...(existing.chartHidden === true && { chartHidden: true })
      };
      bySession.set(fix.session, merged);
      const prev = updated.findIndex((item) => item.id === existing.id);
      if (prev >= 0) updated[prev] = merged;
      else updated.push(merged);
      continue;
    }
    if (!known.has(key)) {
      known.add(key);
      if (fix.session) bySession.set(fix.session, fix);
      added.push(fix);
    }
  }
  return { added, updated };
}

// One leg of the Virtual Crew navigator's dead reckoning, from where they reckoned it began to where it ended.
function sanitizeNavigatorLeg(value) {
  if (!Number.isFinite(value?.t) || !isRecordedCoordinate(value.fromLat, value.fromLon) || !isRecordedCoordinate(value.lat, value.lon)) return null;
  const measured = (amount) => Number.isFinite(amount) && amount >= 0 ? Number(amount) : 0;
  return {
    // From the recording itself, so Chartroom at Sea gives the same leg the same id.
    id: cleanText(value.id, 120) || `leg-${[value.t, value.lat, value.lon].map((number) => number.toFixed(4)).join("-")}`,
    t: Number(value.t),
    day: cleanText(value.day, 12),
    time: cleanText(value.time, 12),
    fromLat: Number(value.fromLat),
    fromLon: Number(value.fromLon),
    lat: Number(value.lat),
    lon: Number(value.lon),
    heading: Number.isFinite(value.heading) ? normalizeDegrees(value.heading) : 0,
    knots: measured(value.knots),
    hours: measured(value.hours),
    error: measured(value.error),
    ...(cleanText(value.navigator, 60) && { navigator: cleanText(value.navigator, 60) }),
    ...(cleanText(value.name, 100) && { name: cleanText(value.name, 100) }),
    ...itemFlags(value)
  };
}

// Recorded legs not already on the chart or deleted from it.
export function newNavigatorLegs(chart, legs) {
  const known = new Set([...chart.navigatorTrack.map((leg) => leg.id), ...chart.dismissedFixes]);
  return legs.filter((leg) => !known.has(leg.id) && known.add(leg.id));
}

const WORLD_FIELDS = new Set(["kind", "seed", "islandSpread", "minArchipelagoSeparation", "minIslandSeparation", "lonMin", "lonMax", "latMin", "latMax", "borderExpander", "scrambler", "scrambledSeas", "layout"]);

// A comparison voyage: a parsed voyage file plus how this chart shows it.
export const MAX_COMPARISONS = 12;
// Chosen to stay apart for red-green and blue-yellow colour blindness on every theme's paper.
export const COMPARISON_COLOURS = Object.freeze(["#56b4e9", "#cc3311", "#e69f00", "#882255", "#332288", "#999999"]);
// Before 0.10.2; a saved comparison keeps its place in the list.
const OLD_COMPARISON_COLOURS = Object.freeze(["#c2410c", "#7c3aed", "#0f766e", "#be185d", "#1d4ed8", "#a16207"]);

export function createComparison(file, index = 0) {
  return sanitizeComparison({ ...file, id: makeId("compare"), color: COMPARISON_COLOURS[index % COMPARISON_COLOURS.length], shown: true });
}

function sanitizeComparison(value) {
  let voyage;
  try {
    voyage = parseVoyageFile({ ...value, format: "sailwind-voyage", version: 1 });
  } catch {
    return null;
  }
  const colour = COMPARISON_COLOURS.includes(value.color) ? value.color : COMPARISON_COLOURS[Math.max(0, OLD_COMPARISON_COLOURS.indexOf(value.color))];
  const start = Number.isFinite(value.start) ? Number(value.start) : voyage.points[0].t;
  // Which of the voyage's own details are drawn beside its track: its wind, its port visits and its notes.
  const details = { wind: value.details?.wind === true, ports: value.details?.ports !== false, notes: value.details?.notes !== false };
  return { id: cleanText(value.id, 120) || makeId("compare"), color: colour, shown: value.shown !== false, start, details, ...voyage };
}

function sanitizeVisit(value) {
  if (!value || !Number.isFinite(value.t) || !cleanText(value.port, 100)) return null;
  return {
    kind: value.kind === "depart" ? "depart" : "arrive",
    port: cleanText(value.port, 100),
    island: Number.isInteger(value.island) ? value.island : -1,
    t: Number(value.t),
    ...(Number.isFinite(value.utc) && value.utc > 0 && { utc: Number(value.utc) })
  };
}

// Visits have no id; one port arrival or departure at one game time is the same visit wherever it came from.
export const visitKey = (visit) => `${visit.kind}|${visit.port}|${visit.t.toFixed(4)}`;

// Recorded visits not already on the chart.
export function newVisits(chart, visits) {
  const known = new Set(chart.visits.map(visitKey));
  return visits.map(sanitizeVisit).filter((visit) => visit && !known.has(visitKey(visit)) && known.add(visitKey(visit)));
}

// The keybinding overlay: whether it shows, and where, as fractions of the chart's width and height. It lists
// Voyage Recorder's keys, which come from its recordings (recorderKeys).
export function defaultOverlay() {
  return { shown: false, x: 0.02, y: 0.08 };
}

function sanitizePanelSize(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : undefined;
}

function sanitizeFloatingRect(value, fallback, includeShown) {
  const width = sanitizePanelSize(value?.width, 190, 560);
  const height = sanitizePanelSize(value?.height, 110, 720);
  return {
    ...(includeShown ? { shown: includeShown(value) } : {}),
    x: clampNumber(value?.x, 0, 1, fallback.x),
    y: clampNumber(value?.y, 0, 1, fallback.y),
    ...(width ? { width } : {}),
    ...(height ? { height } : {})
  };
}

function sanitizeOverlay(value) {
  const fallback = defaultOverlay();
  if (!value || typeof value !== "object") return fallback;
  return sanitizeFloatingRect(value, fallback, (v) => v?.shown === true);
}

// The route panel: whether the Route button has it on, and where it sits over the chart, top right at first.
// While on, it shows whenever there is a route to show.
export function defaultRoutePanel() {
  return { shown: true, x: 1, y: 0.02 };
}

function sanitizeRoutePanel(value) {
  const fallback = defaultRoutePanel();
  if (!value || typeof value !== "object") return fallback;
  return sanitizeFloatingRect(value, fallback, (v) => v?.shown !== false);
}

// Where the track key panel sits over the chart, bottom left at first. Whether it shows is settings.trackKey.
export function defaultTrackKeyPanel() {
  return { x: 0.02, y: 0.9 };
}

// The Climate winds panel starts at the top right, clear of the track key, and shows with its layer.
export function defaultClimateWindsPanel() {
  return { shown: true, x: 0.98, y: 0.02 };
}

function sanitizeClimateWindsPanel(value) {
  return sanitizeFloatingRect(value, defaultClimateWindsPanel(), (v) => v?.shown !== false);
}

function sanitizeTrackKeyPanel(value) {
  return sanitizeFloatingRect(value, defaultTrackKeyPanel(), null);
}

// Voyage Recorder's keys as its config sets them: { record, location, note }, each as BepInEx writes it.
export function sanitizeRecorderKeys(value) {
  if (!value || typeof value !== "object") return null;
  const keys = Object.fromEntries(["record", "location", "marker"].map((name) => [name, cleanText(value[name], 40)]).filter(([, key]) => key));
  return Object.keys(keys).length ? keys : null;
}

// Voyage Recorder lines are JSON objects; anything else is read as Coordinate Viewer.
export function isVoyageRecorderText(text) {
  return String(text ?? "").trimStart().startsWith("{");
}

export function parseTrackText(text, carry) {
  const first = String(text ?? "").split(/\r?\n/).find((line) => line.trim());
  return first?.trim().startsWith("{") ? parseVoyageRecorder(text, carry) : parseCoordinateViewer(text);
}

// Voyage Recorder writes the boat's scene name without its number. The ones confirmed so far read as the
// boat's usual name; any other is kept as written.
const RECORDED_BOATS = Object.freeze({
  "dhow small": "Dhow",
  "dhow medium": "Sanbuq",
  "dhow large": "Baghlah",
  "junk small singleroof": "Kakam",
  "junk medium": "Junk",
  "junk large": "Jong",
  "medi small": "Cog",
  "medi medium": "Brig",
  "Shroud Small": "Sh'ba",
  "happybayboat": "Happy Bay Boat",
  "LEOPARD": "HMS Leopard",
  "GALLUS": "Gallus",
  "CAELANOR": "Caelanor",
  "GLORIANA": "Gloriana",
  "SANTA MARIA": "Santa Maria",
  "CUTTER": "Cutter"
});

function recordedBoatName(name) {
  const text = typeof name === "string" ? name.trim() : "";
  return Object.hasOwn(RECORDED_BOATS, text) ? RECORDED_BOATS[text] : text;
}

export function exportFile(charts) {
  return { format: FILE_FORMAT, version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), charts };
}

export function importChartData(value, suggestedName = "Imported chart") {
  if (value?.format === FILE_FORMAT) {
    if (!Number.isInteger(value.version) || value.version < 1) throw new Error("This Chartroom file has no readable format version.");
    if (value.version > SCHEMA_VERSION) throw new Error("This file was saved by a newer version of Chartroom. Update Chartroom to open it.");
    const charts = arrayOf(value.charts, (chart) => sanitizeChart(chart, { legacyWind: value.version < 3 }));
    if (!charts.length) throw new Error("This Chartroom file contains no charts.");
    return charts.map(freshImport);
  }
  // Files from before the format label: whole-workspace backups and single raw charts.
  if (value?.charts) {
    return sanitizeWorkspace(value).charts.map(freshImport);
  }
  if (Array.isArray(value?.features) || Array.isArray(value?.route) || Array.isArray(value?.track)) {
    const chart = sanitizeChart({ ...value, name: value.name || suggestedName }, { legacyWind: true });
    if (!chart) throw new Error("The chart file is not valid.");
    chart.id = makeId("chart");
    chart.name = uniqueImportedName(chart.name);
    return [chart];
  }
  if (value && (Array.isArray(value.path) || Array.isArray(value.points) || Array.isArray(value.goals) || value.islands)) {
    return [importLegacyMap(value, suggestedName)];
  }
  throw new Error("This file is not a Chartroom or Sailwind Interactive Map export.");
}

// A new chart for a Scrambled Seas world, with the game map on to show where its islands went.
export function importScrambledSeas(world) {
  const seed = Number.isInteger(world.seed) ? String(world.seed) : "";
  const chart = createChart({ name: uniqueImportedName(seed ? `Scrambled Seas ${seed}` : "Scrambled Seas"), seed });
  // Scrambled Seas records whether Border Expander was installed, and so whether its trade winds blow.
  chart.layers.expandedWinds = world.borderExpander === true;
  chart.scramble = sanitizeScramble({ islands: scrambledIslands(world), borderExpander: chart.layers.expandedWinds });
  chart.layers.vanillaMap = true;
  return chart;
}

// A Scrambled Seas world's islands, each where that world put it and with the player's notes.
// 0.6.10 kept them as an object of positions by island id.
function sanitizeScramble(value, borderExpander = false) {
  const entries = Array.isArray(value?.islands) ? value.islands
    : value?.islands && typeof value.islands === "object" ? Object.entries(value.islands).map(([id, point]) => ({ ...point, id })) : [];
  const islands = entries
    .filter((entry) => islandById(entry?.id) && isFiniteCoordinate(entry.lat, entry.lon))
    .map((entry) => ({ id: entry.id, lat: Number(entry.lat), lon: Number(entry.lon), notes: cleanText(entry.notes, 1000) }));
  return islands.length ? { islands, borderExpander: typeof value?.borderExpander === "boolean" ? value.borderExpander : borderExpander } : null;
}

// A route as a Sailwind Interactive Map export, which SailMaster's autopilot takes pasted into its
// route box: its waypoints are path entries coloured orangepoint, at [longitude, latitude].
export function sailMasterRoute(points) {
  return JSON.stringify({
    lines: [],
    path: points.map((point) => ({ description: point.name ?? "", pos: [point.lon, point.lat], colour: "orangepoint", day: 0, time: 0, winddir: "" })),
    points: [],
    goals: []
  });
}

export function importLegacyMap(value, name = "Imported legacy map") {
  const chart = createChart({ name: uniqueImportedName(name) });
  const legacyPoints = [...(value.points ?? []), ...(value.goals ?? [])];
  chart.features = legacyPoints.map((point, index) => {
    const [lon, lat] = point.pos ?? [];
    if (!isFiniteCoordinate(lat, lon)) return null;
    return createFeature({
      lat,
      lon,
      name: point.description || (index < (value.points?.length ?? 0) ? "Imported mark" : "Imported destination"),
      day: point.day,
      time: point.time,
      notes: point.winddir ? `Recorded wind: ${point.winddir}` : ""
    });
  }).filter(Boolean);
  chart.route = (value.path ?? []).map((point) => {
    const [lon, lat] = point.pos ?? [];
    return isFiniteCoordinate(lat, lon) ? createRoutePoint({ lat, lon, name: point.description, day: point.day, time: point.time }) : null;
  }).filter(Boolean);
  chart.segments = (value.lines ?? []).map((line) => {
    const a = line.p0 ?? line.a;
    const b = line.p1 ?? line.b;
    if (!Array.isArray(a) || !Array.isArray(b)) return null;
    return sanitizeSegment({ a: { lon: a[0], lat: a[1] }, b: { lon: b[0], lat: b[1] }, color: line.colour });
  }).filter(Boolean);
  for (const [id, position] of Object.entries(value.islands ?? {})) {
    const island = islandById(id);
    if (!island || !isFiniteCoordinate(position?.y, position?.x)) continue;
    chart.features.push(createFeature({
      lat: Number(position.y) + (island.sourceMapOffset?.lat ?? 0),
      lon: Number(position.x) + (island.sourceMapOffset?.lon ?? 0),
      name: island.name,
      islandId: island.id
    }));
  }
  chart.updatedAt = new Date().toISOString();
  return chart;
}

export function featuresToCsv(features) {
  const header = ["name", "latitude", "longitude", "day", "time", "range_nm", "island_id", "show_island", "boat_ids", "notes"];
  const rows = features.map((feature) => [
    feature.name,
    feature.lat,
    feature.lon,
    feature.day,
    feature.time,
    feature.rangeNm || "",
    feature.islandId || "",
    feature.showIsland !== false,
    (feature.boatIds ?? []).join(" "),
    feature.notes
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

// Where a recording can put you: up to a whole way round past the chart's east or west edge. With Border
// Expander's free sailing you sail on past 180 degrees until you sleep and it moves you round to the other
// side, so those positions are real and kept as recorded; the track draws them past the edge, and across it
// to the other side, as one line.
// A recorded wind's speed as the Windicators anemometer shows it: Voyage Recorder's windSpeed, which follows
// Windicators' Knots Conversion setting, or for recordings before it, the game's own speed from windKnots.
const KNOTS_PER_GAME_SPEED = 1.944;
export function anemometerWind(point) {
  if (Number.isFinite(point?.windSpeed)) return point.windSpeed;
  return Number.isFinite(point?.windKnots) ? point.windKnots / KNOTS_PER_GAME_SPEED : null;
}

export function isRecordedCoordinate(lat, lon) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
    && Number(lat) >= WORLD_BOUNDS.minLat && Number(lat) <= WORLD_BOUNDS.maxLat
    && Math.abs(Number(lon)) <= 360;
}

export function isFiniteCoordinate(lat, lon) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
    && Number(lat) >= WORLD_BOUNDS.minLat && Number(lat) <= WORLD_BOUNDS.maxLat
    && Number(lon) >= WORLD_BOUNDS.minLon && Number(lon) <= WORLD_BOUNDS.maxLon;
}

function validateAxis(value, axis) {
  if (!Number.isFinite(value)) throw new Error(`${axisLabel(axis)} must be a number.`);
  const limit = axis === "lat" ? WORLD_BOUNDS.maxLat : WORLD_BOUNDS.maxLon;
  if (value < -limit || value > limit) throw new Error(`${axisLabel(axis)} must be between -${limit}° and ${limit}°.`);
  return value;
}

function axisLabel(axis) {
  return axis === "lat" ? "Latitude" : "Longitude";
}

function arrayOf(value, mapper) {
  return Array.isArray(value) ? value.map(mapper).filter(Boolean) : [];
}

function cleanText(value, maxLength) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function clampNumber(value, min, max, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : fallback;
}

function validDate(value) {
  if (!value || Number.isNaN(Date.parse(value))) return "";
  return new Date(value).toISOString();
}

// Text a spreadsheet would read as a formula gets a leading apostrophe, so opening a shared chart's
// CSV can never run anything. Numbers, including negative coordinates, stay numbers.
function csvCell(value) {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// An imported chart lands at the top level; its folder belonged to the workspace it came from.
function freshImport({ folderId, ...chart }) {
  return { ...chart, id: makeId("chart"), name: uniqueImportedName(chart.name) };
}

function uniqueImportedName(name) {
  return cleanText(`${name || "Imported chart"} (imported)`, 80);
}
