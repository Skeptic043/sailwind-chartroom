import { renderArtPanel } from "./art.mjs";
// Renders the side panels: chart header, layers, route summary, inspectors and the chart item list.
import { NAVIGATOR_TOOLS, navigatorToolLabel, terraIncognitaRecorded, anchorTarget, anemometerWind, isEncounter, bearingDegrees, chartItemFocusPoint, distanceNm, formatCoordinate, formatDuration, hasChartHiddenItems, isChartHidden, isLocked, itemForRef, listedRefs, savedRouteForPoint, searchExtent, summarizeRoute, trackWindText } from "./model.mjs";
import { toggleItemChartHidden } from "./edits.mjs";
import { activeWindOptions, analyzeLegWind, analyzeRouteWind } from "./wind-analysis.mjs";
import { assignedIsland, islandById, searchIsland, visibleIsland } from "./islands.mjs";
import { assignedBoats } from "./boats.mjs";
import { formatBearing, formatDegreesMinutes, formatDirection, formatLeg, formatNm, plainDegrees } from "./format.mjs";
import { elements } from "./dom.mjs";
import { expandDrawingSelection, activeChart, host, isReadOnly, isSelected, live, liveGame, persist, selectItem, selectItems, selectedItem, selectedKeys, selectedRefs, selection, updateUndoButtons, viewLayers, workspace } from "./state.mjs";
import { centerOn, climateWindsDay, drawChart, trackWindColour } from "./render.mjs";
import { mapPalette } from "./theme.mjs";
import { SEASON_LABELS, seasonAt } from "./seasons.mjs";
import { renderDeadReckoning } from "./dead-reckoning-panel.mjs";
import { renderFixPlot, renderTrackConnect, renderTrackSelection } from "./track-selection.mjs";
import { latestPosition, positionLabel } from "./dead-reckoning.mjs";
import { formatGameTime } from "./gametime.mjs";
import { FIX_ROUNDING_DEG, fixFocus, fixReading } from "./fixes.mjs";
import { LOCATION_ICONS } from "./icons.mjs";
import { readingKnowledge } from "./equipment.mjs";
import { renderEquipment } from "./equipment-panel.mjs";
import { placeFloating, renderOverlay, routePanel, showPanel } from "./overlay.mjs";
import { renderTrackKey } from "./track-key.mjs";
import { renderClimatePanel } from "./climate-panel.mjs";
import { chartGroups } from "./folders.mjs";
import { renderCompare } from "./compare.mjs";

export function renderEverything() {
  renderHeader();
  renderGameSyncBar();
  renderShortcuts();
  renderLayerControls();
  renderRouteSummary();
  renderInspector();
  renderFeatureList();
  renderDeadReckoning();
  renderEquipment();
  renderOverlay();
  renderTrackKey();
  renderClimatePanel();
  renderCompare();
  updateUndoButtons();
  drawChart();
}

// Shows live / read-only status for charts linked to Chartroom at Sea.
function renderGameSyncBar() {
  const chart = activeChart();
  const bar = elements["game-sync-bar"];
  if (!bar) return;
  const linked = Boolean(chart?.gameRef);
  const readOnly = isReadOnly(chart);
  document.body.classList.toggle("chart-readonly", readOnly);
  bar.hidden = !linked;
  if (!linked) return;
  const isLive = liveGame.chartIds.has(chart.id);
  bar.classList.toggle("live", isLive);
  elements["game-sync-text"].textContent = isLive
    ? "Live with Chartroom at Sea. Changes sync both ways while Sailwind is running."
    : "Read-only while Sailwind is closed. Open Sailwind to edit this parchment live, or make an editable copy.";
  elements["game-sync-copy"].hidden = isLive;
}

// Tool buttons and the help list show whatever keys Settings assigns.
function renderShortcuts() {
  const { shortcuts } = workspace.settings;
  for (const button of document.querySelectorAll(".tool-grid .tool")) {
    const key = shortcuts[button.dataset.mode]?.toUpperCase() ?? "";
    if (!key) continue;
    button.querySelector("b").textContent = key;
    button.setAttribute("aria-label", `${button.querySelector("span").textContent} (${key})`);
    button.removeAttribute("title");
  }
  for (const kbd of document.querySelectorAll("kbd[data-shortcut]")) kbd.textContent = shortcuts[kbd.dataset.shortcut]?.toUpperCase() ?? "";
}

// The Active chart menu: top-level charts first, then each folder's charts under its name.
function renderHeader() {
  const option = (chart) => {
    const element = document.createElement("option");
    element.value = chart.id;
    element.textContent = chart.seed ? `${chart.name} · seed ${chart.seed}` : chart.name;
    element.selected = chart.id === workspace.activeChartId;
    return element;
  };
  elements["chart-select"].replaceChildren(...chartGroups(workspace).flatMap(({ folder, charts }) => {
    if (!folder) return charts.map(option);
    if (!charts.length) return [];
    const group = document.createElement("optgroup");
    group.label = folder.name;
    group.append(...charts.map(option));
    return [group];
  }));
}

