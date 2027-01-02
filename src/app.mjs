import { initExchange } from "./exchange.mjs";
// Entry point: connects to the host, loads the workspace and wires the page's controls.
import { MAX_CLOCK_PERCENT, MIN_CLOCK_PERCENT, archiveActiveRoute, createLine, sailMasterRoute, savedRouteForPoint } from "./model.mjs";
import { connectHost } from "./host.mjs";
import { clamp } from "./format.mjs";
import { canvas, elements, showToast } from "./dom.mjs";
import { activeChart, changeOutsideHistory, clearSelection, commit, initState, input, persist, redo, replaceSelectionState, resetHistory, revealLayer, selectItem, selectedItem, selection, setSaveStatus, setViewLayer, undo, workspace } from "./state.mjs";
import { eventPoint, screenToWorld } from "./viewport.mjs";
import { drawChart, fitData, resizeCanvas, setOverlay } from "./render.mjs";
import { findHit } from "./hits.mjs";
import { initArt, cancelPendingArt } from "./art.mjs";
import { addLocation, deleteSelected, hideSelectedFromList, lockSelected, removeTrackJoin, showAllItemsOnChart, updateSavedRouteFromForm, updateSelectedFromForm } from "./edits.mjs";
import { beginResolution, drawToolPreview, extendSavedRoute, mode, pointerState, setMode, setSpacePressed, stopEdgePan, zoomAt } from "./interaction.mjs";
import { LAYER_CONTROLS, renderEverything, renderFeatureList, renderInspector, renderRouteSummary } from "./panels.mjs";
import { applyLayout, endPanelResize, movePanelResize, resizePanelFromKeyboard, startPanelResize, toggleHorizontalToolbar, togglePanel, toggleToolRail } from "./layout.mjs";
import { deleteChart, openAbout, openBoatLibrary, openChartDialog, openIslandLibrary, renderBoatLibrary, renderIslandLibrary, saveChartDialog, selectedBoatOwner, selectedIslandOwner } from "./dialogs.mjs";
import { exportActiveChart, exportLocationsCsv, exportWorkspace, importChartFile, importChartText, importTrackFile, importTrackText } from "./files.mjs";
import { initUpdates } from "./updates.mjs";
import { initLiveTrack } from "./live-track.mjs";
import { initTouch } from "./touch.mjs";
import { initHub } from "./hub.mjs";
import { initDevices } from "./devices.mjs";
import { initRemote } from "./remote.mjs";
import { initSettings, initTheme, stepInterfaceSize } from "./settings.mjs";
import { initDeadReckoning, reckonFrom } from "./dead-reckoning-panel.mjs";
import { initTrackSelection } from "./track-selection.mjs";
import { LOCATION_ICONS } from "./icons.mjs";
import { cloneChartAsStandalone } from "./model.mjs";
import { initNotes, openNote } from "./notes.mjs";
import { initEquipment } from "./equipment-panel.mjs";
import { initOverlay } from "./overlay.mjs";
import { initManageCharts } from "./manage-charts.mjs";
import { initCompare } from "./compare.mjs";
import { initShare } from "./share.mjs";
import { initTrackKey } from "./track-key.mjs";
import { initClimatePanel } from "./climate-panel.mjs";
import { initTutorial } from "./tutorial.mjs";
import "./menus.mjs";

const host = await connectHost();
initState(host, {
  everything: renderEverything,
  selection() {
    renderRouteSummary();
    renderInspector();
    renderFeatureList();
    drawChart();
  }
});
setOverlay(drawToolPreview);
initTheme();

// The macOS app names its own keys: Command for shortcuts, and Option to place freely.
if (host.platform === "mac") {
  for (const kbd of document.querySelectorAll("kbd:not([data-shortcut])")) {
    kbd.textContent = kbd.textContent.replace(/^Ctrl$/, "Option").replace("Ctrl Y", "⇧⌘Z").replace("Ctrl ", "⌘");
  }
  elements["zoom-reset"].firstChild.textContent = "Default text size ";
} else if (host.platform === "linux") {
  elements["zoom-reset"].firstChild.textContent = "Default text size ";
}

