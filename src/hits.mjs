// Finds what is under the pointer and where drawing clicks snap to.
import { destinationPoint, milesPerDegree, insideSearch, legPieces, searchExtent, searchOverlapLayout, itemShown, shownItems, summarizeRoute } from "./model.mjs";
import { lonOnChart } from "./track.mjs";
import { fixDistance, fixShape } from "./fixes.mjs";
import { canvas } from "./dom.mjs";
import { islandById, islandContains } from "./islands.mjs";
import { assignedBoats } from "./boats.mjs";
import { clamp } from "./format.mjs";
import { activeChart, input, isSelected, selectedItem, selection, viewLayers, workspace } from "./state.mjs";
import { boatRowAt, chartIsland, chartSearchIsland, featureBoats, insideBounds, islandPixelSpan, screenToWorld, windArrowEnds, worldToScreen } from "./viewport.mjs";

// A finger is less exact than a mouse pointer, so its targets and snapping reach about twice as far.
const reach = (pixels) => input.touch ? pixels * 2 : pixels;

const POINT_MAGNET_PX = 11;

const LINE_MAGNET_PX = 7;

// Repeated clicks on one spot step through the items stacked there.
let hitCycle = null;
const SAVED_ROUTE_LINE_PX = 5;
const MEASURE_LINE_PX = 6;
const MEASURE_END_PX = 9;

export function resetHitCycle() {
  hitCycle = null;
}

import { artHits } from "./art.mjs";