// Each View checkbox, its layer, and the layers it sits under. A part keeps its own setting but is
// disabled until everything above it is shown; "a|b" is shown when either is.
export const LAYER_CONTROLS = Object.freeze([
  ["layer-artwork", "artwork", []],
  ["layer-drawings", "drawings", []],
  ["layer-locations", "locations", []],
  ["layer-location-islands", "locationIslands", ["locations", "islands"]],
  ["layer-routes", "routes", []],
  ["layer-distances", "routeDistances", ["routes"]],
  ["layer-saved-routes", "savedRoutes", ["routes"]],
  ["layer-measure", "measure", []],
  ["layer-red-lines", "redLines", ["measure"]],
  ["layer-blue-lines", "blueLines", ["measure"]],
  ["layer-green-lines", "greenLines", ["measure"]],
  ["layer-dead-reckoning", "deadReckoning", []],
  ["layer-areas", "areas", []],
  ["layer-area-islands", "areaIslands", ["areas", "islands"]],
  ["layer-searches", "searches", []],
  ["layer-search-lines", "searchLines", ["searches"]],
  ["layer-search-islands", "searchIslands", ["searches", "islands"]],
  ["layer-search-redundant", "searchRedundantAreas", ["searches"]],
  ["layer-winds", "winds", []],
  ["layer-grid", "grid", []],
  ["layer-labels", "labels", []],
  ["layer-boats", "boats", []],
  ["layer-islands", "islands", []],
  ["layer-track", "track", []],
  ["layer-track-lines", "trackLines", ["track"]],
  ["layer-track-cv", "trackCoordinateViewer", ["track"]],
  ["layer-track-voyage", "trackVoyageRecorder", ["track"]],
  ["layer-track-voyage-automatic", "trackVoyageAutomaticLocations", ["track", "trackVoyageRecorder"]],
  ["layer-track-voyage-manual", "trackVoyageManualLocations", ["track", "trackVoyageRecorder"]],
  ["layer-track-winds", "trackWinds", ["track"]],
  ["layer-race", "trackRaceMarkers", ["track", "trackVoyageRecorder"]],
  ["plot-ports", "plotPorts", []],
  ["plot-landfalls", "plotLandfalls", []],
  ["plot-missions", "plotMissions", []],
  ["layer-navigator-fixes", "navigatorFixes", []],
  ["layer-navigator-track", "navigatorTrack", []],
  ["layer-vanilla", "vanillaMap", []],
  ["layer-secrets", "secretIslands", ["vanillaMap"]],
  ["layer-mod-bottleneck", "modBottleneck", []],
  ["layer-mod-cape-mercy", "modCapeMercy", []],
  ["layer-mod-cape-mercy-ice", "modCapeMercyIce", []],
  ["layer-mod-huelva", "modHuelva", []],
  ["layer-mod-tamarack", "modTamarack", []],
  ["layer-mod-tartessian-isles", "modTartessianIsles", []],
  ["layer-terra-incognita", "terraIncognita", []],
  ["layer-trade-winds", "tradeWinds", []],
  ["layer-expanded-winds", "expandedWinds", ["tradeWinds"]],
  ["layer-climate-winds", "climateWinds", []]
]);

export function renderLayerControls() {
  const chart = activeChart();
  const layers = viewLayers(chart);
  const status = live.following && live.navigation?.chartId === chart.id ? live.navigation.status : null;
  const heading = elements["navigation-status"];
  heading.hidden = !status;
  if (status) {
    const mode = String(status.preset).replace(/([a-z])([A-Z])/g, "$1 $2");
    const state = !status.recording ? "Stopped" : status.estimates && !status.navigator ? "Navigator unavailable" : "Recording";
    heading.textContent = mode + " - " + state;
    if (!status.recording) heading.textContent += " (automatic readings paused)";
  }
  const shown = (key) => layers[key];
  for (const [elementId, key, parents] of LAYER_CONTROLS) {
    elements[elementId].checked = layers[key];
    elements[elementId].disabled = parents.some((parent) => !parent.split("|").some(shown));
  }
  elements["layer-terra-incognita"].disabled = !terraIncognitaRecorded(chart);
  elements["clear-track"].disabled = !chart.track.length && !chart.navigatorFixes.length && !chart.navigatorTrack.length;
}

// Shows the active route, or a saved route while it or one of its waypoints is selected.
export function renderRouteSummary() {
  const chart = activeChart();
  const saved = selection?.kind === "saved-route" ? selectedItem()
    : selection?.kind === "saved-point" ? savedRouteForPoint(chart, selection.id) : null;
  const points = saved?.points ?? chart.route;
  const summary = summarizeRoute(points, chart.circumnavigation);
  elements["route-circumnavigation"].checked = chart.circumnavigation;
  // The Route button turns the panel off; while on, it shows with a route.
  showPanel(routePanel, points.length > 0);
  elements["route-summary-title"].textContent = saved ? saved.name : "Route";
  elements["route-actions"].hidden = Boolean(saved);
  elements["route-distance"].textContent = `${formatNm(summary.totalNm)} nm`;
  if (document.activeElement !== elements["route-speed"]) elements["route-speed"].value = chart.speedKn;
  if (document.activeElement !== elements["route-clock"]) elements["route-clock"].value = chart.clockPercent;
  if (elements["route-clock-row"]) elements["route-clock-row"].hidden = workspace.settings.routeShowGameClock === false;
  if (elements["route-circumnavigation-row"]) elements["route-circumnavigation-row"].hidden = workspace.settings.routeShowCircumnavigation === false;
  if (elements["copy-sailmaster"]) elements["copy-sailmaster"].hidden = workspace.settings.routeShowSailMaster === false;
  elements["route-eta"].textContent = formatDuration(summary.totalNm / chart.speedKn);
  renderRouteSummaryWind(points, chart);
  placeFloating(elements["route-summary"], workspace.settings.routePanel);
}

function currentWindOptions(chart, speedKn = 0) {
  return activeWindOptions(chart, viewLayers(chart), workspace.settings, climateWindsDay(chart), { speedKn });
}

