// Owns the workspace, the selection and undo history. Every chart edit goes through commit().
import { createWorkspace, followAnchors, isChartOnlyLayer, itemForRef, resolveViewLayers, revealLayer as revealChartLayer, sanitizeWorkspace, useGameClock } from "./model.mjs";
import { elements } from "./dom.mjs";

const UNDO_LIMIT = 60;

export let host = null;
// Whether Coordinate Viewer is being followed live, which decides the latest position (dead-reckoning.mjs).
export const live = { following: false };
// Which Chartroom at Sea charts are currently connected live over loopback (hub.mjs / remote.mjs).
export const liveGame = { connected: false, chartIds: new Set() };
// Whether the last pointer on the chart was a finger, which gets larger targets (hits.mjs) and labels above it.
export const input = { touch: false };

export function isReadOnly(chart = activeChart()) {
  return Boolean(chart?.gameRef && !liveGame.chartIds.has(chart.id));
}

export let workspace = null;
export let selection = null;
export let selectedKeys = new Set();
let undoStack = [];
let redoStack = [];

// State changes redraw through these, registered by app.mjs, so this module needs no rendering imports.
const views = { everything() {}, selection() {} };
// Told after every save, so the phone companion can send the change on (hub.mjs).
let persisted = () => {};

export function onPersist(callback) {
  persisted = callback;
}

export function initState(connectedHost, renderers) {
  host = connectedHost;
  workspace = host.workspace ? sanitizeWorkspace(host.workspace) : createWorkspace();
  Object.assign(views, renderers);
}

// Everything that measures miles works on the open chart, so its game clock sets the miles in a degree here.
export function activeChart() {
  const chart = workspace.charts.find((chart) => chart.id === workspace.activeChartId) ?? workspace.charts[0];
  useGameClock(chart?.clockPercent);
  return chart;
}

export function viewLayers(chart = activeChart()) {
  return resolveViewLayers(chart, workspace.settings);
}

export function revealLayer(chart, kind, item) {
  if (!workspace.settings.shareViewSettings || ["note", "art", "stroke"].includes(kind)) revealChartLayer(chart, kind, item);
}

// The top bar shows saving as a coloured dot only, with its state in the tooltip, so the buttons beside it
// don't shift every time the chart saves.
function showSaveStatus(state, label) {
  const status = elements["save-status"];
  status.classList.toggle("saving", state === "saving");
  status.classList.toggle("failed", state === "failed");
  status.title = label;
  status.setAttribute("aria-label", label);
}

export function persist() {
  showSaveStatus("saving", "Saving…");
  // The phone companion records the change first, so a full device store loses the copy, not the change.
  persisted();
  host.save(workspace);
}

export function setSaveStatus(ok) {
  showSaveStatus(ok ? "saved" : "failed", ok ? "Saved" : "Save failed");
}

// Snapshots copy everything but the track, which can hold tens of thousands of positions. Each
// snapshot keeps its own list of the same position objects instead. Only selected positions are ever
// changed in place, so before an edit each snapshot is given its own copy of those (protectSelected).
// Comparison voyages are read-only and change outside history, so snapshots share them too.
function snapshotChart() {
  const chart = activeChart();
  const { track, comparisons, imageAssets, strokes, ...rest } = chart;
  const snapshot = structuredClone(rest);
  // Embedded files and completed stroke coordinates never change in place.
  snapshot.imageAssets = imageAssets.slice();
  snapshot.strokes = strokes.map((s) => ({ ...s }));
  snapshot.track = track.slice();
  snapshot.comparisons = comparisons.slice();
  return snapshot;
}

// Gives every snapshot of the chart, the new one included, its own copy of each selected position,
// in one pass over each snapshot's list however many positions are selected.
function protectSelected(snapshots) {
  const chart = activeChart();
  const ids = new Set(selectedRefs().filter((ref) => ref.kind === "track").map((ref) => ref.id));
  if (!ids.size) return;
  const selected = new Set(chart.track.filter((point) => ids.has(point.id)));
  for (const snapshot of snapshots) {
    if (snapshot.id !== chart.id) continue;
    snapshot.track = snapshot.track.map((point) => selected.has(point) ? structuredClone(point) : point);
  }
}

export function pushUndo() {
  const snapshot = snapshotChart();
  protectSelected([...undoStack, ...redoStack, snapshot]);
  undoStack.push(snapshot);
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}

// History belongs to one chart, so switching, adding, deleting or importing charts starts it afresh.
export function resetHistory() {
  undoStack = [];
  redoStack = [];
  clearSelection();
  updateUndoButtons();
}

// Shows or hides a View layer: for every chart while View settings are shared (except the layers each chart
// keeps, such as its maps), otherwise for this chart. Not an edit, so it stays out of undo.
export function setViewLayer(key, shown) {
  if (workspace.settings.shareViewSettings && !isChartOnlyLayer(key)) {
    workspace.settings.sharedViewLayers[key] = shown;
  } else {
    changeOutsideHistory(activeChart(), (chart) => { chart.layers[key] = shown; });
  }
  persist();
  views.everything();
}

