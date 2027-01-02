import { artScreen, beginArt, extendStroke, artModeChanged, imageHandle, transformImage } from "./art.mjs";
// Tool modes and pointer handling on the chart canvas, including the previews tools draw while active.
import { COMPASS_STEP_DEG, ITEM_KINDS, anemometerWind, MAX_RANGE_NM, MAX_ZOOM, MIN_ZOOM, VIEW_LON_LIMIT, WORLD_BOUNDS, bearingDegrees, chartItemFocusPoint, createFeature, createMeasure, createRoutePoint, createSearch, createWind, distanceNm, formatCoordinate, isEncounter, isLocked, itemForRef, makeId, searchExtent, searchesAnsweredBy, shownItems, trackWindText, translateChartItems } from "./model.mjs";
import { fixFocus } from "./fixes.mjs";
import { readingKnowledge } from "./equipment.mjs";
import { assignedIsland, islandById, searchIsland } from "./islands.mjs";
import { assignedBoats, drawBoatSilhouette } from "./boats.mjs";
import { clamp, formatDirection, formatNm } from "./format.mjs";
import { canvas, context, elements, showToast } from "./dom.mjs";
import { activeChart, commit, host, input, isReadOnly, workspace, isSelected, persist, pushUndo, refreshSelection, replaceSelectionState, revealLayer, selectItem, selectedItem, selectedKeys, selectedRefs, selection, selectionKey, setPrimarySelection, viewLayers } from "./state.mjs";
import { boatRowAt, canvasSize, coordinatePrecision, eventPoint, screenToWorld, worldToScreen } from "./viewport.mjs";
import { boatColours, drawAreaCircle, drawChart, drawIslandSilhouette, drawLine, drawMeasureLine, drawSearchWedge, drawWindIndicator, labelPill, magnetRing, scheduleDraw } from "./render.mjs";
import { findHit, resetHitCycle, nearestTrackPoint, onSelectedAreaEdge, selectedLineEnd, snapAlongRay, snapPoint } from "./hits.mjs";
import { addLocation, addNote, addSearch, addWind, answerSearches, reportAnswered, setAnchor } from "./edits.mjs";
import { openNote } from "./notes.mjs";
import { showComparisonPointAt } from "./compare.mjs";
import { LOCATION_ICONS } from "./icons.mjs";
import { renderEverything, renderInspector, renderRouteSummary } from "./panels.mjs";
import { DR_HINT, pickStart, reckoningStart, showDeadReckoning } from "./dead-reckoning-panel.mjs";
import { pickExportPoint } from "./share.mjs";

// Holding Ctrl places freely. On macOS that is Option, because Ctrl-click is a right-click there.
// Holding Ctrl (Option on a Mac), or a long press on a touch screen (touch.mjs), places without snapping.
const placesFreely = (event) => event.free === true || (host.platform === "mac" ? event.altKey : event.ctrlKey);
// Drag labels sit below a mouse pointer and above a finger, where the finger doesn't cover them.
const labelOffset = () => input.touch ? -40 : 20;

const MODE_HINTS = {
  draw: "Drag to draw. Use the eraser to click away a stroke. Select to edit.",
  art: "Choose an image, drop it here or paste it. Click to place.",
  select: "Drag the chart to pan. Shift-click or Shift-drag to select several chart items. Drag either end of a selected line to adjust it.",
  location: "Click anywhere to add a location. Double-click also works from Select mode.",
  encounter: "Click where you saw it, then choose what it was.",
  note: "Click where the note belongs, then write it in the note beside the icon.",
  route: "Click to add route waypoints. Right-click or press Escape when finished.",
  measure: "Drag from one point to another, or click each end. The line stays until you delete it or measure a new one.",
  area: "Press where the area is centred and drag out its radius. Drag the edge of a selected area to resize it.",
  search: "Press on the port or position that gave the direction, drag toward the destination and let go at the distance. Snaps to compass points.",
  wind: "Press where the regional wind belongs, then drag in the direction it is blowing toward.",
  dr: DR_HINT,
  "plot-track": "Click the chart to place your estimated track position. Press Escape to cancel."
};

const DRAG_THRESHOLD_PX = 5;

const EDGE_PAN_ZONE_PX = 22;

const EDGE_PAN_DELAY_MS = 425;

export let mode = "select";

let hoverWorld = null;

let hoverTarget = null;

export let pointerState = null;

// The first end of a measurement being drawn. The finished line is kept on the chart.
let measureStart = null;

let islandPlacement = null;

// The saved route Plot Route is adding to, instead of the active route.
let extendingRoute = null;

// Navigator fix ids being resolved into a plotted track position (empty array for a free landmark plot).
let plotTrackFixIds = null;