// Header, panels and dialogs
document.querySelectorAll(".tool").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));
document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
elements["chart-select"].addEventListener("change", (event) => {
  workspace.activeChartId = event.target.value;
  resetHistory();
  persist();
  renderEverything();
});
elements["new-chart"].addEventListener("click", () => openChartDialog("new"));
elements["chart-settings"].addEventListener("click", () => openChartDialog("edit"));
elements["chart-form"].addEventListener("submit", saveChartDialog);
elements["delete-chart"].addEventListener("click", deleteChart);
elements.help.addEventListener("click", () => elements["help-dialog"].showModal());
elements.about.addEventListener("click", openAbout);
for (const side of ["left", "right"]) {
  const resizer = elements[`${side}-panel-resizer`];
  elements[`toggle-${side}-panel`].addEventListener("click", () => togglePanel(side));
  elements[`show-${side}-panel`].addEventListener("click", () => togglePanel(side));
  resizer.addEventListener("pointerdown", (event) => startPanelResize(side, event));
  resizer.addEventListener("pointermove", movePanelResize);
  resizer.addEventListener("pointerup", endPanelResize);
  resizer.addEventListener("pointercancel", endPanelResize);
  resizer.addEventListener("keydown", (event) => resizePanelFromKeyboard(side, event));
}
elements.undo.addEventListener("click", undo);
elements.redo.addEventListener("click", redo);
elements["fit-chart"].addEventListener("click", fitData);

// Route
elements["save-route"].addEventListener("click", () => {
  if (!activeChart().route.length) return;
  let archived = null;
  commit((chart) => {
    archived = archiveActiveRoute(chart);
    clearSelection();
  });
  if (archived) showToast(`${archived.name} saved. Plot Route now starts a new route.`);
});
elements["clear-route"].addEventListener("click", () => {
  if (!activeChart().route.length) return;
  commit((chart) => { chart.route = []; clearSelection(); });
});
// The speed field has no min, so its arrows step from 0 in whole and half knots; 0.1 kn is still the lowest speed.
// The route the summary shows: a saved route while it or one of its waypoints is selected, else the active one.
elements["copy-sailmaster"].addEventListener("click", () => {
  const saved = selection?.kind === "saved-route" ? selectedItem()
    : selection?.kind === "saved-point" ? savedRouteForPoint(activeChart(), selection.id) : null;
  const points = saved?.points ?? activeChart().route;
  if (!points.length) return;
  // A plain browser may refuse the clipboard; the desktop apps always take it.
  Promise.resolve(host.copyText(sailMasterRoute(points))).then(
    () => showToast(`Copied ${points.length} waypoint${points.length === 1 ? "" : "s"}. Paste them into SailMaster's route box.`),
    () => showToast("The route could not be copied.", true)
  );
});
elements["route-circumnavigation"].addEventListener("change", (event) => {
  commit((chart) => {
    chart.circumnavigation = event.target.checked;
  });
});
elements["route-speed"].addEventListener("change", (event) => {
  const speed = event.target.valueAsNumber;
  if (!Number.isFinite(speed)) { renderRouteSummary(); return; }
  commit((chart) => { chart.speedKn = clamp(speed, 0.1, 30); }, { history: false });
  event.target.value = activeChart().speedKn;
});
// The game clock is one setting for the chart, shown in the route panel and the dead reckoning panel.
for (const id of ["route-clock", "dr-clock"]) {
  elements[id].addEventListener("change", (event) => {
    const percent = event.target.valueAsNumber;
    if (Number.isFinite(percent)) commit((chart) => { chart.clockPercent = clamp(percent, MIN_CLOCK_PERCENT, MAX_CLOCK_PERCENT); }, { history: false });
    event.target.value = activeChart().clockPercent;
  });
}

// Layers
for (const [elementId, key] of LAYER_CONTROLS) {
  elements[elementId].addEventListener("change", ({ target: { checked } }) => setViewLayer(key, checked));
}

