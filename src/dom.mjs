// The page's fixed elements, looked up once, and the shared toast.

export const elements = Object.fromEntries([
  "chart-canvas", "chart-select", "new-chart", "chart-settings", "save-status", "undo", "redo", "lock-selected", "unlock-selected", "toggle-left-panel", "toggle-right-panel", "show-left-panel", "show-right-panel", "show-key-overlay", "left-panel-resizer", "right-panel-resizer", "help", "tutorial", "tutorial-welcome", "tutorial-welcome-start", "tutorial-welcome-dismiss", "about", "open-settings", "check-updates", "release-notes", "text-menu", "zoom-in", "zoom-out", "zoom-reset", "update-bar", "update-bar-text", "update-bar-open", "update-bar-install", "update-bar-dismiss", "update-dialog", "update-dialog-title", "update-dialog-summary", "update-notes", "update-dialog-close", "update-install", "update-progress-dialog", "update-progress-title", "update-progress-status", "update-progress-bar", "update-progress-cancel", "about-dialog", "about-version", "about-license", "about-notices", "fit-chart", "app-version",
  "mode-hint", "active-tool-name", "tool-rail", "toggle-tool-rail", "show-tool-rail", "device-search-points",
  "layer-artwork", "layer-drawings", "layer-locations", "layer-location-islands", "layer-routes", "layer-distances", "layer-saved-routes", "layer-measure", "layer-red-lines", "layer-blue-lines", "layer-green-lines", "layer-areas", "layer-area-islands", "layer-searches", "layer-search-lines", "layer-search-islands", "layer-search-redundant", "layer-winds", "layer-grid", "layer-labels", "layer-boats", "layer-islands", "layer-track", "layer-track-lines", "layer-track-cv", "layer-track-voyage", "layer-track-voyage-automatic", "layer-track-voyage-manual", "layer-race", "plot-ports", "plot-landfalls", "plot-missions", "navigation-status", "choose-search-island", "search-island-status", "layer-vanilla", "layer-secrets", "layer-mod-bottleneck", "layer-mod-cape-mercy", "layer-mod-cape-mercy-ice", "layer-mod-huelva", "layer-mod-tamarack", "layer-mod-tartessian-isles", "layer-terra-incognita", "layer-trade-winds", "layer-expanded-winds",
  "import-track", "paste-track", "plot-track-position", "follow-track", "follow-track-cv", "import-json", "export-json", "export-csv", "export-all", "clear-track",
  "cursor-coordinates", "zoom-label", "hover-info", "route-summary", "route-summary-title", "route-actions", "route-distance", "route-speed", "route-clock", "route-clock-row", "route-eta", "route-wind", "route-circumnavigation", "route-circumnavigation-row", "save-route", "clear-route", "copy-sailmaster", "toast",
  "empty-inspector", "feature-inspector", "feature-kind", "feature-title", "feature-form", "feature-type", "feature-name", "feature-lat", "feature-lon", "feature-day", "feature-time", "feature-range-row", "feature-range", "feature-notes", "delete-feature",
  "feature-icon-row", "feature-icon", "feature-size-row", "feature-size", "note-size", "feature-show-name", "feature-selection-note", "feature-island-status", "choose-feature-island", "feature-boat-status", "choose-feature-boat", "feature-navigation", "resolve-feature",
  "route-inspector", "route-form", "route-point-kind", "route-name", "route-lat", "route-lon", "route-day", "route-time", "route-notes", "route-leg-detail", "route-leg-wind", "delete-route-point", "select-saved-route",
  "saved-route-inspector", "saved-route-form", "saved-route-name", "saved-route-visible", "saved-route-detail", "saved-route-wind", "extend-saved-route", "delete-saved-route",
  "measure-inspector", "measure-kind", "measure-detail", "measure-wind", "measure-speed", "line-form", "area-style", "area-color", "area-fill", "line-name", "line-details", "line-label", "line-colour-row", "line-colour", "keep-measure", "delete-measure",
  "search-inspector", "search-form", "search-label", "search-lat", "search-lon", "search-direction", "search-distance", "search-spread", "search-tolerance", "search-summary", "search-mark", "delete-search", "search-boat-status", "choose-search-boat",
  "map-island-inspector", "map-island-name", "map-island-detail", "map-island-form", "map-island-notes", "delete-map-island",
  "track-inspector", "track-form", "track-name", "track-lat", "track-lon", "track-day", "track-time", "track-wind", "delete-track", "track-when", "track-season", "track-reading", "track-source", "track-cards", "track-edit", "fix-inspector", "fix-navigator", "fix-title", "fix-reading", "fix-error", "fix-cards", "fix-show-label", "delete-fix", "track-selection", "track-connect-panel", "track-connect-detail", "track-connect", "fix-plot-panel", "fix-plot-detail", "fix-plot-start", "track-selection-detail", "track-route-tolerance", "track-to-route",
  "wind-inspector", "wind-form", "wind-label", "wind-lat", "wind-lon", "wind-direction", "wind-day", "wind-time", "delete-wind",
  "feature-count", "feature-search", "feature-list", "item-filter", "item-sort", "hide-from-list", "show-all-on-chart", "track-file", "json-file",
  "chart-dialog", "chart-form", "chart-dialog-title", "dialog-chart-name", "dialog-chart-seed", "dialog-chart-clock", "delete-chart", "help-dialog",
  "paste-dialog", "paste-form", "paste-text", "missing-dialog", "missing-form", "missing-text", "slot-dialog", "slot-form", "slot-list", "slot-pick-file", "import-dialog", "import-form", "import-list", "import-pick-file", "pin-window", "open-folder", "open-logs", "storage-note",
  "open-devices", "open-game-link", "devices-separator", "devices-dialog", "devices-form", "devices-enabled", "devices-error", "devices-pairing", "devices-qr", "devices-url", "devices-code", "devices-address-row", "devices-address", "devices-connect", "devices-list", "game-link-dialog", "game-link-form", "game-link-enabled", "game-link-status", "game-link-error", "conflict-dialog", "conflict-form", "conflict-text", "conflict-actions", "game-conflict-dialog", "game-conflict-form", "game-conflict-text", "game-sync-bar", "game-sync-dot", "game-sync-text", "game-sync-copy", "device-settings-dialog", "device-settings-form", "device-dim-unselected", "device-dim-opacity", "device-theme", "device-appearance", "device-icon-size", "device-share-view", "touch-menu", "touch-chart-select", "touch-undo", "touch-redo", "touch-items", "follow-chip", "tool-done", "sheet-size", "sheet-close",
  "island-dialog", "island-dialog-hint", "island-search", "island-region", "island-secrets", "island-list", "remove-island",
  "boat-dialog", "boat-dialog-hint", "boat-search", "boat-provider", "boat-list", "remove-boat",
  "layer-track-winds", "layer-track-key", "track-key", "track-key-heading", "show-track-key", "track-key-rows", "track-key-seasons", "layer-navigator-fixes", "layer-navigator-track", "layer-climate-winds", "climate-winds-panel", "climate-winds-heading", "show-climate-panel", "climate-winds-strongest", "climate-winds-colourblind", "climate-winds-ramp", "climate-winds-day", "climate-winds-label", "climate-winds-latest", "device-season-calendar", "device-fix-limit-enabled", "device-fix-limit", "layer-dead-reckoning",
  "dr-panel", "dr-plot-form", "dr-from-label", "dr-from-latest", "dr-course", "dr-speed", "dr-hours", "dr-percent", "dr-clock", "dr-day", "dr-time",
  "dr-inspector", "dr-form", "dr-label", "dr-detail", "dr-reckon-from", "delete-dr", "leg-inspector", "leg-navigator", "leg-form", "leg-name", "leg-detail", "delete-leg",
  "export-voyage", "compare-voyage", "voyage-file", "export-voyage-dialog", "export-voyage-form", "export-from", "export-to", "export-summary", "export-name", "export-note", "export-share", "export-world-row", "export-world-choice", "export-world-source-row", "export-world-source-label", "export-world-source", "export-world",
  "share-voyage", "enter-race", "publish-route-course", "browse-voyages", "export-title", "export-intro", "export-pick-from", "export-pick-to", "export-auto-find", "export-race-markers", "export-from-text", "export-to-text", "export-course-row", "export-course", "export-check", "export-submit",
  "course-dialog", "course-form", "course-summary", "course-name", "course-description", "course-order", "course-sort", "course-mods", "course-plugins-row", "course-plugins", "course-boats", "course-one-boat", "course-max-hull", "course-honour",
  "browse-dialog", "browse-status", "browse-world-row", "browse-world", "browse-world-summary", "browse-heatmap-row", "browse-heatmap", "browse-races-section", "browse-races", "browse-list", "browse-open-site",
  "compare-section", "compare-count", "compare-list", "compare-align", "compare-scrub-row", "compare-play", "compare-scrub", "compare-speed", "compare-speed-label", "compare-total", "compare-elapsed", "compare-point", "track-compare-start", "track-join",
  "manage-charts", "manage-dialog", "manage-list", "manage-new-folder", "manage-open", "manage-rename", "manage-move", "manage-up", "manage-down", "manage-delete", "manage-path",
  "layer-key-overlay", "key-overlay", "key-overlay-heading", "route-summary-heading", "show-route-panel", "key-overlay-rows",
  "equipment-panel", "equipment-state", "equipment-enabled", "equipment-summary", "equipment-hint", "equipment-items", "equipment-mod-groups", "equipment-mods-panel", "equipment-mods", "equipment-history-open", "equipment-history-dialog", "equipment-history", "rs-difficulty-dialog", "rs-difficulty-form", "rs-difficulty-list",
  "note-popout", "note-popout-title", "note-popout-close", "note-popout-type", "note-popout-types", "note-popout-text",
  "note-inspector", "note-kind", "note-form", "note-name", "note-lat", "note-lon", "note-day", "note-time", "note-recorded", "open-note", "delete-note"
].map((id) => [id, document.getElementById(id)]));