let resolutionDraft = null;

let spacePressed = false;

export function setSpacePressed(pressed) {
  spacePressed = pressed;
}

// Arms the Location tool to place a chosen island outline at the next click.
export function placeIsland(island) {
  setMode("location");
  islandPlacement = island.id;
  elements["mode-hint"].textContent = `Click to place ${island.name}. Press Escape to cancel.`;
}

// Arms Plot Route to continue a saved route from its last waypoint.
export function extendSavedRoute(route) {
  setMode("route");
  extendingRoute = route.id;
  elements["mode-hint"].textContent = `Click to add waypoints to ${route.name}. Right-click or press Escape when finished.`;
}

export function drawToolPreview(palette) {
  drawMeasure(palette);
  drawAreaDraft(palette);
  drawSearchDraft(palette);
  drawWindDraft(palette);
  drawPlacementDraft(palette);
  drawMagnet(palette);
  drawMarquee(palette);
  drawReckoningStart(palette);
}

// Where the next DR position will start, while the Dead reckoning tool is active.
function drawReckoningStart(palette) {
  const start = reckoningStart();
  if (!start) return;
  const at = worldToScreen(start);
  context.save();
  context.strokeStyle = palette.accent;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(at.x, at.y, 9, 0, Math.PI * 2);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    context.moveTo(at.x + dx * 5, at.y + dy * 5);
    context.lineTo(at.x + dx * 14, at.y + dy * 14);
  }
  context.stroke();
  context.restore();
}

let edgePan = null;

export function setMode(nextMode) {
  if (pointerState?.type === "draw") pointerState = null;
  const previous = mode;
  mode = nextMode;
  artModeChanged();
  if (mode === "draw" || mode === "art") selectItem(null, null);
  else if (previous === "draw" || previous === "art") renderInspector();
  measureStart = null;
  resetHitCycle();
  if (nextMode !== "location") islandPlacement = null;
  extendingRoute = null;
  if (nextMode !== "resolve") resolutionDraft = null;
  if (nextMode !== "plot-track") plotTrackFixIds = null;
  stopEdgePan();
  let activeLabel = "";
  document.querySelectorAll(".tool").forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    if (active) activeLabel = button.querySelector("span")?.textContent ?? "";
  });
  if (elements["active-tool-name"]) {
    elements["active-tool-name"].textContent = activeLabel || (mode === "resolve" ? "Resolve location" : mode === "plot-track" ? "Mark position" : "Select & pan");
  }
  canvas.className = mode === "select" ? "" : `mode-${mode}`;
  elements["mode-hint"].textContent = MODE_HINTS[mode] ?? "Click the resolved position. Press Escape to cancel.";
  // Dead reckoning fills in a form in its own panel.
  showDeadReckoning(mode === "dr");
  drawChart();
}

// Dragging out a search snaps to the chosen points of the compass and to whole miles,
// unless the centre comes near a charted line or mark along that heading, which it then sits on.
function searchFromDrag(origin, screen, free) {
  const cursor = screenToWorld(screen.x, screen.y);
  const step = 360 / workspace.settings.searchPoints;
  const bearing = Math.round(bearingDegrees(origin, cursor) / step) * step % 360;
  const magnetNm = free ? null : snapAlongRay(origin, bearing, screen);
  return {
    ...origin,
    bearing,
    distanceNm: magnetNm === null ? Math.max(1, Math.round(distanceNm(origin, cursor))) : Math.round(magnetNm * 10) / 10,
    snapped: magnetNm !== null,
    // A direction covers half the gap to the next either side. The distance margin carries over from the
    // last search, so a corrected default only has to be set once.
    spreadDeg: step / 2,
    ...(activeChart().searches.at(-1) && { tolerancePct: activeChart().searches.at(-1).tolerancePct })
  };
}

function windFromDrag(origin, screen, free) {
  const target = screenToWorld(screen.x, screen.y);
  const raw = bearingDegrees(origin, target);
  return { ...origin, bearing: free ? Math.round(raw * 10) / 10 : Math.round(raw / COMPASS_STEP_DEG) * COMPASS_STEP_DEG % 360 };
}

export function drawAreaDraft(palette) {
  if (pointerState?.type !== "area" || !hoverTarget) return;
  const rangeNm = distanceNm(pointerState.center, hoverTarget);
  const center = worldToScreen(pointerState.center);
  const edge = worldToScreen(hoverTarget);
  context.save();
  drawAreaCircle({ ...pointerState.center, ...workspace.settings.areaStyle }, rangeNm, true, palette);
  context.strokeStyle = palette.select;
  context.lineWidth = 1;
  drawLine(center, edge);
  labelPill(`${formatNm(rangeNm)} nm`, (center.x + edge.x) / 2, (center.y + edge.y) / 2 - 12, palette);
  context.restore();
}