// Inspectors
for (const kind of ["feature", "route", "search", "wind", "track", "note"]) {
  elements[`${kind}-form`].addEventListener("change", () => updateSelectedFromForm(kind));
  elements[`${kind}-form`].addEventListener("submit", (event) => event.preventDefault());
}
elements["open-note"].addEventListener("click", () => { if (selection?.kind === "note") openNote(selection.id); });
for (const id of ["delete-feature", "delete-route-point", "delete-saved-route", "delete-measure", "delete-search", "delete-wind", "delete-track", "delete-map-island", "delete-note"]) {
  elements[id].addEventListener("click", deleteSelected);
}
// The padlock follows the item whose inspector is shown, and applies to the whole selection.
for (const button of document.querySelectorAll("[data-lock]")) {
  button.addEventListener("click", () => lockSelected(button.getAttribute("aria-pressed") !== "true"));
}
elements["lock-selected"].addEventListener("click", () => lockSelected(true));
elements["unlock-selected"].addEventListener("click", () => lockSelected(false));
elements["saved-route-form"].addEventListener("change", updateSavedRouteFromForm);
elements["track-join"].addEventListener("click", removeTrackJoin);
elements["dr-form"].addEventListener("submit", (event) => event.preventDefault());
elements["dr-label"].addEventListener("change", (event) => {
  const position = selection?.kind === "dr" ? selectedItem() : null;
  if (position) commit(() => { position.label = event.target.value.trim(); });
});
elements["delete-dr"].addEventListener("click", deleteSelected);
elements["delete-fix"].addEventListener("click", deleteSelected);
elements["delete-leg"].addEventListener("click", deleteSelected);
elements["leg-form"].addEventListener("submit", (event) => event.preventDefault());
elements["leg-name"].addEventListener("change", (event) => {
  const leg = selection?.kind === "leg" ? selectedItem() : null;
  if (!leg) return;
  const name = event.target.value.trim();
  commit(() => {
    if (name) leg.name = name;
    else delete leg.name;
  });
});
elements["fix-show-label"].addEventListener("change", (event) => {
  const fix = selection?.kind === "fix" ? selectedItem() : null;
  if (!fix) return;
  commit(() => {
    if (event.target.checked) delete fix.showLabel;
    else fix.showLabel = false;
  });
});
elements["dr-reckon-from"].addEventListener("click", () => {
  const position = selection?.kind === "dr" ? selectedItem() : null;
  if (!position) return;
  reckonFrom(position);
  setMode("dr");
});
elements["line-form"].addEventListener("submit", (event) => event.preventDefault());
elements["measure-speed"].addEventListener("change", (event) => {
  const speed = event.target.valueAsNumber;
  if (Number.isFinite(speed)) {
    const measureSpeedKn = clamp(speed, 0.1, 30);
    commit((chart) => {
      changeOutsideHistory(chart, (target) => { target.measureSpeedKn = measureSpeedKn; });
    }, { history: false });
  }
  event.target.value = activeChart().measureSpeedKn;
});
elements["map-island-form"].addEventListener("submit", (event) => event.preventDefault());
elements["map-island-notes"].addEventListener("change", (event) => {
  const island = selection?.kind === "map-island" ? selectedItem() : null;
  if (island) commit(() => { island.notes = event.target.value.trim(); });
});
for (const id of ["line-name", "line-label"]) elements[id].addEventListener("change", () => {
  const line = selection?.kind === "line" ? selectedItem() : null;
  if (line) commit(() => {
    line.name = elements["line-name"].value.trim();
    line.showName = elements["line-label"].checked;
  });
});
elements["line-colour"].addEventListener("change", (event) => {
  const line = selection?.kind === "line" ? selectedItem() : null;
  // A line moved to a hidden colour shows that colour again, so it does not vanish while selected.
  if (line) commit((chart) => {
    line.color = event.target.value;
    revealLayer(chart, "line", line);
  });
});
// Keeping the measure line turns it into a chart line, so the next measurement no longer replaces it.
elements["keep-measure"].addEventListener("click", () => {
  const measure = selection?.kind === "measure" ? selectedItem() : null;
  if (!measure) return;
  commit((chart) => {
    const line = createLine(measure);
    chart.measures = chart.measures.filter((item) => item !== measure);
    chart.segments.push(line);
    revealLayer(chart, "line", line);
    replaceSelectionState("line", line.id);
  });
});
elements["saved-route-form"].addEventListener("submit", (event) => event.preventDefault());
elements["extend-saved-route"].addEventListener("click", () => {
  const route = selection?.kind === "saved-route" ? selectedItem() : null;
  if (route) extendSavedRoute(route);
});
elements["select-saved-route"].addEventListener("click", () => {
  const route = selection?.kind === "saved-point" ? savedRouteForPoint(activeChart(), selection.id) : null;
  if (route) selectItem("saved-route", route.id);
});
elements["search-mark"].addEventListener("click", () => beginResolution(selection));
elements["resolve-feature"].addEventListener("click", () => beginResolution(selection));