const inspectorHost = document.getElementById("inspector-host");

for (const id of ["art-inspector", "empty-inspector", "feature-inspector", "route-inspector", "saved-route-inspector", "measure-inspector", "search-inspector", "map-island-inspector", "track-inspector", "fix-inspector", "wind-inspector", "dr-inspector", "note-inspector"]) {
  inspectorHost.append(document.getElementById(id));
}

export const canvas = elements["chart-canvas"];

export const context = canvas.getContext("2d");

// Whether a panel owns a key press: the last thing clicked or focused is in it. Safari's engine, which the
// macOS app uses, doesn't focus buttons and checkboxes when they're clicked, so clicks count as well.
let lastTouched = null;
for (const type of ["pointerdown", "focusin"]) document.addEventListener(type, (event) => { lastTouched = event.target; }, true);

// A field being typed in is saved before a click anywhere else acts. The chart picks a new item on pointerdown,
// before the browser would blur the field, so its change would otherwise be saved to the newly picked item.
document.addEventListener("pointerdown", (event) => {
  const field = document.activeElement;
  if (field?.matches?.("input, textarea, select") && !field.contains(event.target)) field.blur();
}, true);
export function keysBelongTo(box) {
  return box.contains(lastTouched);
}

let toastTimer = null;

export function showToast(message, error = false) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", error);
  elements.toast.classList.add("visible");
  // Long messages stay up long enough to read: about a quarter of a second a word.
  const words = message.trim().split(/\s+/).length;
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("visible"), Math.max(3200, words * 260));
}