export function drawSearchDraft(palette) {
  if (pointerState?.type !== "search" || !pointerState.moved || !pointerState.cursor) return;
  const values = searchFromDrag(pointerState.origin, pointerState.cursor, pointerState.free);
  const draft = createSearch(values);
  if (!draft) return;
  drawSearchWedge(draft, true, palette);
  if (values.snapped) magnetRing(worldToScreen(searchExtent(draft).centre), palette);
  const cursor = pointerState.cursor;
  labelPill(`${formatDirection(draft.bearing)} · ${formatNm(draft.distanceNm)} nm · ${formatNm(searchExtent(draft).widthNm)} nm wide`, cursor.x, cursor.y + labelOffset(), palette);
}

// A ring shows where a click will land when the magnet has pulled it onto a mark or line.
export function drawMagnet(palette) {
  if (pointerState?.type === "line-end") {
    if (pointerState.target?.snapped) magnetRing(worldToScreen(pointerState.target), palette);
    return;
  }
  if (mode === "select" || pointerState?.type === "search" || pointerState?.type === "pan" || !hoverTarget?.snapped) return;
  magnetRing(worldToScreen(hoverTarget), palette);
}

export function drawWindDraft(palette) {
  if (pointerState?.type !== "wind" || !pointerState.moved || !pointerState.cursor) return;
  const wind = createWind(windFromDrag(pointerState.origin, pointerState.cursor, pointerState.free));
  if (!wind) return;
  drawWindIndicator(wind, true, palette);
  labelPill(`Flows toward ${formatDirection(wind.bearing)}`, pointerState.cursor.x, pointerState.cursor.y + labelOffset(), palette);
}

export function drawPlacementDraft(palette) {
  if (!hoverTarget) return;
  const island = islandPlacement ? islandById(islandPlacement) : resolutionIsland();
  const source = resolutionDraft ? itemForRef(activeChart(), resolutionDraft) : null;
  const boats = viewLayers().boats ? assignedBoats(source) : [];
  if (!island && !boats.length) return;
  context.save();
  context.globalAlpha = .72;
  if (island) drawIslandSilhouette(hoverTarget, island, true, palette, 1, viewLayers());
  for (const { boat, bounds } of boatRowAt(hoverTarget, island, 1, boats)) drawBoatSilhouette(context, boat, bounds, {
    ...boatColours(palette, true),
    lineWidth: 1.7,
    detail: "marker"
  });
  context.restore();
}

function resolutionIsland() {
  if (!resolutionDraft) return null;
  const item = itemForRef(activeChart(), resolutionDraft);
  return resolutionDraft.kind === "search" ? searchIsland(item) : assignedIsland({ name: item?.name });
}

export function drawMarquee(palette) {
  if (pointerState?.type !== "marquee" || !pointerState.cursor) return;
  const left = Math.min(pointerState.start.x, pointerState.cursor.x);
  const top = Math.min(pointerState.start.y, pointerState.cursor.y);
  const width = Math.abs(pointerState.cursor.x - pointerState.start.x);
  const height = Math.abs(pointerState.cursor.y - pointerState.start.y);
  context.save();
  context.fillStyle = palette.areaFill;
  context.strokeStyle = palette.select;
  context.setLineDash([5, 4]);
  context.fillRect(left, top, width, height);
  context.strokeRect(left, top, width, height);
  context.restore();
}

// The kept measure line is drawn here with the tool, so a new measurement hides it while it is drawn.
export function drawMeasure(palette) {
  if (measureStart) {
    if (hoverTarget) drawMeasureLine(measureStart, hoverTarget, true, palette);
    return;
  }
  const chart = activeChart();
  const layers = viewLayers(chart);
  if (!layers.measure) return;
  for (const item of shownItems(chart, "measure", layers)) drawMeasureLine(item, item.end, isSelected("measure", item.id), palette);
}

// A new measurement replaces the last one and is selected so Delete removes it.
function finishMeasure(end) {
  const start = measureStart;
  measureStart = null;
  stopEdgePan();
  if (distanceNm(start, end) < .05) return drawChart();
  commit((chart) => {
    const line = createMeasure(start, end);
    chart.measures = [line];
    revealLayer(chart, "measure", line);
    replaceSelectionState("measure", line.id);
  });
}

function edgePanEligible() {
  return mode === "resolve"
    || mode === "plot-track"
    || pointerState?.type === "area"
    || pointerState?.type === "search"
    || (mode === "measure" && measureStart !== null);
}

