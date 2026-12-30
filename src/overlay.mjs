// The Voyage Recorder hotkeys overlay: a small panel over the chart listing Voyage Recorder's keys, for reference
// while sailing. It never sends keys to the game. Drag it by its heading; the Hotkeys button shows and hides it. The keys come from the latest
// recording Chartroom read, so a key changed in Voyage Recorder's config shows here once Chartroom reads the
// next line; before any recording it shows Voyage Recorder's default keys.
import { canvas, elements } from "./dom.mjs";
import { persist, workspace } from "./state.mjs";

const RECORDER_ROWS = Object.freeze([
  { name: "record", action: "Record on or off", fallback: "J" },
  { name: "location", action: "Record your location", fallback: "V" },
  { name: "marker", action: "Marks and notes", fallback: "V + LeftShift" }
]);
const floatingPanels = [];

// BepInEx writes a shortcut as its key, then its modifiers: "V + LeftShift". Shown the usual way: "Shift + V".
const MODIFIER_NAMES = Object.freeze({ LeftShift: "Shift", RightShift: "Shift", LeftControl: "Ctrl", RightControl: "Ctrl", LeftAlt: "Alt", RightAlt: "Alt", LeftCommand: "Cmd", RightCommand: "Cmd" });

export function keyLabel(text) {
  const parts = String(text).split(" + ").map((part) => part.trim()).filter(Boolean);
  const modifiers = parts.filter((part) => part in MODIFIER_NAMES).map((part) => MODIFIER_NAMES[part]);
  const keys = parts.filter((part) => !(part in MODIFIER_NAMES)).map((part) => part.replace(/^Alpha(\d)$/, "$1"));
  return [...modifiers, ...keys].join(" + ");
}

function horizontalToolbarBounds(stage) {
  const rail = elements["tool-rail"];
  if (!rail || document.body.classList.contains("phone") || document.body.classList.contains("tablet")) return null;
  if (document.body.classList.contains("toolbar-hidden")) return null;
  const edge = document.body.classList.contains("toolbar-top") ? "top"
    : document.body.classList.contains("toolbar-bottom") ? "bottom" : null;
  if (!edge) return null;
  const rect = rail.getBoundingClientRect();
  if (rect.height <= 0 || rect.width <= 0) return null;
  return {
    edge,
    left: Math.max(0, rect.left - stage.left),
    right: Math.max(0, rect.right - stage.left),
    height: Math.ceil(rect.height)
  };
}

// A panel over the chart that its heading drags around. Where it sits is kept in settings as fractions of the
// chart's free width and height, so it stays in the same corner when the window changes size.
export function makeFloating(box, handle, position) {
  floatingPanels.push({ box, position });
  let drag = null;
  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("button, input, select, label")) return;
    const bounds = box.getBoundingClientRect();
    drag = { pointerId: event.pointerId, dx: event.clientX - bounds.left, dy: event.clientY - bounds.top };
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    const stage = canvas.getBoundingClientRect();
    const bounds = box.getBoundingClientRect();
    const where = position();
    where.x = clamp01((event.clientX - drag.dx - stage.left) / Math.max(1, stage.width - bounds.width));
    where.y = clamp01((event.clientY - drag.dy - stage.top) / Math.max(1, stage.height - bounds.height));
    placeFloating(box, where);
  });
  const finish = (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    drag = null;
    persist();
  };
  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
  if (!box.querySelector(":scope > .floating-edge")) {
    const dirs = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
    let resize = null;
    const onMove = (event) => {
      if (resize?.pointerId !== event.pointerId) return;
      const stage = canvas.getBoundingClientRect();
      const dx = event.clientX - resize.startX;
      const dy = event.clientY - resize.startY;
      const minW = 190;
      const maxW = Math.max(minW, Math.min(560, stage.width - 16));
      const minH = resize.minHeight;
      const maxH = Math.max(minH, Math.min(720, stage.height - 16));
      let left = resize.left;
      let top = resize.top;
      let width = resize.width;
      let height = resize.height;
      const { dir } = resize;
      if (dir.includes("e")) width = Math.max(minW, Math.min(maxW, resize.width + dx));
      if (dir.includes("w")) {
        const nextW = Math.max(minW, Math.min(maxW, resize.width - dx));
        left = resize.left + (resize.width - nextW);
        width = nextW;
      }
      if (dir.includes("s")) height = Math.max(minH, Math.min(maxH, resize.height + dy));
      if (dir.includes("n")) {
        const nextH = Math.max(minH, Math.min(maxH, resize.height - dy));
        top = resize.top + (resize.height - nextH);
        height = nextH;
      }
      const where = position();
      if (dir.includes("e") || dir.includes("w")) where.width = Math.round(width);
      if (dir.includes("n") || dir.includes("s")) where.height = Math.round(height);
      const effW = where.width ?? resize.width;
      const effH = where.height ?? resize.height;
      where.x = clamp01((left - stage.left) / Math.max(1, stage.width - effW));
      where.y = clamp01((top - stage.top) / Math.max(1, stage.height - effH));
      placeFloating(box, where);
    };
    const onEnd = (event) => {
      if (resize?.pointerId !== event.pointerId) return;
      resize = null;
      persist();
    };
    for (const dir of dirs) {
      const edge = document.createElement("div");
      edge.className = `floating-edge floating-edge-${dir}`;
      edge.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = box.getBoundingClientRect();
        const prevMinH = box.style.minHeight;
        box.style.minHeight = "";
        const naturalH = Math.ceil(box.scrollHeight);
        box.style.minHeight = prevMinH;
        resize = { pointerId: event.pointerId, dir, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height, minHeight: Math.max(110, naturalH) };
        edge.setPointerCapture(event.pointerId);
      });
      edge.addEventListener("pointermove", onMove);
      edge.addEventListener("pointerup", onEnd);
      edge.addEventListener("pointercancel", onEnd);
      box.append(edge);
    }
  }
  window.addEventListener("resize", () => placeFloating(box, position()));
}

