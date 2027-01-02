// The desktop's side of the phone companion and Chartroom at Sea live sync. Phones and tablets on the
// player's network send their chart changes here through the host; Chartroom at Sea connects locally over
// loopback as a distinct "game" peer that owns only its opted-in parchments. Every change desktop saves goes
// out to connected devices (whole workspace) and to the game (only live game-owned charts).
import { CHART_FIELDS, ITEM_LISTS, SET_LISTS, applyOps, chartsDiffer, createChartShadow, createShadow, diffChart, diffWorkspace } from "./sync.mjs";
import { matchChartHidden, matchUnlisted, sanitizeChart, sanitizeGameRef, setChartHidden, setUnlisted } from "./model.mjs";
import { elements, showToast } from "./dom.mjs";
import { historyCopies, host, isReadOnly, liveGame, onPersist, persist, resetHistory, settleAfterOutsideChange, workspace } from "./state.mjs";
import { answerMissing, declineMissing, onMissingAsked } from "./live-track.mjs";

// What paired devices last received. Only kept while at least one is connected.
let shadow = null;
const connected = new Set();
let lastBroadcastChartId = null;
let gameSession = 0;
// Per-chart shadows for live Chartroom at Sea parchments (chartId -> chartShadow).
const gameShadows = new Map();
// Batches already applied, so one a device or game sends again after a lost answer isn't applied twice.
const applied = [];
const APPLIED_KEPT = 500;
// Queued save-divergence prompts when an opted-in parchment differs from desktop's cached copy.
const gameConflicts = [];
// The missing-positions question while it waits for an answer, asked on every device too.
let missingQuestion = null;
let renderAllFn = () => {};

export function initHub({ renderAll }) {
  renderAllFn = renderAll;
  if (!host.devices) return;
  onPersist(broadcast);
  onMissingAsked((text) => {
    missingQuestion = text;
    for (const deviceId of connected) host.syncSend(deviceId, { type: "missing", text });
  });
  host.on("device-joined", ({ deviceId }) => {
    // The others get anything not yet sent first, so the newcomer's copy and theirs match.
    if (connected.size) broadcast();
    else shadow = createShadow(workspace);
    connected.add(deviceId);
    host.syncSend(deviceId, { type: "workspace", workspace, version: host.version });
    host.syncSend(deviceId, { type: "game-live", chartIds: [...liveGame.chartIds] });
    if (workspace.settings.followDesktopChart !== false && workspace.activeChartId) {
      lastBroadcastChartId = workspace.activeChartId;
      host.syncSend(deviceId, { type: "desktop-active-chart", chartId: workspace.activeChartId });
    }
    if (missingQuestion) host.syncSend(deviceId, { type: "missing", text: missingQuestion });
  });
  host.on("device-left", ({ deviceId }) => {
    connected.delete(deviceId);
    if (!connected.size) shadow = null;
  });
  host.on("device-message", ({ deviceId, message }) => {
    if (!connected.has(deviceId)) return;
    if (message?.type === "missing-answer") return message.add === true ? answerMissing() : declineMissing();
    if (message?.type !== "ops" || !Array.isArray(message.ops)) return;
    const id = `${deviceId}:${message.batch}`;
    if (applied.includes(id)) return host.syncSend(deviceId, { type: "ack", batch: message.batch, conflicts: [] });
    // If any op targets a read-only game chart (Sailwind is closed), leave the batch unacknowledged so the
    // mobile device retains its offline edits until Sailwind reconnects and the chart becomes live again.
    const blockedByReadOnly = message.ops.some((op) => {
      const targetId = op?.chartId ?? op?.chart?.id;
      const chart = targetId ? workspace.charts.find((entry) => entry.id === targetId) : null;
      return Boolean(chart && isReadOnly(chart));
    });
    if (blockedByReadOnly) return;
    recordApplied(id);
    const allowedOps = message.ops;
    const opened = workspace.activeChartId;
    const { conflicts } = applyOps(workspace, allowedOps, { check: true, targets: historyCopies });
    // If a device removed an image asset that desktop kept for a duplicated or conflicting placement,
    // clear it from the shadow so the broadcast restores it on the device.
    if (shadow) {
      for (const op of allowedOps) {
        if (op?.op !== "remove" || op.list !== "imageAssets") continue;
        const chart = workspace.charts.find((entry) => entry.id === op.chartId);
        if (chart?.imageAssets.some((asset) => asset.id === op.id)) {
          shadow.charts.get(op.chartId)?.items.imageAssets.delete(op.id);
        }
      }
    }
    const now = new Date().toISOString();
    const changed = new Set(allowedOps.map((op) => op?.chartId ?? op?.chart?.id));
    for (const chart of workspace.charts) if (changed.has(chart.id)) chart.updatedAt = now;
    settleAfterOutsideChange(opened);
    persist();
    renderAll();
    // The answer comes after the changes it caused, so the device has them when it hears its batch arrived.
    host.syncSend(deviceId, { type: "ack", batch: message.batch, conflicts });
  });

  // --- Chartroom at Sea (loopback "game" peer) ---
  host.on("game-joined", () => {
    gameSession += 1;
    liveGame.connected = true;
    const assetIds = [];
    const seen = new Set();
    for (const chart of workspace.charts) {
      if (!chart.gameRef) continue;
      for (const asset of chart.imageAssets ?? []) {
        if (asset?.id && !seen.has(asset.id)) {
          seen.add(asset.id);
          assetIds.push(asset.id);
        }
      }
    }
    host.syncSend("game", { type: "game-known-assets", assetIds });
    renderAll();
  });

  host.on("game-left", () => {
    liveGame.connected = false;
    clearLiveGameCharts();
    renderAll();
  });

  host.on("game-message", ({ message }) => {
    if (!message || typeof message.type !== "string") return;
    if (message.type === "game-chart") handleGameChart(message);
    else if (message.type === "game-ops") handleGameOps(message);
    else if (message.type === "game-active-chart") handleGameActiveChart(message);
    else if (message.type === "game-chart-removed") {
      if (typeof message.chartId === "string") {
        liveGame.chartIds.delete(message.chartId);
        gameShadows.delete(message.chartId);
        sendGameLive();
        renderAll();
      }
    } else if (message.type === "game-save-unloaded") {
      clearLiveGameCharts();
      renderAll();
    }
  });

  if (elements["game-conflict-form"]) {
    elements["game-conflict-form"].addEventListener("submit", (event) => {
      resolveGameConflict(event.submitter?.value === "desktop" ? "desktop" : "game");
    });
  }
  if (elements["game-conflict-dialog"]) {
    elements["game-conflict-dialog"].addEventListener("cancel", (event) => event.preventDefault());
  }
}