function updateEdgePan(screen, free = false) {
  if (!edgePanEligible()) return stopEdgePan();
  const rectangle = canvas.getBoundingClientRect();
  const direction = {
    x: screen.x <= EDGE_PAN_ZONE_PX ? -1 : screen.x >= rectangle.width - EDGE_PAN_ZONE_PX ? 1 : 0,
    y: screen.y <= EDGE_PAN_ZONE_PX ? -1 : screen.y >= rectangle.height - EDGE_PAN_ZONE_PX ? 1 : 0
  };
  if (!direction.x && !direction.y) return stopEdgePan();
  const key = `${direction.x}:${direction.y}`;
  const now = performance.now();
  if (!edgePan || edgePan.key !== key) {
    stopEdgePan();
    edgePan = { key, direction, screen, free, entered: now, last: now, frame: 0, moved: false };
  } else {
    edgePan.screen = screen;
    edgePan.free = free;
  }
  if (!edgePan.frame) edgePan.frame = requestAnimationFrame(stepEdgePan);
}

function stepEdgePan(now) {
  if (!edgePan || !edgePanEligible()) return stopEdgePan();
  const current = edgePan;
  current.frame = 0;
  const held = now - current.entered;
  if (held >= EDGE_PAN_DELAY_MS) {
    const elapsed = Math.min(50, now - current.last);
    const ramp = clamp((held - EDGE_PAN_DELAY_MS) / 2500, 0, 1);
    const speed = 55 + 545 * ramp;
    const pixels = speed * elapsed / 1000;
    const view = activeChart().view;
    const before = { lat: view.lat, lon: view.lon };
    view.lon = clamp(view.lon + current.direction.x * pixels / view.zoom, -VIEW_LON_LIMIT, VIEW_LON_LIMIT);
    view.lat = clamp(view.lat - current.direction.y * pixels / view.zoom, WORLD_BOUNDS.minLat, WORLD_BOUNDS.maxLat);
    current.moved ||= before.lat !== view.lat || before.lon !== view.lon;
    hoverWorld = screenToWorld(current.screen.x, current.screen.y);
    hoverTarget = snapPoint(current.screen, current.free);
    if (pointerState?.type === "search") pointerState.cursor = current.screen;
    drawChart();
  }
  current.last = now;
  if (edgePan === current) current.frame = requestAnimationFrame(stepEdgePan);
}

// Drops a finger's action without finishing it, as when a second finger turns it into a pinch.
export function cancelPointer() {
  pointerState = null;
  measureStart = null;
  canvas.classList.remove("dragging");
  stopEdgePan();
  drawChart();
}

export function stopEdgePan() {
  if (!edgePan) return;
  if (edgePan.frame) cancelAnimationFrame(edgePan.frame);
  const moved = edgePan.moved;
  edgePan = null;
  if (moved) persist();
}

export function startPointer(event) {
  const rightTool = event.button === 2 && !input.touch ? workspace.settings.rightClickTool : "";
  if (event.button !== 0 && event.button !== 1 && !rightTool) return;
  if (rightTool) {
    if (isReadOnly(activeChart()) && rightTool !== "measure") return;
    if (rightTool === "dr") {
      if (mode !== "dr") setMode("dr");
      startPointerInner(event, false);
      return;
    }
    const prevMode = mode;
    mode = rightTool;
    try {
      startPointerInner(event, false);
    } finally {
      if (mode === rightTool) mode = prevMode;
    }
    return;
  }
  startPointerInner(event, event.button === 1 || spacePressed);
}