function buildWindBlock(analysis, { heading } = {}) {
  const block = document.createElement("div");
  block.className = "wind-block";

  const head = document.createElement("div");
  head.className = "wind-block-head";
  const title = document.createElement("span");
  title.className = "wind-block-title";
  title.textContent = heading || (analysis.mode === "climate" ? "Climate winds" : "Trade winds");
  head.append(title);
  const subtitleText = heading
    ? (analysis.mode === "climate" ? `Climate winds${analysis.seasonLabel ? ` - ${analysis.seasonLabel}` : ""}` : "Trade winds")
    : (analysis.mode === "climate" ? analysis.seasonLabel : "");
  if (subtitleText) {
    const sub = document.createElement("span");
    sub.className = "wind-block-subtitle";
    sub.textContent = subtitleText;
    head.append(sub);
  }
  block.append(head);

  const lines = document.createElement("div");
  lines.className = "wind-block-lines";
  if (analysis.mode === "trade") {
    if (!analysis.zones.length) {
      lines.append(Object.assign(document.createElement("div"), { className: "wind-block-line muted", textContent: "No prevailing trade wind along this leg." }));
    } else {
      for (const z of analysis.zones) {
        const row = document.createElement("div");
        row.className = "wind-zone-row";
        row.append(
          Object.assign(document.createElement("span"), { textContent: `From ${z.fromCompass}` }),
          Object.assign(document.createElement("span"), { className: "wind-zone-meta", textContent: `${formatNm(z.nm)} nm (${z.pct}%)` })
        );
        lines.append(row);
      }
      if (analysis.noWindPct > 0) {
        lines.append(Object.assign(document.createElement("div"), { className: "wind-block-line muted", textContent: `No prevailing wind (${analysis.noWindPct}%)` }));
      }
    }
  } else if (analysis.coveredNm <= 1e-9) {
    lines.append(Object.assign(document.createElement("div"), { className: "wind-block-line muted", textContent: "Outside Climate wind coverage." }));
  } else {
    const statsRow = document.createElement("div");
    statsRow.className = "wind-zone-row";
    if (analysis.avgFromCompass) {
      statsRow.append(Object.assign(document.createElement("span"), { textContent: `Avg from ${analysis.avgFromCompass}` }));
    }
    if (Number.isFinite(analysis.avgSpeedKn)) {
      statsRow.append(Object.assign(document.createElement("span"), { className: "wind-zone-meta", textContent: `Est. ${analysis.avgSpeedKn.toFixed(1)} kn` }));
    }
    if (statsRow.childElementCount > 0) lines.append(statsRow);
    if (analysis.outsideCoveragePct > 0) {
      lines.append(Object.assign(document.createElement("div"), { className: "wind-block-line muted", textContent: `${analysis.outsideCoveragePct}% outside coverage` }));
    }
  }
  block.append(lines);

  if (analysis.coveredNm > 1e-9) {
    const sectors = document.createElement("div");
    sectors.className = "wind-sectors";
    for (const [label, pct, cls] of [
      ["Downwind", analysis.downwindPct, "wind-downwind"],
      ["Crosswind", analysis.crosswindPct, "wind-crosswind"],
      ["Upwind", analysis.upwindPct, "wind-upwind"]
    ]) {
      const cell = document.createElement("div");
      cell.className = `wind-sector ${cls}`;
      cell.append(
        Object.assign(document.createElement("span"), { className: "wind-sector-label", textContent: label }),
        Object.assign(document.createElement("strong"), { textContent: `${pct}%` })
      );
      sectors.append(cell);
    }
    block.append(sectors);
  }
  return block;
}

function renderRouteSummaryWind(points, chart) {
  const el = elements["route-wind"];
  if (!el) return;
  const options = currentWindOptions(chart, chart.speedKn);
  const analysis = options && points.length >= 2 ? analyzeRouteWind(points, options, chart.circumnavigation) : null;
  el.hidden = !analysis;
  if (!analysis) {
    el.replaceChildren();
    return;
  }
  el.replaceChildren(buildWindBlock(analysis));
}