function recordApplied(id) {
  applied.push(id);
  if (applied.length > APPLIED_KEPT) applied.shift();
}

function clearLiveGameCharts() {
  liveGame.chartIds.clear();
  gameShadows.clear();
  gameConflicts.length = 0;
  if (elements["game-conflict-dialog"]?.open) elements["game-conflict-dialog"].close();
  sendGameLive();
}

function sendGameLive() {
  const chartIds = [...liveGame.chartIds];
  for (const deviceId of connected) host.syncSend(deviceId, { type: "game-live", chartIds });
}

function hydrateAssets(rawChart) {
  if (!rawChart || !Array.isArray(rawChart.imageAssets)) return rawChart;
  const cached = new Map();
  for (const chart of workspace.charts) {
    for (const asset of chart.imageAssets ?? []) if (asset?.id && asset?.png) cached.set(asset.id, asset.png);
  }
  return {
    ...rawChart,
    imageAssets: rawChart.imageAssets.map((asset) => {
      if (asset && asset.id && !asset.png && cached.has(asset.id)) return { ...asset, png: cached.get(asset.id) };
      return asset;
    })
  };
}

// The save owns island positions, independently of the player's choice of chart edits.
// Older senders and unavailable offsets leave the last confirmed map alone.
function updateGameLayout(chart, ref) {
  if (!ref?.layout || JSON.stringify(chart.gameRef?.layout) === JSON.stringify(ref.layout)) return false;
  for (const copy of historyCopies(chart)) copy.gameRef = ref;
  // Keep the game shadow in step so broadcast() sends the layout to paired devices without echoing gameRef back to the game.
  const known = gameShadows.get(chart.id);
  if (known) known.fields.gameRef = JSON.stringify(ref);
  return true;
}