function startPointerInner(event, forcePan) {
  // A tap is passed on after the finger has lifted, when its pointer can no longer be captured.
  try { canvas.setPointerCapture(event.pointerId); } catch { /* already released */ }
  const screen = eventPoint(event);
  if (forcePan) return startPan(event, screen);
  if (pickExportPoint(screen)) return;
  if (mode === "draw" || mode === "art") {
    pointerState = beginArt(screen, event.pointerId, event);
    if (pointerState) scheduleDraw();
    return;
  }

  const target = snapPoint(screen, placesFreely(event));
  if (mode === "dr") {
    pickStart(target);
    drawChart();
    return;
  }
  if (mode === "resolve") {
    resolveToLocation(target);
    return;
  }
  if (mode === "plot-track") {
    placePlottedTrack(target);
    return;
  }
  if (mode === "note") {
    const note = addNote(target);
    setMode("select");
    openNote(note.id);
    return;
  }
  if (mode === "encounter") {
    addLocation(target, LOCATION_ICONS.whales.label, { icon: "whales" });
    setMode("select");
    if (selection?.kind === "feature") openNote(selection.id, "feature");
    return;
  }
  if (mode === "location") {
    const island = islandById(islandPlacement);
    addLocation(target, island?.name || "New location", island ? { islandId: island.id } : {});
    setMode("select");
    return;
  }
  if (mode === "area") {
    pointerState = { type: "area", pointerId: event.pointerId, center: target, start: screen };
    return;
  }
  if (mode === "search") {
    pointerState = { type: "search", pointerId: event.pointerId, origin: target, start: screen, moved: false };
    drawChart();
    return;
  }
  if (mode === "wind") {
    pointerState = { type: "wind", pointerId: event.pointerId, origin: target, start: screen, moved: false };
    drawChart();
    return;
  }
  if (mode === "route") {
    const saved = activeChart().savedRoutes.find((route) => route.id === extendingRoute);
    commit((chart) => {
      const point = createRoutePoint(target);
      revealLayer(chart, saved ? "saved-point" : "route", point);
      if (saved) {
        saved.points.push(point);
        saved.hidden = false;
        replaceSelectionState("saved-point", point.id);
      } else {
        chart.route.push(point);
        replaceSelectionState("route", point.id);
      }
    });
    return;
  }
  if (mode === "measure") {
    // Pressing starts a line; letting go after a drag finishes it, otherwise the next click does.
    if (measureStart) return finishMeasure(target);
    measureStart = target;
    pointerState = { type: "measure", pointerId: event.pointerId, start: screen, moved: false };
    drawChart();
    return;
  }
  if (!event.shiftKey && selectedLineEnd(screen)) {
    pointerState = { type: "line-end", end: selectedLineEnd(screen), pointerId: event.pointerId, start: screen, moved: false };
    return;
  }
  const handle = !event.shiftKey && imageHandle(screen);
  if (handle) {
    pointerState = { type: "art-handle", pointerId: event.pointerId, start: screen, handle, moved: false };
    return;
  }
  if (!event.shiftKey && onSelectedAreaEdge(screen)) {
    pointerState = { type: "resize-area", pointerId: event.pointerId, start: screen, moved: false };
    return;
  }
  const hit = findHit(screen.x, screen.y, { cycle: true });
  if (hit?.passive) {
    selectItem(hit.kind, hit.id, { additive: event.shiftKey });
    if (!event.shiftKey) startPan(event, screen);
  } else if (hit) {
    if (event.shiftKey) {
      selectItem(hit.kind, hit.id, { additive: true });
      return;
    }
    if (!isSelected(hit.kind, hit.id)) selectItem(hit.kind, hit.id);
    else {
      setPrimarySelection(hit);
      refreshSelection();
    }
    // A locked item stays put, so pressing it pans the chart instead.
    if (isLocked(activeChart(), hit)) return startPan(event, screen);
    pointerState = { type: "move-items", pointerId: event.pointerId, start: screen, last: screen, moved: false };
    canvas.classList.add("dragging");
  } else if (event.shiftKey) {
    pointerState = { type: "marquee", pointerId: event.pointerId, start: screen, cursor: screen, moved: false };
  } else {
    selectItem(null, null);
    showComparisonPointAt(screen);
    startPan(event, screen);
  }
}

function startPan(event, screen) {
  pointerState = {
    type: "pan",
    pointerId: event.pointerId,
    start: screen,
    original: { ...activeChart().view }
  };
  canvas.classList.add("dragging");
}