export function renderInspector() {
  const item = selectedItem();
  renderTrackConnect();
  renderFixPlot();
  const isFeature = selection?.kind === "feature" && item;
  const isRoute = (selection?.kind === "route" || selection?.kind === "saved-point") && item;
  const isSavedRoute = selection?.kind === "saved-route" && item;
  const isMeasure = (selection?.kind === "measure" || selection?.kind === "line") && item;
  const isSearch = selection?.kind === "search" && item;
  const isWind = selection?.kind === "wind" && item;
  const isTrack = selection?.kind === "track" && item;
  const isMapIsland = selection?.kind === "map-island" && item;
  const isDr = selection?.kind === "dr" && item;
  const isNote = selection?.kind === "note" && item;
  const isFix = selection?.kind === "fix" && item;
  const isLeg = selection?.kind === "leg" && item;
  elements["leg-inspector"].hidden = !isLeg;
  if (isLeg) renderLegInspector(item);
  elements["fix-inspector"].hidden = !isFix;
  if (isFix) renderFixInspector(item);
  elements["note-inspector"].hidden = !isNote;
  if (isNote) renderNoteInspector(item);
  elements["dr-inspector"].hidden = !isDr;
  if (isDr) renderDrInspector(item);
  const drawing = renderArtPanel();
  elements["empty-inspector"].hidden = Boolean(item) || drawing;
  elements["feature-inspector"].hidden = !isFeature;
  elements["route-inspector"].hidden = !isRoute;
  elements["saved-route-inspector"].hidden = !isSavedRoute;
  elements["measure-inspector"].hidden = !isMeasure;
  elements["search-inspector"].hidden = !isSearch;
  elements["wind-inspector"].hidden = !isWind;
  elements["track-inspector"].hidden = !isTrack;
  elements["map-island-inspector"].hidden = !isMapIsland;
  if (isMapIsland) {
    elements["map-island-name"].textContent = islandById(item.id)?.name ?? "Island";
    elements["map-island-detail"].textContent = `${formatCoordinate(item.lat, "lat", 3)} · ${formatCoordinate(item.lon, "lon", 3)}`;
    elements["map-island-notes"].value = item.notes;
  }
  if (isTrack) {
    for (const field of ["name", "day", "time"]) elements[`track-${field}`].value = item[field];
    const knowledge = readingKnowledge(activeChart(), item);
    elements["track-wind"].value = knowledge.windDir ? trackWindText(item) : "";
    elements["track-wind"].disabled = !knowledge.windDir;
    elements["track-wind"].placeholder = knowledge.windDir ? "" : "Hidden by equipment";
    elements["track-lat"].value = item.lat.toFixed(4);
    elements["track-lon"].value = item.lon.toFixed(4);
    renderTrackReading(item, knowledge);
    // With voyages to compare, a recorded position can be where your own voyage's elapsed time starts.
    elements["track-compare-start"].hidden = !(activeChart().comparisons.length && item.source === "voyage" && Number.isFinite(item.t));
    // A connection made with Connect track can be taken out again from its first position after the gap.
    elements["track-join"].hidden = !item.joinPrevious;
    renderTrackSelection();
  }
  if (isMeasure) renderMeasureInspector(item, selection.kind === "line");
  if (isSearch) renderSearchInspector(item);
  if (isWind) {
    elements["wind-label"].value = item.label;
    elements["wind-lat"].value = item.lat.toFixed(4);
    elements["wind-lon"].value = item.lon.toFixed(4);
    elements["wind-direction"].value = formatDirection(item.bearing);
    elements["wind-day"].value = item.day;
    elements["wind-time"].value = item.time;
  }
  if (isFeature) {
    const isArea = item.rangeNm > 0;
    const encounter = isEncounter(item);
    elements["feature-kind"].textContent = isArea ? "Selected rough area" : encounter ? "Selected encounter" : "Selected location";
    elements["feature-title"].textContent = isArea ? "Edit rough area" : encounter ? "Edit encounter" : "Edit location";
    elements["feature-type"].value = isArea ? "area" : "location";
    elements["feature-name"].value = item.name;
    elements["feature-show-name"].checked = item.showName !== false;
    elements["feature-lat"].value = item.lat.toFixed(4);
    elements["feature-lon"].value = item.lon.toFixed(4);
    elements["feature-day"].value = item.day;
    elements["feature-time"].value = item.time;
    elements["area-style"].hidden = !isArea;
    elements["area-color"].value = item.areaColor || "";
    elements["area-fill"].checked = item.areaFill !== false;
    elements["feature-range"].value = item.rangeNm || "";
    elements["feature-range-row"].hidden = !isArea;
    elements["feature-icon-row"].hidden = !encounter;
    if (encounter) elements["feature-icon"].value = item.icon;
    // An island's outline is drawn at its real size, so only marks and encounters take a size.
    elements["feature-size-row"].hidden = isArea || Boolean(visibleIsland(item));
    elements["feature-size"].value = item.size ?? "";
    elements["feature-notes"].value = item.notes;
    const island = visibleIsland(item);
    elements["feature-island-status"].textContent = island ? `${island.name}${item.islandId ? "" : " · matched by name"}` : "None";
    renderBoatControls(item, "feature");
    elements["resolve-feature"].hidden = !item.rangeNm;
    const selectedCount = selectedKeys.size;
    elements["feature-selection-note"].hidden = selectedCount <= 1;
    elements["feature-selection-note"].textContent = `${selectedCount} items selected. Coordinate changes move the whole selection; other fields edit this item.`;
    const position = latestPosition(activeChart(), { followingLive: live.following });
    const origin = position ?? activeChart().route.findLast((point) => point.id !== item.id) ?? null;
    elements["feature-navigation"].hidden = !origin;
    if (origin) elements["feature-navigation"].textContent = `From ${position ? `the latest ${positionLabel(position)}` : "the last waypoint"}: ${formatLeg(origin, item)}`;
  }
  if (isRoute) {
    const savedRoute = selection.kind === "saved-point" ? savedRouteForPoint(activeChart(), item.id) : null;
    const points = savedRoute?.points ?? activeChart().route;
    const index = points.findIndex((point) => point.id === item.id);
    elements["route-point-kind"].textContent = savedRoute ? `Waypoint ${index + 1} of ${savedRoute.name}` : "Selected waypoint";
    elements["select-saved-route"].hidden = !savedRoute;
    elements["route-name"].value = item.name;
    elements["route-lat"].value = item.lat.toFixed(4);
    elements["route-lon"].value = item.lon.toFixed(4);
    elements["route-notes"].value = item.notes;
    elements["route-day"].value = item.day;
    elements["route-time"].value = item.time;
    const previous = points[index - 1];
    const next = points[index + 1];
    const details = [];
    const wrap = activeChart().circumnavigation;
    if (previous) details.push(`From previous: ${formatLeg(previous, item, wrap)}`);
    if (next) details.push(`To next: ${formatLeg(item, next, wrap)}`);
    elements["route-leg-detail"].textContent = details.join("\n") || "Add another waypoint to calculate a leg.";
    const windEl = elements["route-leg-wind"];
    const windOptions = currentWindOptions(activeChart(), activeChart().speedKn);
    const windBlocks = [];
    let priorNm = 0;
    for (let i = 1; i < index; i += 1) priorNm += distanceNm(points[i - 1], points[i], wrap);
    if (windOptions && previous) {
      const prevWind = analyzeLegWind(previous, item, { ...windOptions, startNm: priorNm }, wrap);
      if (prevWind) windBlocks.push(buildWindBlock(prevWind, { heading: "From previous" }));
    }
    const toItemNm = previous ? priorNm + distanceNm(previous, item, wrap) : 0;
    if (windOptions && next) {
      const nextWind = analyzeLegWind(item, next, { ...windOptions, startNm: toItemNm }, wrap);
      if (nextWind) windBlocks.push(buildWindBlock(nextWind, { heading: "To next" }));
    }
    windEl.hidden = windBlocks.length === 0;
    windEl.replaceChildren(...windBlocks);
  }
  if (isSavedRoute) renderSavedRouteInspector(item);
  renderLockControls();
}

// Fields that place or shape an item. A locked item keeps them until it is unlocked.
const PLACEMENT_FIELDS = Object.freeze([
  "feature-type", "feature-lat", "feature-lon", "feature-range", "route-lat", "route-lon", "track-lat", "track-lon", "wind-lat", "wind-lon", "wind-direction",
  "search-lat", "search-lon", "search-direction", "search-distance", "search-spread", "search-tolerance", "note-lat", "note-lon"
]);