function handleGameChart(message) {
  const gameId = String(message.gameId ?? "").trim();
  const itemId = Number(message.itemId);
  if (!gameId || !Number.isInteger(itemId) || itemId <= 0) return;
  const chartId = `game:${gameId}:${itemId}`;
  const raw = hydrateAssets(message.chart ?? {});
  const gameRef = { gameId, itemId, layout: message.layout, ...(Number.isInteger(message.saveSlot) && message.saveSlot >= 0 ? { saveSlot: message.saveSlot } : {}) };
  const incoming = sanitizeChart({
    ...raw,
    id: chartId,
    name: raw.name || message.name || `Sea chart #${itemId}`,
    gameMiles: true,
    gameRef
  });
  if (!incoming) return;

  const existing = workspace.charts.find((entry) => entry.id === chartId);
  if (!existing) {
    workspace.charts.push(incoming);
    liveGame.chartIds.add(chartId);
    gameShadows.set(chartId, createChartShadow(incoming));
    if (workspace.settings.followGameChart !== false) {
      workspace.activeChartId = chartId;
      resetHistory();
    }
    sendGameLive();
    persist();
    renderAllFn();
    showToast(`Synced “${incoming.name}” from Chartroom at Sea.`);
    return;
  }

  const layoutChanged = updateGameLayout(existing, incoming.gameRef);
  // A Chartroom at Sea from before the navigator's track has none to compare.
  if (!raw.navigatorTrack) incoming.navigatorTrack = structuredClone(existing.navigatorTrack);
  // Legs recorded while desktop was closed, or too old to keep them, are only missing here.
  const legsAdded = !existing.navigatorTrack.length && incoming.navigatorTrack.length > 0;
  if (legsAdded) for (const copy of historyCopies(existing)) copy.navigatorTrack = structuredClone(incoming.navigatorTrack);

  // What the list or chart hides individually is never worth asking about: with nothing else different, the game's
  // copy stands, then this one's waiting changes. A conflict leaves the chart alone until the player chooses.
  const compared = structuredClone(existing);
  const listChanged = matchUnlisted(compared, incoming);
  const hiddenChanged = matchChartHidden(compared, incoming);
  if (!chartsDiffer(compared, incoming)) {
    for (const copy of historyCopies(existing)) {
      matchUnlisted(copy, incoming);
      matchChartHidden(copy, incoming);
    }
    liveGame.chartIds.add(chartId);
    gameShadows.set(chartId, createChartShadow(existing));
    sendGameLive();
    applyPendingUnlisted(existing);
    applyPendingChartHidden(existing);
    if (layoutChanged || listChanged || hiddenChanged || legsAdded) persist();
    renderAllFn();
    return;
  }

  if (layoutChanged || legsAdded) persist();

  const index = gameConflicts.findIndex((entry) => entry.chartId === chartId);
  const conflict = { chartId, existing, incoming };
  if (index >= 0) gameConflicts[index] = conflict;
  else gameConflicts.push(conflict);
  if (elements["game-conflict-dialog"] && !elements["game-conflict-dialog"].open) askNextGameConflict();
}

// List changes made while the game was closed, put over the game's copy. Saving then sends them to the game.
function applyPendingUnlisted(chart) {
  if (!chart.pendingUnlisted) return;
  for (const [key, unlisted] of Object.entries(chart.pendingUnlisted)) {
    const separator = key.indexOf(":");
    for (const copy of historyCopies(chart)) setUnlisted(copy, [{ kind: key.slice(0, separator), id: key.slice(separator + 1) }], unlisted);
  }
  delete chart.pendingUnlisted;
  persist();
}

// Individual chart-visibility changes made while the game was closed, put over the game's copy.
function applyPendingChartHidden(chart) {
  if (!chart.pendingChartHidden) return;
  for (const [key, hidden] of Object.entries(chart.pendingChartHidden)) {
    const separator = key.indexOf(":");
    for (const copy of historyCopies(chart)) setChartHidden(copy, [{ kind: key.slice(0, separator), id: key.slice(separator + 1) }], hidden);
  }
  delete chart.pendingChartHidden;
  persist();
}

function askNextGameConflict() {
  const conflict = gameConflicts[0];
  if (!conflict || !elements["game-conflict-dialog"]) return;
  elements["game-conflict-text"].textContent = `“${conflict.existing.name}” differs between Sailwind and desktop Chartroom. Which version would you like to sync?`;
  elements["game-conflict-dialog"].showModal();
}

function replaceChartContent(target, incoming) {
  for (const list of ITEM_LISTS) target[list] = structuredClone(incoming[list]);
  for (const list of Object.keys(SET_LISTS)) target[list] = structuredClone(incoming[list]);
  for (const key of CHART_FIELDS) {
    if (key === "folderId" || key === "gameRef") continue;
    target[key] = structuredClone(incoming[key]);
  }
  target.updatedAt = new Date().toISOString();
}

function serializeChartForGame(chart) {
  const { view, layers, pendingUnlisted, pendingChartHidden, ...rest } = chart;
  return JSON.parse(JSON.stringify(rest));
}

// A cached chart from before Game Link sent layouts may have its only offsets in the recording.
function preserveLegacyLayout(chart, nextRecording, nextScramble) {
  if (!chart?.gameRef || chart.gameRef.layout || nextRecording?.world?.kind === "vanilla" ||
      nextRecording?.islandOffsets?.length || nextScramble || !chart.recording?.islandOffsets?.length) return false;
  return updateGameLayout(chart, sanitizeGameRef({
    ...chart.gameRef,
    layout: { kind: "scrambled", islandOffsets: chart.recording.islandOffsets }
  }));
}