export function movePointer(event) {
  const screen = eventPoint(event);
  hoverWorld = screenToWorld(screen.x, screen.y);
  if (pointerState?.type === "draw" && pointerState.pointerId === event.pointerId) return extendStroke(pointerState, screen, false, event);
  hoverTarget = ["draw","art","select"].includes(mode) ? hoverWorld : snapPoint(screen, placesFreely(event));
  updateEdgePan(screen, placesFreely(event));
  const precision = coordinatePrecision();
  elements["cursor-coordinates"].textContent = `${formatCoordinate(hoverWorld.lat, "lat", precision)} · ${formatCoordinate(hoverWorld.lon, "lon", precision)}`;
  const trackPoint = pointerState ? null : nearestTrackPoint(screen);
  elements["hover-info"].hidden = !trackPoint;
  if (trackPoint) {
    const knowledge = readingKnowledge(activeChart(), trackPoint);
    const windDirText = knowledge.windDir
      ? (Number.isFinite(trackPoint.windDeg) ? `wind from ${trackWindText(trackPoint)}` : trackPoint.wind && `wind ${trackPoint.wind}`)
      : "";
    const windSpeedText = knowledge.windSpeed && anemometerWind(trackPoint) !== null
      ? `speed ${anemometerWind(trackPoint).toFixed(1)}`
      : "";
    const windText = windDirText && windSpeedText ? `${windDirText} (${windSpeedText})` : windDirText || (windSpeedText ? `wind ${windSpeedText}` : "");
    elements["hover-info"].textContent = [trackPoint.day && `Day ${trackPoint.day}`, trackPoint.time, windText].filter(Boolean).join(" · ") || "Track position";
  }
  if (!pointerState || pointerState.pointerId !== event.pointerId) {
    canvas.classList.toggle("resize", mode === "select" && onSelectedAreaEdge(screen));
    canvas.classList.toggle("move-end", mode === "select" && Boolean(selectedLineEnd(screen)));
    if (mode !== "select") scheduleDraw();
    return;
  }
  if (pointerState.type === "pan") {
    const dx = screen.x - pointerState.start.x;
    const dy = screen.y - pointerState.start.y;
    activeChart().view.lon = clamp(pointerState.original.lon - dx / activeChart().view.zoom, -VIEW_LON_LIMIT, VIEW_LON_LIMIT);
    activeChart().view.lat = clamp(pointerState.original.lat + dy / activeChart().view.zoom, WORLD_BOUNDS.minLat, WORLD_BOUNDS.maxLat);
    scheduleDraw();
  } else if (pointerState.type === "area") {
    scheduleDraw();
  } else if (pointerState.type === "measure") {
    pointerState.moved ||= Math.hypot(screen.x - pointerState.start.x, screen.y - pointerState.start.y) >= DRAG_THRESHOLD_PX;
    scheduleDraw();
  } else if (pointerState.type === "art-handle") {
    if (!pointerState.moved && Math.hypot(screen.x-pointerState.start.x, screen.y-pointerState.start.y) < DRAG_THRESHOLD_PX) return;
    if (!pointerState.moved) pushUndo();
    pointerState.moved = true;
    transformImage(pointerState.handle, screen);
    renderInspector();
    scheduleDraw();
  } else if (pointerState.type === "line-end") {
    if (!pointerState.moved && Math.hypot(screen.x - pointerState.start.x, screen.y - pointerState.start.y) < DRAG_THRESHOLD_PX) return;
    if (!pointerState.moved) pushUndo();
    pointerState.moved = true;
    const item = selectedItem();
    const target = snapPoint(screen, placesFreely(event));
    Object.assign(pointerState.end === "start" ? item : item.end, { lat: target.lat, lon: target.lon });
    pointerState.target = target;
    renderInspector();
    scheduleDraw();
  } else if (pointerState.type === "search" || pointerState.type === "wind") {
    pointerState.cursor = screen;
    pointerState.free = placesFreely(event);
    pointerState.moved ||= Math.hypot(screen.x - pointerState.start.x, screen.y - pointerState.start.y) >= 4;
    scheduleDraw();
  } else if (pointerState.type === "marquee") {
    pointerState.cursor = screen;
    pointerState.moved ||= Math.hypot(screen.x - pointerState.start.x, screen.y - pointerState.start.y) >= DRAG_THRESHOLD_PX;
    scheduleDraw();
  } else if (pointerState.type === "resize-area") {
    if (isReadOnly(activeChart())) return;
    if (!pointerState.moved && Math.hypot(screen.x - pointerState.start.x, screen.y - pointerState.start.y) < DRAG_THRESHOLD_PX) return;
    if (!pointerState.moved) pushUndo();
    const item = selectedItem();
    item.rangeNm = Math.min(MAX_RANGE_NM, Math.round(distanceNm(item, hoverWorld) * 10) / 10);
    pointerState.moved = true;
    renderInspector();
    scheduleDraw();
  } else if (pointerState.type === "move-items") {
    if (isReadOnly(activeChart())) return;
    if (!pointerState.moved && Math.hypot(screen.x - pointerState.start.x, screen.y - pointerState.start.y) < DRAG_THRESHOLD_PX) return;
    if (!pointerState.moved) {
      pushUndo();
      pointerState.moved = true;
    }
    const item = selectedItem();
    if (!item) return;
    if (selectedKeys.size === 1 && selection.kind === "search") {
      const target = snapPoint(screen, placesFreely(event));
      translateChartItems(activeChart(), selectedRefs(), { lat: target.lat - item.lat, lon: target.lon - item.lon });
      setAnchor(item, target.anchor);
    } else {
      const size = canvasSize();
      translateChartItems(activeChart(), selectedRefs(), {
        lat: -(screen.y - pointerState.last.y) / activeChart().view.zoom,
        lon: (screen.x - pointerState.last.x) / activeChart().view.zoom,
        screenX: (screen.x - pointerState.last.x) / size.width,
        screenY: (screen.y - pointerState.last.y) / size.height
      });
    }
    pointerState.last = screen;
    renderInspector();
    renderRouteSummary();
    scheduleDraw();
  }
}