function findHits(x, y) {
  const chart = activeChart();
  const layers = viewLayers(chart);
  const world = screenToWorld(x, y);
  const candidates = [];
  const consider = (kind, id, point, distanceOverride = null, passive = false) => {
    const screen = worldToScreen(point);
    candidates.push({ kind, id, passive, distance: distanceOverride ?? Math.hypot(screen.x - x, screen.y - y) });
  };
  // Only what the chart shows can be clicked; hidden items are still listed under Chart items.
  for (const feature of shownItems(chart, "feature", layers)) {
    const island = chartIsland(feature, layers);
    const inside = island && islandPixelSpan(island) >= 14 && islandContains(island, feature, world);
    const insideBoat = layers.boats && featureBoats(feature, layers).some(({ bounds }) => insideBounds(bounds, x, y));
    if (!feature.rangeNm || insideBoat) {
      consider("feature", feature.id, feature, inside || insideBoat ? 0 : null);
      continue;
    }
    const center = worldToScreen(feature);
    const distance = Math.hypot(x - center.x, y - center.y);
    const rim = Math.abs(distance - feature.rangeNm / milesPerDegree * chart.view.zoom);
    if (distance > reach(13) && rim <= reach(6))
      consider("feature", feature.id, feature, rim + 3, true);
    else consider("feature", feature.id, feature, inside ? 0 : distance);
  }
  for (const point of shownItems(chart, "route", layers)) consider("route", point.id, point);
  for (const note of shownItems(chart, "note", layers)) consider("note", note.id, note);
  for (const route of shownItems(chart, "saved-route", layers)) {
    for (const point of route.points) consider("saved-point", point.id, point);
    // Clicking a saved route's line picks the whole route; its waypoints win when they are as close.
    for (const [a, b] of summarizeRoute(route.points, chart.circumnavigation).legs.flatMap(legPieces)) {
      const near = closestOnSegment({ a: worldToScreen(a), b: worldToScreen(b) }, { x, y });
      const distance = Math.hypot(near.x - x, near.y - y);
      if (distance <= reach(SAVED_ROUTE_LINE_PX)) consider("saved-route", route.id, a, distance + 3);
    }
  }
  const searches = shownItems(chart, "search", layers);
  const { anchors: iconAnchors, overlapById: overlapGroups } = searchOverlapLayout(searches);
  for (const search of searches) {
    let insideBoat = false;
    if (layers.boats) {
      const island = iconAnchors.has(search.id) ? null : chartSearchIsland(search, layers);
      const scale = island ? clamp(28 / Math.max(1, islandPixelSpan(island)), 1, 8) : 1;
      insideBoat = boatRowAt(searchExtent(search).centre, island, scale, assignedBoats(search)).some(({ bounds }) => insideBounds(bounds, x, y));
    }
    const searchOrigin = worldToScreen(search);
    const originDistance = Math.hypot(searchOrigin.x - x, searchOrigin.y - y);
    const group = !layers.searchRedundantAreas && !isSelected("search", search.id) ? overlapGroups.get(search.id) : null;
    const hitArea = group ? group.every((other) => insideSearch(other, world)) : insideSearch(search, world);
    if (insideBoat || (layers.searchLines && originDistance <= reach(13))) consider("search", search.id, search, insideBoat ? 0 : originDistance);
    else if (hitArea) consider("search", search.id, search, 12, true);
  }
  // A wind arrow is clickable along its whole drawn length.
  for (const wind of shownItems(chart, "wind", layers)) {
    const { start, end } = windArrowEnds(wind);
    const near = closestOnSegment({ a: start, b: end }, { x, y });
    consider("wind", wind.id, wind, Math.hypot(near.x - x, near.y - y));
  }
  // A Scrambled Seas map's islands. Pressing one selects it and pans the chart, as it cannot be moved.
  for (const item of shownItems(chart, "map-island", layers)) {
    const island = islandById(item.id);
    const centre = worldToScreen(item);
    const distance = Math.hypot(centre.x - x, centre.y - y);
    const inside = islandPixelSpan(island) >= 14 && islandContains(island, item, world);
    if (inside || distance <= reach(8)) consider("map-island", item.id, item, inside ? 12 : distance + 4, true);
  }
  // Recorded positions; anything else at the same spot wins, except over the last position, which is drawn
  // above everything else and so is picked first.
  const track = shownItems(chart, "track", layers);
  for (const point of track) {
    const screen = worldToScreen(point);
    const distance = Math.hypot(screen.x - x, screen.y - y);
    if (distance <= reach(8)) consider("track", point.id, point, point === track.at(-1) ? -1 : distance + 2);
  }
  // Navigator fixes stay as the navigator reported them; a mark or a line, clickable along its length.
  const { width, height } = canvas.getBoundingClientRect();
  for (const fix of shownItems(chart, "fix", layers, workspace.settings)) {
    const distance = fixDistance(fixShape(chart, fix, width, height), x, y);
    if (distance <= reach(8)) consider("fix", fix.id, fix, distance + 1.5, true);
  }
  // DR positions stay where they were reckoned, so pressing one selects it and pans the chart.
  for (const position of shownItems(chart, "dr", layers)) {
    const screen = worldToScreen(position);
    const distance = Math.hypot(screen.x - x, screen.y - y);
    if (distance <= reach(9)) consider("dr", position.id, position, distance + 1, true);
  }
  // The measure line and kept lines are clickable along their length; marks at their ends win when they are as close.
  for (const kind of ["measure", "line"]) for (const line of shownItems(chart, kind, layers)) {
    const near = closestOnSegment({ a: worldToScreen(line), b: worldToScreen(line.end) }, { x, y });
    const distance = Math.hypot(near.x - x, near.y - y);
    if (distance <= reach(MEASURE_LINE_PX)) consider(kind, line.id, line, distance + 3);
  }
  // A leg of the navigator's track is clickable along its length; anything else as close wins.
  for (const leg of shownItems(chart, "leg", layers)) {
    const near = closestOnSegment({ a: worldToScreen({ lat: leg.fromLat, lon: leg.fromLon }), b: worldToScreen(leg) }, { x, y });
    const distance = Math.hypot(near.x - x, near.y - y);
    if (distance <= reach(MEASURE_LINE_PX)) consider("leg", leg.id, leg, distance + 4, true);
  }
  for (const [kind, item] of artHits(chart, layers, x, y)) consider(kind, item.id, item, kind === "art" ? 12 : 6);
  candidates.sort((a, b) => a.distance - b.distance);
  return candidates.filter((candidate) => candidate.distance <= reach(13));
}