function renderLockControls() {
  const chart = activeChart();
  const locked = Boolean(selection) && isLocked(chart, selection);
  for (const button of document.querySelectorAll("[data-lock]")) {
    const label = locked ? "Unlock" : "Lock in place";
    button.classList.toggle("active", locked);
    button.setAttribute("aria-pressed", String(locked));
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  for (const id of PLACEMENT_FIELDS) elements[id].disabled = locked;
  elements["resolve-feature"].disabled = locked;
  expandDrawingSelection();
  const parts = chart.strokes.filter(s => isSelected("stroke",s.id));
  const blocked = isReadOnly(chart) || parts.some(s => s.locked);
  document.getElementById("group-drawing").disabled = blocked || parts.length < 2;
  document.getElementById("ungroup-drawing").disabled = blocked || !parts.some(s => s.groupId);
  document.getElementById("export-drawing").disabled = !parts.length;
  const refs = selectedRefs().filter((ref) => ref.kind !== "map-island");
  elements["lock-selected"].disabled = !refs.some((ref) => !isLocked(chart, ref));
  elements["unlock-selected"].disabled = !refs.some((ref) => isLocked(chart, ref));
}

function renderNoteInspector(note) {
  elements["note-kind"].textContent = "Selected note";
  elements["note-name"].value = note.name;
  elements["note-size"].value = note.size ?? "";
  elements["note-lat"].value = note.lat.toFixed(4);
  elements["note-lon"].value = note.lon.toFixed(4);
  elements["note-day"].value = note.day;
  elements["note-time"].value = note.time;
  const recorded = recordedDetail(note);
  elements["note-recorded"].textContent = recorded;
  elements["note-recorded"].hidden = !recorded;
}

// Where a DR position is, and the course, speed and time that put it there.
function renderDrInspector(position) {
  elements["dr-label"].value = position.label;
  elements["dr-detail"].textContent = [
    `${formatCoordinate(position.lat, "lat", 3)} · ${formatCoordinate(position.lon, "lon", 3)}`,
    formatGameTime(position.t),
    `Course: ${formatBearing(position.course)} · Speed: ${position.speedKn} kn · Time sailed: ${formatDuration(position.hours)} · Distance: ${formatNm(position.speedKn * position.hours)} nm`,
    `Starting position: ${position.from.label || "a position"}`,
    position.sigmaNm > 0 ? `Possible error: about ${formatNm(position.sigmaNm)} nm, growing by ${position.percent}% of the distance sailed` : ""
  ].filter(Boolean).join("\n");
}

// A leg of the navigator's track, as they reckoned it.
function renderLegInspector(leg) {
  elements["leg-navigator"].textContent = leg.navigator ? `Navigator's track · ${leg.navigator}` : "Navigator's track";
  elements["leg-name"].value = leg.name ?? "";
  elements["leg-detail"].textContent = [
    formatGameTime(leg.t),
    `Course: ${formatBearing(leg.heading)} · Speed: ${Number(leg.knots.toFixed(1))} kn · Time sailed: ${formatDuration(leg.hours)} · Distance: ${formatNm(leg.knots * leg.hours)} nm`,
    `Ends: ${formatCoordinate(leg.lat, "lat", 3)} · ${formatCoordinate(leg.lon, "lon", 3)}`
  ].join("\n");
}

function renderSavedRouteInspector(route) {
  const chart = activeChart();
  const summary = summarizeRoute(route.points, chart.circumnavigation);
  const speed = chart.speedKn;
  elements["saved-route-name"].value = route.name;
  elements["saved-route-visible"].checked = !route.hidden;
  elements["saved-route-detail"].textContent = [
    `${route.points.length} waypoint${route.points.length === 1 ? "" : "s"} · ${formatNm(summary.totalNm)} nm`,
    `${formatDuration(summary.totalNm / speed)} at ${speed} kn`
  ].join("\n");
  const windEl = elements["saved-route-wind"];
  const windOptions = currentWindOptions(chart, chart.speedKn);
  const analysis = windOptions ? analyzeRouteWind(route.points, windOptions, chart.circumnavigation) : null;
  windEl.hidden = !analysis;
  windEl.replaceChildren(...(analysis ? [buildWindBlock(analysis)] : []));
}

function renderMeasureInspector(measure, kept) {
  elements["measure-kind"].textContent = kept ? "Chart line" : "Measure line";
  elements["line-details"].hidden = !kept;
  elements["line-name"].value = measure.name || "";
  elements["line-label"].checked = !!measure.showName;
  elements["line-colour-row"].hidden = !kept;
  elements["line-colour"].value = measure.color ?? "";
  elements["keep-measure"].hidden = kept;
  const chart = activeChart();
  const speed = chart.measureSpeedKn;
  if (document.activeElement !== elements["measure-speed"]) elements["measure-speed"].value = speed;
  const end = measure.end;
  const nm = distanceNm(measure, end);
  const at = (point) => `${formatCoordinate(point.lat, "lat", 3)} · ${formatCoordinate(point.lon, "lon", 3)}`;
  elements["measure-detail"].textContent = [
    `${formatNm(nm)} nm · ${formatBearing(bearingDegrees(measure, end))}`,
    `Back: ${formatBearing(bearingDegrees(end, measure))}`,
    `${formatDuration(nm / speed)} at ${speed} kn`,
    `From ${at(measure)}`,
    `To ${at(measure.end)}`
  ].join("\n");
  const windEl = elements["measure-wind"];
  const windOptions = currentWindOptions(chart, chart.measureSpeedKn);
  const analysis = windOptions ? analyzeLegWind(measure, end, windOptions) : null;
  windEl.hidden = !analysis;
  windEl.replaceChildren(...(analysis ? [buildWindBlock(analysis)] : []));
}

function renderSearchInspector(search) {
  elements["search-label"].value = search.label;
  elements["search-lat"].value = search.lat.toFixed(4);
  elements["search-lon"].value = search.lon.toFixed(4);
  elements["search-direction"].value = formatDirection(search.bearing);
  elements["search-distance"].value = search.distanceNm;
  elements["search-spread"].value = search.spreadDeg;
  elements["search-tolerance"].value = search.tolerancePct;
  const island = searchIsland(search);
  elements["search-island-status"].textContent = island ? `${island.name}${search.islandId ? "" : " · matched by name"}` : "None";
  renderBoatControls(search, "search");
  const extent = searchExtent(search);
  elements["search-summary"].textContent = [
    `Search ${formatNm(extent.nearNm)}–${formatNm(extent.farNm)} nm out, between ${plainDegrees(extent.fromDeg)} and ${plainDegrees(extent.toDeg)}.`,
    `Up to ${formatNm(extent.widthNm)} nm across at the far edge.`,
    ...(search.anchor ? [`Locked to ${anchorTarget(activeChart(), search.anchor)?.name || "a waypoint"}: moves with it. Type a new origin to unlock.`] : []),
    `Centre: ${formatCoordinate(extent.centre.lat, "lat", 3)} · ${formatCoordinate(extent.centre.lon, "lon", 3)}`
  ].join("\n");
}

function renderBoatControls(item, prefix) {
  const boats = assignedBoats(item);
  elements[`${prefix}-boat-status`].textContent = boats.length === 1 ? `${boats[0].name} · ${boats[0].provider}` : boatNames(boats) || "None";
  elements[`choose-${prefix}-boat`].textContent = boats.length ? "Edit boats" : "Choose boats";
}

function boatNames(boats) {
  return boats.map((boat) => boat.name).join(", ");
}

function withDayTime(detail, item) {
  return item.day || item.time ? `${detail} · ${[item.day && `Day ${item.day}`, item.time].filter(Boolean).join(" ")}` : detail;
}

// The row a Shift-click in the chart items list extends from, and the last single-click for double-click centering.
let listAnchor = null;
let lastRowClick = { key: "", time: 0 };

export function renderFeatureList() {
  const query = elements["feature-search"].value.trim().toLowerCase();
  const filter = elements["item-filter"].value;
  const chart = activeChart();
  const drawingGroups = new Set();
  const drawings = chart.strokes.filter(s => {
    if (!s.groupId) return true;
    if (drawingGroups.has(s.groupId)) return false;
    drawingGroups.add(s.groupId);
    return true;
  });
  const items = [
    ...chart.features.map((item) => {
      const boats = assignedBoats(item);
      const centre = item.rangeNm && chart.features.find((other) => !other.rangeNm && other.name &&
        other.lat === item.lat && other.lon === item.lon);
      const location = item.rangeNm ? `Area · ${formatNm(item.rangeNm)} nm radius${centre ? " - " + centre.name : ""}` : assignedIsland(item)?.name ?? (item.day ? `Day ${item.day}${item.time ? ` ${item.time}` : ""}` : LOCATION_ICONS[item.icon]?.label ?? "Location");
      return { kind: "feature", item, name: item.name || (item.rangeNm ? "Rough area" : "Location"), detail: boats.length ? `${location} · ${boatNames(boats)}` : location, marker: boats.length ? "⛵" : visibleIsland(item) ? "◈" : item.rangeNm ? "◎" : "●" };
    }),
    ...chart.route.map((item, index) => ({ kind: "route", item, name: item.name || `Waypoint ${index + 1}`, detail: withDayTime("Route waypoint", item), marker: "◆" })),
    ...chart.savedRoutes.map((item) => ({
      kind: "saved-route",
      item,
      name: item.name,
      detail: `Saved route · ${item.points.length} waypoints · ${formatNm(summarizeRoute(item.points, chart.circumnavigation).totalNm)} nm${item.hidden ? " · hidden" : ""}`,
      search: item.points.map((point) => `${point.name} ${point.notes}`).join(" "),
      marker: "◇"
    })),
    ...chart.searches.map((item) => ({ kind: "search", item, name: item.label || "Search area", detail: `${formatDirection(item.bearing)} · ${formatNm(item.distanceNm)} nm${assignedBoats(item).length ? ` · ${boatNames(assignedBoats(item))}` : ""}`, marker: "⌖" })),
    ...chart.measures.map((item) => ({ kind: "measure", item, name: "Measure line", detail: `${formatNm(distanceNm(item, item.end))} nm · ${formatBearing(bearingDegrees(item, item.end))}`, marker: "↔" })),
    ...chart.segments.map((item) => ({ kind: "line", item, name: item.name || `Kept ${item.color} line`, detail: `${formatNm(distanceNm(item, item.end))} nm · ${formatBearing(bearingDegrees(item, item.end))}`, marker: "╱" })),
    ...chart.winds.map((item) => ({ kind: "wind", item, name: item.label || "Wind", detail: withDayTime(`Flows toward ${formatDirection(item.bearing)}`, item), marker: "➤" })),
    ...chart.artwork.map((item) => ({ kind: "art", item, name: item.name || "Artwork", detail: "Image", marker: "▧" })),
    ...drawings
      .map((item, index) => ({ kind: "stroke", item, name: item.name || "Stroke " + (index + 1), detail: item.color, marker: "✎" })),
    ...chart.notes.map((item) => ({ kind: "note", item, name: item.name || firstLine(item.text) || "Note", detail: withDayTime("Note", item), search: item.text, marker: "✎" })),
    ...chart.navigatorFixes.map((item) => ({ kind: "fix", item, name: item.session ? `Fix · ${item.session}` : `${navigatorToolLabel(item.tool)} fix`, detail: [formatGameTime(item.t), fixReading(item)].filter(Boolean).join(" · "), search: [item.session, item.navigator, navigatorToolLabel(item.tool)].filter(Boolean).join(" "), marker: "⌖" })),
    ...chart.drPositions.map((item) => ({ kind: "dr", item, name: item.label || "DR position", detail: [formatGameTime(item.t), item.sigmaNm > 0 ? `±${formatNm(item.sigmaNm)} nm` : ""].filter(Boolean).join(" · ") || "Dead reckoning", marker: "◓" })),
    ...chart.navigatorTrack.map((item) => ({ kind: "leg", item, name: item.name || "Dead reckoning leg", detail: [formatGameTime(item.t), `${formatBearing(item.heading)}, ${Number(item.knots.toFixed(1))} kn`].join(" · "), search: item.navigator, marker: "╌" }))
  ];
  const groupOf = (entry) => entry.kind === "feature" && entry.item.rangeNm ? "area" : entry.kind;
  const shown = items.filter((entry) => (filter === "all" || groupOf(entry) === filter)
    && `${entry.name} ${entry.detail} ${assignedBoats(entry.item).map((boat) => boat.provider).join(" ")} ${entry.item.notes ?? ""} ${entry.search ?? ""}`.toLowerCase().includes(query));
  elements["feature-count"].textContent = chart.features.length + chart.route.length + chart.savedRoutes.length + chart.searches.length + chart.measures.length + chart.segments.length + chart.winds.length + chart.drPositions.length + chart.notes.length + chart.artwork.length + drawings.length + chart.navigatorFixes.length + chart.navigatorTrack.length;
  const refs = listedRefs(chart, selectedRefs());
  // A phone can't change a synced chart while the game is closed: only the PC keeps the change for it.
  const deviceLocked = host.device && isReadOnly(chart);
  elements["hide-from-list"].disabled = !refs.length || deviceLocked;
  elements["hide-from-list"].textContent = refs.length && refs.every((ref) => itemForRef(chart, ref).unlisted) ? "Show in list" : "Hide from list";
  elements["show-all-on-chart"].disabled = !hasChartHiddenItems(chart) || deviceLocked;
  const eyeShownSvg = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8s2.5-4.2 6.5-4.2S14.5 8 14.5 8s-2.5 4.2-6.5 4.2S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>`;
  const eyeHiddenSvg = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8s2.5-4.2 6.5-4.2S14.5 8 14.5 8s-2.5 4.2-6.5 4.2S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 13.5L13.5 2.5"/></svg>`;
  const row = (entry) => {
    const { kind, item } = entry;
    const focus = kind === "fix" ? fixFocus(chart, item) : chartItemFocusPoint(kind, item);
    const hiddenOnChart = isChartHidden(kind, item);
    const subdued = hiddenOnChart || item.hidden === true;
    const wrapper = document.createElement("div");
    wrapper.className = `feature-row kind-${kind}${subdued ? " hidden-item" : ""}${isSelected(kind, item.id) ? " selected" : ""}${selection?.kind === kind && selection.id === item.id ? " is-primary" : ""}`;
    const main = document.createElement("button");
    main.type = "button";
    main.className = "feature-row-main";
    main.innerHTML = `<span class="marker"></span><span><strong></strong><small></small></span><span class="coords"></span>`;
    const marker = main.querySelector(".marker");
    marker.textContent = groupOf(entry) === "area" ? "\u25cc" : entry.marker;
    if (item.areaColor) marker.style.color = mapPalette().lines[item.areaColor];
    main.querySelector("strong").textContent = entry.name;
    main.querySelector("small").textContent = isLocked(chart, { kind, id: item.id }) ? `${entry.detail} · Locked` : entry.detail;
    main.querySelector(".coords").textContent = `${focus.lat.toFixed(1)}°, ${focus.lon.toFixed(1)}°`;
    main.addEventListener("click", (event) => {
      const anchor = listAnchor && isSelected(listAnchor.kind, listAnchor.id) ? listAnchor : selection;
      // A grouped drawing's row stands for whichever of its strokes was picked on the chart.
      const group = anchor?.kind === "stroke" && itemForRef(chart, anchor)?.groupId;
      const from = event.shiftKey && anchor ? rowsShown.findIndex((shown) => shown.kind === anchor.kind && (shown.item.id === anchor.id || (group && shown.item.groupId === group))) : -1;
      if (from >= 0) {
        const to = rowsShown.indexOf(entry);
        selectItems(rowsShown.slice(Math.min(from, to), Math.max(from, to) + 1).map((shown) => ({ kind: shown.kind, id: shown.item.id })), { kind, id: item.id });
        listAnchor = { kind: anchor.kind, id: anchor.id };
        lastRowClick = { key: "", time: 0 };
        return;
      }
      const additive = event.ctrlKey || event.metaKey;
      const now = Date.now();
      const rowKey = `${kind}:${item.id}`;
      const isDouble = !additive && !event.shiftKey && lastRowClick.key === rowKey && now - lastRowClick.time <= 400;
      lastRowClick = isDouble ? { key: "", time: 0 } : { key: rowKey, time: now };
      listAnchor = { kind, id: item.id };
      selectItem(kind, item.id, { additive });
      if (isDouble && !(kind === "art" && item.fixed)) centerOn(focus);
    });
    const eye = document.createElement("button");
    eye.type = "button";
    eye.className = `feature-eye${hiddenOnChart ? " is-hidden" : ""}`;
    eye.disabled = deviceLocked;
    eye.setAttribute("aria-pressed", String(hiddenOnChart));
    eye.setAttribute("aria-label", hiddenOnChart ? `Show ${entry.name} on chart` : `Hide ${entry.name} on chart`);
    eye.title = hiddenOnChart ? "Show on chart" : "Hide on chart";
    eye.innerHTML = hiddenOnChart ? eyeHiddenSvg : eyeShownSvg;
    eye.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleItemChartHidden(kind, item.id);
    });
    wrapper.append(main, eye);
    return wrapper;
  };
  // The type filter's choices name the groups and set their order. The hidden group comes last.
  const groups = [...elements["item-filter"].options].filter((option) => option.value !== "all")
    .map((option) => ({ id: option.value, label: option.textContent, entries: shown.filter((entry) => groupOf(entry) === option.value && !entry.item.unlisted) }));
  groups.push({ id: "hidden", label: "Hidden from list", entries: shown.filter((entry) => entry.item.unlisted) });
  // Items are kept in the order they were added.
  const { itemSort } = workspace.settings;
  elements["item-sort"].value = itemSort;
  for (const { entries } of groups) {
    if (itemSort === "newest") entries.reverse();
    if (itemSort === "names") entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  }
  const rowsShown = [];
  elements["feature-list"].replaceChildren(...groups.filter((group) => group.entries.length).flatMap((group) => {
    // Searching opens every group with a match, and picking a type opens that type's.
    const forced = Boolean(query) || group.id === filter;
    const open = forced || !workspace.settings.collapsedItemGroups.includes(group.id);
    if (open) rowsShown.push(...group.entries);
    return [groupHeading(group, open, forced), ...(open ? group.entries.map(row) : [])];
  }));
  if (!shown.length) {
    const empty = document.createElement("p");
    empty.className = "fineprint";
    empty.textContent = query ? "No chart items match this search." : "Your chart items will collect here.";
    elements["feature-list"].append(empty);
  }
}