export function endPointer(event) {
  if (!pointerState || pointerState.pointerId !== event.pointerId) return;
  if (pointerState.type === "draw") {
    const draft = pointerState;
    pointerState = null;
    extendStroke(draft, eventPoint(event), true, event);
    return;
  }
  if (pointerState.type === "measure") {
    const { moved } = pointerState;
    pointerState = null;
    if (moved && measureStart) finishMeasure(snapPoint(eventPoint(event), placesFreely(event)));
    return;
  }
  if (pointerState.type === "area") {
    stopEdgePan();
    const { center, start } = pointerState;
    pointerState = null;
    const screen = eventPoint(event);
    // A click without a drag is ignored, so a stray click never leaves a zero-size area.
    if (Math.hypot(screen.x - start.x, screen.y - start.y) >= 4) {
      const rangeNm = Math.round(distanceNm(center, snapPoint(screen, placesFreely(event))) * 10) / 10;
      addLocation(center, "Rough area", { rangeNm });
    } else {
      drawChart();
    }
    return;
  }
  if (pointerState.type === "search") {
    stopEdgePan();
    const { origin, moved } = pointerState;
    pointerState = null;
    const screen = eventPoint(event);
    // As with rough areas, a click without a drag leaves nothing behind.
    if (moved) addSearch(searchFromDrag(origin, screen, placesFreely(event)));
    else drawChart();
    return;
  }
  if (pointerState.type === "wind") {
    const { origin, moved } = pointerState;
    pointerState = null;
    const screen = eventPoint(event);
    if (moved) {
      addWind(windFromDrag(origin, screen, placesFreely(event)));
      setMode("select");
    }
    else drawChart();
    return;
  }
  if (pointerState.type === "marquee") {
    const { moved, start, cursor } = pointerState;
    pointerState = null;
    if (moved) selectMarquee(start, cursor);
    else drawChart();
    return;
  }
  if (pointerState.type === "art-handle" || pointerState.type === "move-items" || pointerState.type === "resize-area" || pointerState.type === "line-end") {
    if (pointerState.type === "resize-area" && !pointerState.moved) {
      const hit = findHit(pointerState.start.x, pointerState.start.y, { cycle: true });
      if (hit) selectItem(hit.kind, hit.id);
    }
    // Clicking a note without dragging it opens its popout. Clicking an encounter opens the same popout for its notes.
    if (pointerState.type === "move-items" && !pointerState.moved && selectedKeys.size === 1) {
      if (selection?.kind === "note") openNote(selection.id);
      else if (selection?.kind === "feature" && isEncounter(selectedItem())) openNote(selection.id, "feature");
    }
    if (pointerState.moved) {
      activeChart().updatedAt = new Date().toISOString();
      persist();
      renderEverything();
    }
  } else if (pointerState.type === "pan") {
    persist();
  }
  pointerState = null;
  canvas.classList.remove("dragging");
}

function selectMarquee(start, end) {
  const left = Math.min(start.x, end.x);
  const right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const bottom = Math.max(start.y, end.y);
  let last = null;
  const chart = activeChart();
  const layers = viewLayers(chart);
  // The navigator's track runs beside the marks being picked, so its legs are only picked by clicking them.
  for (const kind of ITEM_KINDS.filter((candidate) => candidate !== "saved-route" && candidate !== "leg")) {
    for (const item of shownItems(chart, kind, layers)) {
      const point = kind === "art" && item.fixed ? artScreen(item)
        : worldToScreen(kind === "fix" ? fixFocus(chart, item) : chartItemFocusPoint(kind, item));
      if (point.x < left || point.x > right || point.y < top || point.y > bottom) continue;
      selectedKeys.add(selectionKey(kind, item.id));
      last = { kind, id: item.id };
    }
  }
  setPrimarySelection(last);
  refreshSelection();
}

export function beginResolution(ref) {
  if (!itemForRef(activeChart(), ref)) return;
  resolutionDraft = { ...ref };
  islandPlacement = null;
  setMode("resolve");
}

export function beginPlotTrack(fixIds = []) {
  plotTrackFixIds = [...fixIds];
  islandPlacement = null;
  setMode("plot-track");
}