// Island and boat libraries
elements["choose-feature-island"].addEventListener("click", openIslandLibrary);
elements["choose-search-island"].addEventListener("click", openIslandLibrary);
elements["island-search"].addEventListener("input", renderIslandLibrary);
elements["island-region"].addEventListener("change", renderIslandLibrary);
elements["island-secrets"].addEventListener("change", renderIslandLibrary);
elements["remove-island"].addEventListener("click", () => {
  const owner = selectedIslandOwner();
  if (!owner) return;
  commit(() => {
    delete owner.islandId;
    owner.showIsland = false;
  });
  elements["island-dialog"].close();
});
elements["choose-feature-boat"].addEventListener("click", openBoatLibrary);
elements["choose-search-boat"].addEventListener("click", openBoatLibrary);
elements["boat-search"].addEventListener("input", renderBoatLibrary);
elements["boat-provider"].addEventListener("change", renderBoatLibrary);
elements["remove-boat"].addEventListener("click", () => {
  const owner = selectedBoatOwner();
  if (!owner?.boatIds) return;
  commit(() => {
    delete owner.boatIds;
  });
  elements["boat-dialog"].close();
});

// Chart items
elements["feature-search"].addEventListener("input", renderFeatureList);
elements["item-filter"].addEventListener("change", renderFeatureList);
elements["item-sort"].addEventListener("change", (event) => {
  workspace.settings.itemSort = event.target.value;
  persist();
  renderFeatureList();
});
elements["hide-from-list"].addEventListener("click", hideSelectedFromList);
elements["show-all-on-chart"].addEventListener("click", showAllItemsOnChart);

// Files
async function reportErrors(action, input) {
  try {
    await action();
  } catch (error) {
    showToast(error.message || "Could not import this file.", true);
  } finally {
    if (input) input.value = "";
  }
}
elements["import-track"].addEventListener("click", () => elements["track-file"].click());
elements["track-file"].addEventListener("change", (event) => reportErrors(() => importTrackFile(event.target.files[0]), event.target));
elements["paste-track"].addEventListener("click", () => {
  elements["paste-text"].value = "";
  elements["paste-dialog"].showModal();
});
elements["paste-form"].addEventListener("submit", (event) => {
  event.preventDefault();
  reportErrors(() => {
    importTrackText(elements["paste-text"].value);
    elements["paste-dialog"].close();
  });
});
elements["clear-track"].addEventListener("click", () => {
  // The navigator's fixes and track go with the track they were taken on.
  commit((chart) => { chart.track = []; chart.navigatorFixes = []; chart.navigatorTrack = []; });
  showToast("Track cleared. Undo brings it back.");
});
elements["import-json"].addEventListener("click", () => {
  if (host.importFilePicker) host.pickImportFile();
  else elements["json-file"].click();
});
host.on("import-choices", ({ files }) => {
  if (!Array.isArray(files) || !files.length) return host.pickImportFile({ pick: true });
  elements["import-list"].replaceChildren(...files.map((file, index) => {
    const name = String(file.name ?? "");
    const slot = /^scramble_(\d+)\.xml$/i.exec(name);
    const label = document.createElement("label");
    const input = Object.assign(document.createElement("input"), { type: "radio", name: "import-choice", value: String(file.id), checked: index === 0 });
    const title = Object.assign(document.createElement("strong"), { textContent: slot ? `Save slot ${slot[1]} (Scrambled Seas)` : name });
    const detail = Object.assign(document.createElement("span"), { textContent: [String(file.place ?? ""), formatImportAge(file.modified)].filter(Boolean).join(" · ") });
    label.append(input, title, detail);
    return label;
  }));
  if (!elements["import-dialog"].open) elements["import-dialog"].showModal();
});
elements["import-form"].addEventListener("submit", () => {
  const chosen = elements["import-list"].querySelector("input:checked");
  if (chosen) host.pickImportFile({ file: Number(chosen.value) });
});
elements["import-pick-file"].addEventListener("click", () => {
  elements["import-dialog"].close();
  host.pickImportFile({ pick: true });
});
host.on("import-file", ({ name, contents }) => {
  if (typeof contents !== "string") return;
  reportErrors(() => importChartText(contents, name));
});
elements["json-file"].addEventListener("change", (event) => reportErrors(() => importChartFile(event.target.files[0]), event.target));