function resolveGameConflict(choice) {
  const conflict = gameConflicts.shift();
  if (!conflict) return;
  const { chartId, existing, incoming } = conflict;
  if (choice === "game") {
    preserveLegacyLayout(existing, incoming.recording, incoming.scramble);
    replaceChartContent(existing, incoming);
    liveGame.chartIds.add(chartId);
    gameShadows.set(chartId, createChartShadow(existing));
    if (workspace.activeChartId === chartId) resetHistory();
    sendGameLive();
    applyPendingUnlisted(existing);
    applyPendingChartHidden(existing);
    persist();
    renderAllFn();
  } else {
    liveGame.chartIds.add(chartId);
    gameShadows.set(chartId, createChartShadow(existing));
    host.syncSend("game", { type: "game-replace", chartId, chart: serializeChartForGame(existing) });
    sendGameLive();
    delete existing.pendingUnlisted;
    delete existing.pendingChartHidden;
    persist();
    renderAllFn();
  }
  if (gameConflicts.length) {
    queueMicrotask(() => {
      if (gameConflicts.length && elements["game-conflict-dialog"] && !elements["game-conflict-dialog"].open) {
        askNextGameConflict();
      }
    });
  }
}

function handleGameActiveChart(message) {
  if (workspace.settings.followGameChart === false) return;
  const chartId = message.chartId;
  if (typeof chartId !== "string" || !liveGame.chartIds.has(chartId)) return;
  if (!workspace.charts.some((entry) => entry.id === chartId)) return;
  if (workspace.activeChartId === chartId) return;
  workspace.activeChartId = chartId;
  resetHistory();
  persist();
  renderAllFn();
}

function handleGameOps(message) {
  const chartId = message.chartId;
  if (typeof chartId !== "string" || !Array.isArray(message.ops)) return;
  const pendingConflict = !liveGame.chartIds.has(chartId)
    ? gameConflicts.find((entry) => entry.chartId === chartId)
    : null;
  if (!liveGame.chartIds.has(chartId) && !pendingConflict) return;
  if (message.batch !== undefined) {
    const id = `game:${gameSession}:${message.batch}`;
    if (applied.includes(id)) return host.syncSend("game", { type: "game-ack", batch: message.batch });
    recordApplied(id);
  }
  let layoutChanged = false;
  if (message.layout) {
    const target = workspace.charts.find((entry) => entry.id === chartId);
    if (target) layoutChanged = updateGameLayout(target, sanitizeGameRef({ ...target.gameRef, layout: message.layout }));
  }
  const scopedOps = message.ops.filter((op) => op && op.chartId === chartId);
  if (pendingConflict) {
    applyOps({ charts: [pendingConflict.incoming], folders: [], settings: workspace.settings }, scopedOps, { check: false });
    if (layoutChanged) persist();
    if (message.batch !== undefined) host.syncSend("game", { type: "game-ack", batch: message.batch });
    return;
  }
  if (!scopedOps.length && !layoutChanged) {
    if (message.batch !== undefined) host.syncSend("game", { type: "game-ack", batch: message.batch });
    return;
  }
  const opened = workspace.activeChartId;
  if (scopedOps.length) {
    const chart = workspace.charts.find((entry) => entry.id === chartId);
    if (chart) {
      const recOp = scopedOps.filter((op) => op.op === "field" && op.key === "recording").at(-1);
      if (recOp) {
        const scrambleOp = scopedOps.filter((op) => op.op === "field" && op.key === "scramble").at(-1);
        if (preserveLegacyLayout(chart, recOp.value, scrambleOp ? scrambleOp.value : chart.scramble)) layoutChanged = true;
      }
    }
    applyOps(workspace, scopedOps, { check: false, targets: historyCopies });
    if (chart) {
      chart.updatedAt = new Date().toISOString();
      gameShadows.set(chartId, createChartShadow(chart));
    }
    settleAfterOutsideChange(opened);
  }
  persist();
  renderAllFn();
  if (message.batch !== undefined) host.syncSend("game", { type: "game-ack", batch: message.batch });
}

function broadcast() {
  if (shadow) {
    const ops = diffWorkspace(shadow, workspace);
    if (ops.length) host.syncBroadcast(ops);
  }
  if (connected.size && workspace.settings.followDesktopChart !== false && workspace.activeChartId && workspace.activeChartId !== lastBroadcastChartId) {
    lastBroadcastChartId = workspace.activeChartId;
    for (const deviceId of connected) host.syncSend(deviceId, { type: "desktop-active-chart", chartId: workspace.activeChartId });
  }
  for (const chartId of liveGame.chartIds) {
    const chart = workspace.charts.find((entry) => entry.id === chartId);
    const known = gameShadows.get(chartId);
    if (!chart || !known) continue;
    const ops = [];
    diffChart(known, chart, ops);
    if (ops.length) host.syncSend("game", { type: "game-ops", chartId, ops });
  }
}