function placePlottedTrack(point) {
  const fixIds = Array.isArray(plotTrackFixIds) ? plotTrackFixIds : [];
  let created = null;
  let hiddenCount = 0;
  commit((chart) => {
    const usedFixes = fixIds.length
      ? chart.navigatorFixes.filter((fix) => fixIds.includes(fix.id))
      : [];
    const latestFix = usedFixes.reduce((best, fix) => (!best || fix.t > best.t ? fix : best), null);
    const id = makeId("track");
    const entry = {
      id,
      lat: point.lat,
      lon: point.lon,
      day: latestFix?.day ?? "",
      time: latestFix?.time ?? "",
      t: latestFix && Number.isFinite(latestFix.t) ? latestFix.t : null,
      wind: "",
      windDeg: latestFix && Number.isFinite(latestFix.windFrom) ? latestFix.windFrom : null,
      event: "mark",
      source: "plotted",
      ...(latestFix?.boat && { boat: latestFix.boat }),
      ...(latestFix && Number.isFinite(latestFix.course) && { course: latestFix.course }),
      ...(latestFix && Number.isFinite(latestFix.knots) && { knots: latestFix.knots }),
      ...(latestFix && Number.isFinite(latestFix.windKnots) && { windKnots: latestFix.windKnots }),
      ...(latestFix && Number.isFinite(latestFix.windSpeed) && { windSpeed: latestFix.windSpeed }),
      ...(usedFixes.length && { fromFixes: usedFixes.map((fix) => fix.id) })
    };
    if (entry.t !== null) {
      let insertAt = chart.track.length;
      for (let i = chart.track.length - 1; i >= 0; i -= 1) {
        if (Number.isFinite(chart.track[i].t) && chart.track[i].t <= entry.t) {
          insertAt = i + 1;
          break;
        }
        if (Number.isFinite(chart.track[i].t) && chart.track[i].t > entry.t) {
          insertAt = i;
        }
      }
      chart.track.splice(insertAt, 0, entry);
    } else {
      chart.track.push(entry);
    }
    for (const fix of usedFixes) {
      fix.hidden = true;
      hiddenCount += 1;
    }
    revealLayer(chart, "track", entry);
    replaceSelectionState("track", entry.id);
    created = entry;
  });
  setMode("select");
  if (created) {
    showToast(hiddenCount
      ? `Track position plotted and ${hiddenCount} navigator fix${hiddenCount === 1 ? "" : "es"} hidden. Delete it to show them again.`
      : "Track position plotted.");
  }
}

function resolveToLocation(point) {
  const ref = resolutionDraft;
  const source = itemForRef(activeChart(), ref);
  if (!ref || !source) return setMode("select");
  let answered = null;
  commit((chart) => {
    if (ref.kind === "search") {
      const extent = searchExtent(source);
      const feature = createFeature({
        lat: point.lat,
        lon: point.lon,
        name: source.label || "Resolved location",
        boatIds: source.boatIds,
        islandId: source.islandId,
        showIsland: source.showIsland !== false,
        notes: `Resolved from a ${formatDirection(source.bearing)} search, ${formatNm(extent.nearNm)}–${formatNm(extent.farNm)} nm from ${formatCoordinate(source.lat, "lat", 3)}, ${formatCoordinate(source.lon, "lon", 3)}.`
      });
      const answered = new Set(searchesAnsweredBy(chart.searches, source));
      chart.searches = chart.searches.filter((search) => !answered.has(search));
      chart.features.push(feature);
      revealLayer(chart, "feature", feature);
      replaceSelectionState("feature", feature.id);
    } else if (ref.kind === "feature") {
      source.lat = point.lat;
      source.lon = point.lon;
      source.rangeNm = 0;
      answered = answerSearches(chart, source);
      replaceSelectionState("feature", source.id);
    }
  });
  reportAnswered(answered, source.name);
  setMode("select");
}

let zoomPersistTimer = 0;

export function zoomAt(event) {
  event.preventDefault();
  const pixels = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
  zoomAround(eventPoint(event), Math.exp(-clamp(pixels, -300, 300) * .0016));
  clearTimeout(zoomPersistTimer);
  zoomPersistTimer = setTimeout(() => { zoomPersistTimer = 0; persist(); }, 250);
  scheduleDraw();
}

// Moves the view by a screen distance, as dragging the chart does. A pinch uses this and zoomAround (touch.mjs).
export function panBy(dx, dy) {
  const view = activeChart().view;
  view.lon = clamp(view.lon - dx / view.zoom, -VIEW_LON_LIMIT, VIEW_LON_LIMIT);
  view.lat = clamp(view.lat + dy / view.zoom, WORLD_BOUNDS.minLat, WORLD_BOUNDS.maxLat);
}

// Zooms by a factor, keeping the world point under this screen point where it is.
export function zoomAround(screen, factor) {
  const before = screenToWorld(screen.x, screen.y);
  activeChart().view.zoom = clamp(activeChart().view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const after = screenToWorld(screen.x, screen.y);
  activeChart().view.lon = clamp(activeChart().view.lon + before.lon - after.lon, -VIEW_LON_LIMIT, VIEW_LON_LIMIT);
  activeChart().view.lat = clamp(activeChart().view.lat + before.lat - after.lat, WORLD_BOUNDS.minLat, WORLD_BOUNDS.maxLat);
}