export function findHit(x, y, { cycle = false } = {}) {
  const hits = findHits(x, y);
  if (!cycle) return hits[0] ?? null;
  if (!hits.length) {
    hitCycle = null;
    return null;
  }
  const signature = hits.map((hit) => `${hit.kind}:${hit.id}:${hit.passive ? 1 : 0}`).join("|");
  const continuing = hitCycle
    && hitCycle.signature === signature
    && Math.hypot(hitCycle.x - x, hitCycle.y - y) <= 6;
  const index = continuing ? (hitCycle.index + 1) % hits.length : 0;
  hitCycle = { x, y, signature, index };
  return hits[index];
}

// Which end of the selected measure line or kept line is under the pointer, so it can be dragged on its own.
export function selectedLineEnd(screen) {
  const chart = activeChart();
  const kind = selection?.kind;
  const item = (kind === "measure" || kind === "line") && itemShown(chart, kind, selectedItem() ?? {}, viewLayers(chart)) ? selectedItem() : null;
  if (!item || item.locked) return null;
  const distanceTo = (point) => {
    const projected = worldToScreen(point);
    return Math.hypot(projected.x - screen.x, projected.y - screen.y);
  };
  const [start, end] = [distanceTo(item), distanceTo(item.end)];
  if (Math.min(start, end) > reach(MEASURE_END_PX)) return null;
  return start <= end ? "start" : "end";
}

export function onSelectedAreaEdge(screen) {
  const chart = activeChart();
  const item = selection?.kind === "feature" ? selectedItem() : null;
  if (!item?.rangeNm || item.locked || !itemShown(chart, "feature", item, viewLayers(chart))) return false;
  const center = worldToScreen(item);
  const radius = item.rangeNm / milesPerDegree * activeChart().view.zoom;
  return Math.abs(Math.hypot(screen.x - center.x, screen.y - center.y) - radius) <= reach(6);
}

// Drawing clicks snap to charted positions, then to where two lines cross, then onto a single line,
// so new work lines up exactly with old work at any zoom. Holding Ctrl places freely.
export function snapPoint(screen, free = false) {
  const raw = screenToWorld(screen.x, screen.y);
  if (free) return raw;
  let best = null;
  let bestDistance = reach(POINT_MAGNET_PX);
  for (const point of magnetPoints()) {
    const projected = worldToScreen(point);
    const distance = Math.hypot(projected.x - screen.x, projected.y - screen.y);
    if (distance < bestDistance) { best = point; bestDistance = distance; }
  }
  // A recorded position past the chart's edge places new work at the same spot on the chart.
  if (best) return { lat: best.lat, lon: lonOnChart(best.lon), snapped: true, anchor: anchorOf(best) };
  const near = magnetLines()
    .map((line) => ({ line, point: closestOnSegment(line, screen) }))
    .map((candidate) => ({ ...candidate, distance: Math.hypot(candidate.point.x - screen.x, candidate.point.y - screen.y) }))
    .filter((candidate) => candidate.distance <= reach(LINE_MAGNET_PX))
    .sort((a, b) => a.distance - b.distance);
  const crossing = near.length >= 2 ? segmentCrossing(near[0].line, near[1].line) : null;
  const target = crossing && Math.hypot(crossing.x - screen.x, crossing.y - screen.y) <= reach(POINT_MAGNET_PX) ? crossing : near[0]?.point;
  return target ? { ...screenToWorld(target.x, target.y), snapped: true } : raw;
}

// Marks and waypoints can carry things drawn from them; other magnets (track, centres) cannot.
function anchorOf(point) {
  const chart = activeChart();
  if (chart.features.includes(point)) return { kind: "feature", id: point.id };
  if (chart.route.includes(point)) return { kind: "route", id: point.id };
  if (shownItems(chart, "saved-point", viewLayers(chart)).includes(point)) return { kind: "saved-point", id: point.id };
  return null;
}

