// Converts between chart coordinates and canvas pixels for the active chart's view.
import { WORLD_BOUNDS, islandsShown } from "./model.mjs";
import { searchIsland, visibleIsland } from "./islands.mjs";
import { assignedBoats, boatMarkerSize } from "./boats.mjs";
import { clamp } from "./format.mjs";
import { canvas } from "./dom.mjs";
import { activeChart, viewLayers } from "./state.mjs";

let cachedSize = { width: 0, height: 0 };

export function updateCanvasSize(rectangle = canvas.getBoundingClientRect()) {
  cachedSize = { width: rectangle.width, height: rectangle.height };
  return cachedSize;
}

export function canvasSize() {
  return cachedSize.width && cachedSize.height ? cachedSize : updateCanvasSize();
}

export function worldToScreen(point) {
  const { width, height } = canvasSize();
  const view = activeChart().view;
  return {
    x: width / 2 + (point.lon - view.lon) * view.zoom,
    y: height / 2 - (point.lat - view.lat) * view.zoom
  };
}

// worldToScreen for drawing many points at once: the canvas size and view are read once, not per point.
export function projector() {
  const { width, height } = canvasSize();
  const { lat, lon, zoom } = activeChart().view;
  const x = width / 2;
  const y = height / 2;
  return (point) => ({ x: x + (point.lon - lon) * zoom, y: y - (point.lat - lat) * zoom });
}

export function screenToWorld(x, y) {
  const { width, height } = canvasSize();
  const view = activeChart().view;
  return {
    lon: clamp(view.lon + (x - width / 2) / view.zoom, WORLD_BOUNDS.minLon, WORLD_BOUNDS.maxLon),
    lat: clamp(view.lat - (y - height / 2) / view.zoom, WORLD_BOUNDS.minLat, WORLD_BOUNDS.maxLat)
  };
}

export function eventPoint(event) {
  const rectangle = canvas.getBoundingClientRect();
  return { x: event.clientX - rectangle.left, y: event.clientY - rectangle.top };
}

export function coordinatePrecision() {
  const zoom = activeChart().view.zoom;
  return zoom >= 6000 ? 5 : zoom >= 600 ? 4 : zoom >= 60 ? 3 : 2;
}

export function islandPixelSpan(island) {
  return Math.max(island.bounds.maxLon - island.bounds.minLon, island.bounds.maxLat - island.bounds.minLat) * activeChart().view.zoom;
}

// The island outline a location, rough area or search area draws, unless View hides its islands.
export function chartIsland(feature, layers = viewLayers()) {
  return islandsShown(activeChart(), "feature", feature, layers) ? visibleIsland(feature) : null;
}

export function chartSearchIsland(search, layers = viewLayers()) {
  return islandsShown(activeChart(), "search", search, layers) ? searchIsland(search) : null;
}

export function featureBoats(feature, layers) {
  return boatRowAt(feature, chartIsland(feature, layers), 1, assignedBoats(feature));
}

// One size rule for every chart symbol. Each is `full` pixels at SYMBOL_FULL_SIZE_ZOOM and grows and
// shrinks with the square root of the zoom, so symbols stay small far out without vanishing and grow
// only gently close in. Each stays within its own pixel limits. Text and line widths do not scale.
const SYMBOL_FULL_SIZE_ZOOM = 60;
const SYMBOLS = Object.freeze({
  mark: { full: 4, min: 2.5, max: 7 },        // radius of a location ring
  waypoint: { full: 5.5, min: 3, max: 5.5 },  // radius of an active route waypoint
  dot: { full: 2, min: 2, max: 3.5 },         // search and bearing origins, saved route waypoints
  wind: { full: 34, min: 10, max: 41 },       // length of a wind arrow
  trackWind: { full: 22, min: 18, max: 26 },  // length of a recorded wind arrow, at most a Climate wind arrow's
  boat: { full: 0.52, min: 0.35, max: 1.5 }   // boat marker, as a share of its own marker size
});

// The two ends on screen of an arrow of this length, centred on a screen point and pointing at a bearing.
export function centredArrowEnds(centre, bearing, length) {
  const radians = bearing * Math.PI / 180;
  const dx = Math.sin(radians) * length / 2;
  const dy = -Math.cos(radians) * length / 2;
  return { start: { x: centre.x - dx, y: centre.y - dy }, end: { x: centre.x + dx, y: centre.y + dy } };
}

// A wind indicator's arrow, centred on its position and pointing the way the wind flows.
export function windArrowEnds(wind) {
  return centredArrowEnds(worldToScreen(wind), wind.bearing, symbolSize("wind"));
}

export function symbolSize(name) {
  const { full, min, max } = SYMBOLS[name];
  return clamp(full * Math.sqrt(activeChart().view.zoom / SYMBOL_FULL_SIZE_ZOOM), min, max);
}

// Boats sit in a row just right of their mark or island, resting above the name label drawn below the
// centre. Each is { boat, bounds }, the bounds centred on the boat.
const BOAT_BASELINE_PX = 6;
const BOAT_GAP_PX = 3;

export function boatRowAt(point, island, islandScale, boats) {
  const screen = worldToScreen(point);
  const halfWidth = island ? (island.bounds.maxLon - island.bounds.minLon) * activeChart().view.zoom * islandScale / 2 : symbolSize("mark");
  const scale = symbolSize("boat");
  let left = screen.x + halfWidth + 4;
  return boats.map((boat) => {
    const marker = boatMarkerSize(boat);
    const width = marker.width * scale;
    const height = marker.height * scale;
    const bounds = { x: left + width / 2, y: screen.y + BOAT_BASELINE_PX - height / 2, width, height };
    left += width + BOAT_GAP_PX;
    return { boat, bounds };
  });
}

export function insideBounds(bounds, x, y) {
  return Math.abs(x - bounds.x) <= bounds.width / 2 && Math.abs(y - bounds.y) <= bounds.height / 2;
}