function groupHeading({ id, label, entries }, open, forced) {
  const heading = document.createElement("button");
  heading.type = "button";
  heading.className = "item-group";
  heading.dataset.group = id;
  heading.setAttribute("aria-expanded", String(open));
  heading.disabled = forced;
  heading.innerHTML = `<span></span><span class="count"></span>`;
  heading.firstElementChild.textContent = label;
  heading.lastElementChild.textContent = entries.length;
  heading.addEventListener("click", () => {
    const collapsed = workspace.settings.collapsedItemGroups;
    workspace.settings.collapsedItemGroups = open ? [...collapsed, id] : collapsed.filter((group) => group !== id);
    persist();
    renderFeatureList();
    elements["feature-list"].querySelector(`[data-group="${id}"]`)?.focus();
  });
  return heading;
}

function firstLine(text) {
  return String(text ?? "").trim().split(/\r?\n/)[0].slice(0, 60);
}

// A recorded position at a glance: when, the season, where in the game's degrees and minutes, then a card each
// for the boat, its course and speed, the wind and the hull. With equipment readings on, a reading the player's
// instruments couldn't give says so instead.
function renderTrackReading(item, knowledge) {
  const chart = activeChart();
  elements["track-when"].textContent = item.day ? `Day ${item.day}${item.time ? ` · ${item.time}` : ""}` : "Track position";
  const season = Number.isFinite(item.t) ? seasonAt(item.t / 24, workspace.settings.seasonCalendar, chart.recording?.climate?.yearLength) : null;
  elements["track-season"].hidden = !season;
  if (season) {
    elements["track-season"].className = `season-chip season-${season.season}`;
    elements["track-season"].textContent = `${SEASON_LABELS[season.season]} ${season.seasonDay}/${season.seasonLength}`;
  }
  elements["track-reading"].textContent = knowledge.lat && knowledge.lon
    ? `${formatDegreesMinutes(item.lat, "lat")} · ${formatDegreesMinutes(item.lon, "lon")}`
    : [knowledge.lat ? formatDegreesMinutes(item.lat, "lat") : "", knowledge.lon ? formatDegreesMinutes(item.lon, "lon") : ""].filter(Boolean).join(" · ") || "Position hidden by equipment";
  elements["track-source"].textContent = [
    knowledge.lat && knowledge.lon ? `${item.lat.toFixed(4)}, ${item.lon.toFixed(4)}` : "",
    item.source === "voyage" ? "Voyage Recorder"
      : item.source === "plotted" ? (item.fromFixes?.length ? "Plotted from navigator fixes" : "Plotted manually")
      : "Coordinate Viewer",
    TRACK_EVENT_TEXT[item.event]
  ].filter(Boolean).join(" · ");
  readingCards(elements["track-cards"], [
    item.boat && { label: "Boat", value: item.boat },
    motionCard(item, knowledge),
    windCard(chart, item, knowledge),
    Number.isFinite(item.hull) && { label: "Hull", value: `${item.hull}% damaged`, hull: item.hull }
  ]);
}