export function commit(mutator, { history = true, render = true } = {}) {
  if (isReadOnly(activeChart())) return;
  if (history) pushUndo();
  try {
    mutator(activeChart());
  } catch (error) {
    if (history) {
      undoStack.pop();
      updateUndoButtons();
    }
    throw error;
  }
  followAnchors(activeChart());
  activeChart().updatedAt = new Date().toISOString();
  persist();
  if (render) views.everything();
}

// Adds items that are not an edit, such as live positions. They join every snapshot of the chart as
// well, so undoing or redoing an edit never takes them away.
export function appendOutsideHistory(chart, key, items) {
  for (const item of items) chart[key].push(item);
  for (const snapshot of [...undoStack, ...redoStack]) {
    if (snapshot.id !== chart.id) continue;
    const copies = key === "track" ? items : structuredClone(items);
    for (const item of copies) snapshot[key].push(item);
  }
}

// The chart and each of its undo snapshots, for a change that undo must neither revert nor bring back.
export function historyCopies(chart) {
  return [chart, ...[...undoStack, ...redoStack].filter((snapshot) => snapshot.id === chart.id)];
}

// Makes a change to the chart and to each of its undo snapshots, so undo neither reverts nor brings it back.
export function changeOutsideHistory(chart, change) {
  for (const target of historyCopies(chart)) change(target);
}

// Puts items in before another, in the chart and its undo history, as appendOutsideHistory adds them.
export function insertOutsideHistory(chart, key, before, items) {
  for (const list of [chart[key], ...[...undoStack, ...redoStack].filter((snapshot) => snapshot.id === chart.id).map((snapshot) => snapshot[key])]) {
    const index = list.indexOf(before);
    list.splice(index < 0 ? list.length : index, 0, ...items);
  }
}

export const undo = () => { if (!isReadOnly(activeChart())) restoreFrom(undoStack, redoStack); };
export const redo = () => { if (!isReadOnly(activeChart())) restoreFrom(redoStack, undoStack); };

function restoreFrom(stack, destination) {
  if (!stack.length) return;
  destination.push(snapshotChart());
  const restored = stack.pop();
  const index = workspace.charts.findIndex((chart) => chart.id === workspace.activeChartId);
  workspace.charts[index] = restored;
  clearSelection();
  persist();
  views.everything();
}

// After charts change from elsewhere (the phone companion): history starts afresh if the open chart went,
// and a selection whose item went is dropped.
export function settleAfterOutsideChange(openedChartId) {
  if (workspace.activeChartId !== openedChartId) resetHistory();
  else if (selection && !selectedItem()) clearSelection();
}

export function updateUndoButtons() {
  elements.undo.disabled = undoStack.length === 0;
  elements.redo.disabled = redoStack.length === 0;
}

export function selectionKey(kind, id) {
  return `${kind}:${id}`;
}

export function selectedRefs() {
  return [...selectedKeys].map((key) => {
    const separator = key.indexOf(":");
    return { kind: key.slice(0, separator), id: key.slice(separator + 1) };
  });
}

export function clearSelection() {
  selection = null;
  selectedKeys.clear();
}

export function expandDrawingSelection() {
  const strokes = activeChart().strokes;
  const groups = new Set(strokes.filter(s => s.groupId && selectedKeys.has(selectionKey("stroke", s.id))).map(s => s.groupId));
  for (const s of strokes) if (groups.has(s.groupId)) selectedKeys.add(selectionKey("stroke", s.id));
}

export function replaceSelectionState(kind, id) {
  if (!kind || !id) return clearSelection();
  selection = { kind, id };
  selectedKeys = new Set([selectionKey(kind, id)]);
  if (kind === "stroke") expandDrawingSelection();
}

// Makes an already selected item the primary one, whose inspector is shown, without changing the set.
export function setPrimarySelection(ref) {
  if (ref && selectedKeys.has(selectionKey(ref.kind, ref.id))) selection = { kind: ref.kind, id: ref.id };
}

export function selectItem(kind, id, { additive = false } = {}) {
  if (!kind || !id) {
    clearSelection();
  } else {
    const key = selectionKey(kind, id);
    if (additive) {
      if (selectedKeys.has(key)) {
        selectedKeys.delete(key);
        const group = kind === "stroke" && activeChart().strokes.find(s => s.id === id)?.groupId;
        if (group) for (const s of activeChart().strokes) if (s.groupId === group) selectedKeys.delete(selectionKey("stroke",s.id));
        if (!selectedKeys.has(selectionKey(selection?.kind, selection?.id))) {
          const replacement = selectedRefs().at(-1);
          selection = replacement ?? null;
        }
      } else {
        selectedKeys.add(key);
        selection = { kind, id };
      }
    } else {
      replaceSelectionState(kind, id);
    }
  }
  refreshSelection();
}

export function selectItems(refs, primary) {
  selectedKeys = new Set(refs.map((ref) => selectionKey(ref.kind, ref.id)));
  selection = { kind: primary.kind, id: primary.id };
  refreshSelection();
}

// Redraws the inspector, list and chart after a selection change or a rejected edit.
export function refreshSelection() {
  expandDrawingSelection();
  views.selection();
}

export function selectedItem() {
  return itemForRef(activeChart(), selection);
}

export function isSelected(kind, id) {
  return selectedKeys.has(selectionKey(kind, id));
}