function formatImportAge(modified) {
  const minutes = Math.round((Date.now() - Date.parse(modified)) / 60000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "updated just now";
  if (minutes < 60) return `updated ${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `updated ${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `updated ${Math.round(hours / 24)} days ago`;
}
initExchange();
elements["export-json"].addEventListener("click", exportActiveChart);
elements["export-csv"].addEventListener("click", exportLocationsCsv);
elements["export-all"].addEventListener("click", exportWorkspace);

// Chart canvas
// Mouse and pen go straight to the tools; fingers go through touch.mjs, which passes them on the same way.
initTouch();
initArt();
canvas.addEventListener("pointerleave", () => { if (!pointerState) stopEdgePan(); });
canvas.addEventListener("wheel", zoomAt, { passive: false });
canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  // Android sends this for a long press, which on a touch screen places without snapping instead.
  if (event.pointerType === "touch" || input.touch) return;
  if (cancelPendingArt()) return;
  if (workspace.settings.rightClickTool) return;
  if (mode !== "select") setMode("select");
});
canvas.addEventListener("dblclick", (event) => {
  // Not on touch screens, where tapping again steps through stacked items instead.
  if (mode !== "select" || input.touch) return;
  const screen = eventPoint(event);
  if (!findHit(screen.x, screen.y)) addLocation(screenToWorld(screen.x, screen.y));
});

// Keyboard shortcuts work whenever no text field has focus. Tool keys come from Settings.
const toolForKey = (key) => Object.entries(workspace.settings.shortcuts).find(([, assigned]) => assigned === key)?.[0];
window.addEventListener("keydown", (event) => {
  // Ctrl with + or - changes the interface size, and Ctrl+0 returns to the Windows text size.
  if ((event.ctrlKey || event.metaKey) && ["=", "+", "-", "0"].includes(event.key)) {
    event.preventDefault();
    stepInterfaceSize(event.key === "0" ? 0 : event.key === "-" ? -1 : 1);
    return;
  }
  const editing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (event.code === "Space" && !editing) { setSpacePressed(true); event.preventDefault(); }
  if (editing) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === "z") {
    event.preventDefault();
    if (event.shiftKey) redo(); else undo();
  } else if ((event.ctrlKey || event.metaKey) && key === "y") {
    event.preventDefault();
    redo();
  } else if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  } else if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    deleteSelected();
  } else if (toolForKey(key)) setMode(toolForKey(key));
  else if (key === "f") fitData();
  else if (key === "i") openIslandLibrary();
  else if (event.key === "Escape") { setMode("select"); selectItem(null, null); }
});
window.addEventListener("keyup", (event) => { if (event.code === "Space") setSpacePressed(false); });
window.addEventListener("blur", stopEdgePan);
window.addEventListener("resize", applyLayout);
let resizePending = 0;
new ResizeObserver(() => {
  if (resizePending) return;
  resizePending = requestAnimationFrame(() => {
    resizePending = 0;
    resizeCanvas();
  });
}).observe(canvas.parentElement);