// A navigator fix: who took it with what and when, the reading as they reported it, and how far off it could be.
function renderFixInspector(fix) {
  const chart = activeChart();
  elements["fix-navigator"].textContent = fix.navigator ? `Navigator fix · ${fix.navigator}` : "Navigator fix";
  elements["fix-title"].textContent = fix.session
    ? `${fix.session} · ${navigatorToolLabel(fix.tool)} · ${formatGameTime(fix.t)}`
    : `${navigatorToolLabel(fix.tool)} · ${formatGameTime(fix.t)}`;
  elements["fix-reading"].textContent = fixReading(fix);
  const spread = fix.error + FIX_ROUNDING_DEG;
  const who = fix.navigator ?? "The navigator";
  elements["fix-error"].textContent = fix.error > 0
    ? `As ${fix.navigator ?? "the navigator"} reported it. The dashed box on the chart is where you could really have been: ${who === "The navigator" ? "a navigator's" : `${who}'s`} readings can be off by up to ${Number(spread.toFixed(2))}° each way, from their Intelligence and rounding to the nearest quarter degree.`
    : `As ${fix.navigator ?? "the navigator"} reported it. The dashed box on the chart is the quarter degree it was rounded to.`;
  elements["fix-show-label"].checked = fix.showLabel !== false;
  const knowledge = readingKnowledge(chart, { t: fix.t, lat: fix.lat ?? chart.view.lat, lon: fix.lon ?? chart.view.lon });
  readingCards(elements["fix-cards"], [
    windCard(chart, { ...fix, windDeg: Number.isFinite(fix.windFrom) ? (fix.windFrom + 180) % 360 : null }, knowledge),
    motionCard(fix, knowledge),
    fix.boat && { label: "Boat", value: fix.boat }
  ]);
}