function magnetPoints() {
  const chart = activeChart();
  const layers = viewLayers(chart);
  return [
    ...shownItems(chart, "feature", layers),
    ...shownItems(chart, "route", layers),
    ...shownItems(chart, "saved-point", layers),
    ...shownItems(chart, "track", layers),
    ...shownItems(chart, "dr", layers),
    ...shownItems(chart, "search", layers).map((search) => searchExtent(search).centre)
  ];
}

// Charted lines in screen space: search centre lines, route legs and kept lines.
function magnetLines() {
  const chart = activeChart();
  const layers = viewLayers(chart);
  const lines = [];
  const add = (a, b) => lines.push({ a: worldToScreen(a), b: worldToScreen(b) });
  if (layers.searchLines) for (const search of shownItems(chart, "search", layers)) add(search, destinationPoint(search, search.bearing, searchExtent(search).farNm));
  for (const points of [layers.routes ? chart.route : [], ...shownItems(chart, "saved-route", layers).map((route) => route.points)]) {
    for (const [a, b] of summarizeRoute(points, chart.circumnavigation).legs.flatMap(legPieces)) add(a, b);
  }
  for (const line of shownItems(chart, "line", layers)) add(line, line.end);
  return lines;
}

// How far along a heading from the origin (in pixels) the nearest charted line or mark sits to the cursor, as nm.
export function snapAlongRay(origin, bearing, screen) {
  const start = worldToScreen(origin);
  const radians = bearing * Math.PI / 180;
  const direction = { x: Math.sin(radians), y: -Math.cos(radians) };
  const along = (point) => (point.x - start.x) * direction.x + (point.y - start.y) * direction.y;
  const across = (point) => Math.abs((point.x - start.x) * direction.y - (point.y - start.y) * direction.x);
  const candidates = magnetPoints().map(worldToScreen).filter((point) => across(point) <= reach(POINT_MAGNET_PX)).map(along);
  for (const line of magnetLines()) {
    const hit = rayCrossing(start, direction, line);
    if (hit !== null) candidates.push(hit);
  }
  const cursor = along(screen);
  const best = candidates.filter((t) => t > 1).sort((a, b) => Math.abs(a - cursor) - Math.abs(b - cursor))[0];
  return best !== undefined && Math.abs(best - cursor) <= reach(POINT_MAGNET_PX) ? best / activeChart().view.zoom * milesPerDegree : null;
}

function cross(u, v) {
  return u.x * v.y - u.y * v.x;
}

function closestOnSegment({ a, b }, point) {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const length = d.x * d.x + d.y * d.y;
  const t = length ? clamp(((point.x - a.x) * d.x + (point.y - a.y) * d.y) / length, 0, 1) : 0;
  return { x: a.x + d.x * t, y: a.y + d.y * t };
}

// Distance along the ray to where it meets the segment, or null when they miss or run parallel.
function rayCrossing(start, direction, { a, b }) {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const denominator = cross(direction, d);
  if (Math.abs(denominator) < 1e-9) return null;
  const w = { x: a.x - start.x, y: a.y - start.y };
  const t = cross(w, d) / denominator;
  const s = cross(w, direction) / denominator;
  return t > 0 && s >= 0 && s <= 1 ? t : null;
}

function segmentCrossing(first, second) {
  const direction = { x: first.b.x - first.a.x, y: first.b.y - first.a.y };
  const t = rayCrossing(first.a, direction, second);
  return t !== null && t <= 1 ? { x: first.a.x + direction.x * t, y: first.a.y + direction.y * t } : null;
}

export function nearestTrackPoint(screen) {
  const chart = activeChart();
  let best = null;
  let bestDistance = 8;
  for (const point of shownItems(chart, "track", viewLayers(chart))) {
    const projected = worldToScreen(point);
    const distance = Math.hypot(projected.x - screen.x, projected.y - screen.y);
    if (distance < bestDistance) { best = point; bestDistance = distance; }
  }
  return best;
}