// Host
host.on("saved", ({ ok, error }) => {
  setSaveStatus(ok);
  if (!ok) showToast(`Could not save: ${error}`, true);
});
elements["app-version"].textContent = host.version;
// The macOS Edit menu sends Undo and Redo here: to the text field being edited, or else to the chart.
host.on("edit-command", ({ command }) => {
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) document.execCommand(command);
  else if (command === "undo") undo();
  else if (command === "redo") redo();
});
if (host.desktop) {
  elements["pin-window"].hidden = false;
  elements["open-folder"].hidden = false;
  elements["storage-note"].textContent = `Charts save automatically to ${host.dataFolder}.`;
  elements["pin-window"].addEventListener("click", host.togglePin);
  elements["open-folder"].addEventListener("click", host.openFolder);
  if (host.logs) {
    elements["open-logs"].hidden = false;
    elements["open-logs"].addEventListener("click", host.openLogs);
  }
  host.on("pinned", ({ value }) => {
    elements["pin-window"].classList.toggle("active", value);
    showToast(value ? "Chartroom stays on top of other windows." : "Chartroom no longer stays on top.");
  });
}

applyLayout();
if (elements["toggle-tool-rail"] && elements["tool-rail"]) {
  const rail = elements["tool-rail"];
  let hoverTimer = null;
  let hoveredTool = null;
  const clearTimer = () => {
    if (hoverTimer !== null) { clearTimeout(hoverTimer); hoverTimer = null; }
  };
  const clearHover = () => {
    clearTimer();
    hoveredTool = null;
    rail.classList.remove("hover-expanded");
  };
  elements["toggle-tool-rail"].addEventListener("click", () => {
    clearHover();
    toggleToolRail();
  });
  elements["show-tool-rail"]?.addEventListener("click", () => {
    clearHover();
    toggleHorizontalToolbar();
  });
  rail.addEventListener("pointermove", (event) => {
    const pos = workspace.settings?.toolbarPosition || "left";
    if (event.pointerType === "touch" || workspace.layout.toolsExpanded || pos !== "left") return;
    if (rail.classList.contains("hover-expanded")) return;
    const tool = event.target.closest?.(".tool");
    if (!tool) {
      clearTimer();
      hoveredTool = null;
      return;
    }
    if (tool === hoveredTool) return;
    hoveredTool = tool;
    clearTimer();
    hoverTimer = setTimeout(() => {
      hoverTimer = null;
      if (!workspace.layout.toolsExpanded && hoveredTool) rail.classList.add("hover-expanded");
    }, 850);
  });
  rail.addEventListener("pointerleave", clearHover);
}
initEquipment();
initOverlay({ renderRoute: renderRouteSummary });
initManageCharts();
initCompare({ draw: drawChart, renderAll: renderEverything });
initShare({ draw: drawChart, renderAll: renderEverything });
initTrackKey();
initClimatePanel({ onDayChange: () => { renderInspector(); renderRouteSummary(); } });
renderEverything();
resizeCanvas();
initSettings();
initUpdates();
initLiveTrack();
initHub({ renderAll: renderEverything });
initDevices();
initRemote({ renderAll: renderEverything });
initDeadReckoning();
initNotes();
initTrackSelection();
initTutorial();
host.start?.();

elements["game-sync-copy"]?.addEventListener("click", () => {
  const copy = cloneChartAsStandalone(activeChart());
  if (!copy) return;
  workspace.charts.push(copy);
  workspace.activeChartId = copy.id;
  resetHistory();
  persist();
  renderEverything();
  showToast(`Created editable copy “${copy.name}”.`);
});

// What an encounter was. Encounters are placed with their own tool; plain locations have no icon.
elements["feature-icon"].replaceChildren(...Object.entries(LOCATION_ICONS).map(([id, { label }]) => new Option(label, id)));