function motionCard(item, knowledge) {
  const course = Number.isFinite(item.course) ? formatBearing(item.course) : "";
  const speed = Number.isFinite(item.knots) ? `${item.knots.toFixed(1)} kn` : "";
  if (!course && !speed) return null;
  const shown = [knowledge.course ? course : "", knowledge.speed ? speed : ""].filter(Boolean).join(" · ");
  return shown ? { label: "Course and speed", value: shown } : { label: "Course and speed", value: "Needs a compass or chip log", hidden: true };
}

// The wind as recorded: an arrow pointing where it blew, in its season's colour, where it came from and its speed
// on the Windicators anemometer's scale.
function windCard(chart, item, knowledge) {
  const speed = knowledge.windSpeed !== false && anemometerWind(item) !== null ? ` · ${anemometerWind(item).toFixed(1)}` : "";
  if (!Number.isFinite(item.windDeg)) return speed ? { label: "Wind", value: `Speed${speed}` } : null;
  if (!knowledge.windDir) return { label: "Wind", value: "Hidden by equipment", hidden: true };
  const colour = trackWindColour(chart, item, { ...viewLayers(chart), windWinter: true, windSpring: true, windSummer: true, windAutumn: true }, mapPalette());
  return { label: "Wind", value: `From ${formatDirection(Math.round((item.windDeg + 180) % 360) % 360)}${speed}`, arrow: { degrees: item.windDeg, colour } };
}

const ARROW_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false"><path d="M8 14V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Small cards of label and value. Values go in as text; only the fixed arrow is markup.
function readingCards(container, cards) {
  container.replaceChildren(...cards.filter(Boolean).map((card) => {
    const box = document.createElement("div");
    box.className = `reading-card${card.hidden ? " hidden-reading" : ""}`;
    const label = document.createElement("span");
    label.textContent = card.label;
    const value = document.createElement("strong");
    if (card.arrow) {
      value.innerHTML = ARROW_SVG;
      const arrow = value.firstElementChild;
      arrow.style.transform = `rotate(${card.arrow.degrees}deg)`;
      arrow.style.color = card.arrow.colour;
    }
    value.append(document.createTextNode(card.value));
    box.append(label, value);
    if (Number.isFinite(card.hull)) {
      const bar = document.createElement("div");
      bar.className = "hull-bar";
      const fill = document.createElement("span");
      fill.style.width = `${Math.min(100, Math.max(0, card.hull))}%`;
      bar.append(fill);
      box.append(bar);
    }
    return box;
  }));
  container.hidden = !container.children.length;
}

const TRACK_EVENT_TEXT = { start: "Recording started", stop: "Recording stopped", sleep: "Fell asleep", wake: "Woke up", mark: "Location recorded", "race-start": "Race start", "race-checkpoint": "Race checkpoint", "race-finish": "Race finish" };

// What Voyage Recorder noted beside the position: the boat, its course and speed, wind speed, and why it was noted.
// With equipment readings on, course, speed, and (with Windicators) wind speed show only with the matching tools.
function recordedDetail(item, knowledge = { course: true, speed: true, windSpeed: true }) {
  const course = knowledge.course && Number.isFinite(item.course) ? formatBearing(item.course) : "";
  const speed = knowledge.speed && Number.isFinite(item.knots) ? `${item.knots.toFixed(1)} kn` : "";
  const motion = course && speed ? `${course} at ${speed}` : course || speed;
  const windSpeed = knowledge.windSpeed !== false && anemometerWind(item) !== null ? `wind speed ${anemometerWind(item).toFixed(1)}` : "";
  const hull = Number.isFinite(item.hull) ? `hull ${item.hull}% damaged` : "";
  return [item.boat, motion, windSpeed, hull, TRACK_EVENT_TEXT[item.event]].filter(Boolean).join(" · ");
}