// Every panel over the chart follows the same rules. A top-bar button shows and hides it and is pressed while
// it's shown; its heading drags it; whether it's shown and where it sits are kept in settings. A panel can be
// unavailable when it has nothing to show (the route panel without a route, Climate winds with their layer off);
// it then stays hidden, and a panel that belongs to a layer hides its button too. Renderers call showPanel.
export function registerPanel({ box, handle, button, position, render, isShown = () => position().shown !== false,
  setShown = (shown) => { position().shown = shown; }, available = () => true, buttonOnlyWhenAvailable = false }) {
  makeFloating(box, handle, position);
  const panel = { box, button, position, isShown, setShown, available, buttonOnlyWhenAvailable };
  panel.toggle = (shown = !isShown()) => {
    setShown(shown);
    persist();
    render();
  };
  button.addEventListener("click", () => panel.toggle());
  return panel;
}

// Shows or hides a registered panel by the shared rules, and says whether it's showing.
export function showPanel(panel, available = panel.available()) {
  const shown = panel.isShown();
  panel.button.setAttribute("aria-pressed", String(shown));
  if (panel.buttonOnlyWhenAvailable) panel.button.hidden = !available;
  panel.box.hidden = !shown || !available;
  placeFloating(panel.box, panel.position());
  return !panel.box.hidden;
}

// A sidebar changes the chart's width without resizing the window, so panels are placed again the same way.
export function placeFloatingPanels() {
  for (const { box, position } of floatingPanels) placeFloating(box, position());
}

export function placeFloating(box, { x, y, width, height }) {
  if (box.hidden) return;
  box.style.width = Number.isFinite(width) && width >= 190 ? `${width}px` : "";
  box.style.minHeight = Number.isFinite(height) && height >= 110 ? `${height}px` : "";
  box.style.height = "";
  const stage = canvas.getBoundingClientRect();
  const leftPx = Math.round(x * Math.max(0, stage.width - box.offsetWidth));
  let topPx = Math.round(y * Math.max(0, stage.height - box.offsetHeight));
  const bar = horizontalToolbarBounds(stage);
  if (bar && leftPx < bar.right + 6 && leftPx + box.offsetWidth > bar.left - 6) {
    if (bar.edge === "top") topPx = Math.max(topPx, bar.height + 6);
    else topPx = Math.min(topPx, Math.max(0, Math.round(stage.height - bar.height - 6 - box.offsetHeight)));
  }
  box.style.left = `${leftPx}px`;
  box.style.top = `${topPx}px`;
}

// renderRoute redraws the route panel, which the panels module fills in; this module only moves it.
let hotkeysPanel = null;
export let routePanel = null;

export function initOverlay({ renderRoute }) {
  hotkeysPanel = registerPanel({ box: elements["key-overlay"], handle: elements["key-overlay-heading"], button: elements["show-key-overlay"],
    position: () => workspace.settings.overlay, render: renderOverlay });
  elements["layer-key-overlay"].addEventListener("change", (event) => hotkeysPanel.toggle(event.target.checked));
  routePanel = registerPanel({ box: elements["route-summary"], handle: elements["route-summary-heading"], button: elements["show-route-panel"],
    position: () => workspace.settings.routePanel, render: renderRoute });
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

export function renderOverlay() {
  elements["layer-key-overlay"].checked = hotkeysPanel.isShown();
  if (!showPanel(hotkeysPanel)) return;
  const keys = workspace.settings.recorderKeys;
  elements["key-overlay-rows"].replaceChildren(...RECORDER_ROWS.map(({ name, action, fallback }) => {
    const row = document.createElement("tr");
    row.append(Object.assign(document.createElement("td"), { textContent: action }), Object.assign(document.createElement("td"), { className: "key", textContent: keyLabel(keys?.[name] ?? fallback) }));
    return row;
  }));
  placeFloating(elements["key-overlay"], workspace.settings.overlay);
}
