// The track key: a small panel over the chart explaining each mark a recorded track can show, drawn in the
// chart's own colours. The Key button beside Tools and Items, or View > Track key, shows and hides it, and its
// heading drags it; both are remembered with the other settings.
import { elements } from "./dom.mjs";
import { activeChart, setViewLayer, viewLayers, workspace } from "./state.mjs";
import { SEASONS, SEASON_LABELS } from "./seasons.mjs";
import { registerPanel, showPanel } from "./overlay.mjs";

const svg = (body) => `<svg viewBox="0 0 40 14" width="40" height="14" aria-hidden="true" focusable="false">${body}</svg>`;
const pole = `<path d="M17 13V1" stroke="var(--map-ink)" stroke-width="1.4"/>`;
// The same shapes as the chart's race flags: plain, pennant and chequered.
const FLAGS = Object.freeze({
  start: svg(`${pole}<rect x="17" y="1" width="9" height="6" fill="var(--map-line-green)"/>`),
  checkpoint: svg(`${pole}<path d="M17 1l9 3-9 3z" fill="var(--map-accent)"/>`),
  finish: svg(`${pole}<rect x="17" y="1" width="9" height="6" fill="var(--map-line-red)"/><path d="M20 1h3v3h-3zM17 4h3v3h-3zM23 4h3v3h-3z" fill="var(--map-paper-b)"/>`)
});

// Each row: a sample drawn like the chart draws it, and what it means.
const ROWS = Object.freeze([
  [svg(`<path d="M2 7h36" stroke="var(--map-track)" stroke-width="1.6" stroke-dasharray="3 5"/>`), "Your recorded track"],
  [svg(`<circle cx="20" cy="7" r="2.8" fill="var(--map-track)"/>`), "A recorded position by day"],
  [svg(`<circle cx="20" cy="7" r="2.2" fill="var(--map-paper-a)" stroke="var(--map-night)" stroke-width="1.4"/>`), "A recorded position at night"],
  [svg(`<defs><linearGradient id="key-season-wind"><stop offset="0" stop-color="var(--map-season-winter)"/><stop offset=".35" stop-color="var(--map-season-spring)"/><stop offset=".65" stop-color="var(--map-season-summer)"/><stop offset="1" stop-color="var(--map-season-autumn)"/></linearGradient></defs><path d="M5 7h27" stroke="url(#key-season-wind)" stroke-width="1.8" stroke-linecap="round"/><path d="M36 7l-9-5 3 5-3 5z" fill="var(--map-season-autumn)"/>`), "Wind direction, coloured by the time of year"],
  [svg(`<rect x="3" y="3" width="34" height="8" fill="var(--map-bearing)" fill-opacity=".14" stroke="var(--map-bearing)" stroke-width="1.2"/>`), "Navigator fix and how far off it could be"],
  [svg(`<path d="M2 7h36" stroke="var(--map-track)" stroke-width="1.6" stroke-dasharray="3 5"/><circle cx="20" cy="7" r="2.2" fill="var(--map-track)"/><circle cx="20" cy="7" r="5" fill="none" stroke="var(--map-track)" stroke-width="1.3"/>`), "Manually connected track"],
  [FLAGS.start, "Race start"],
  [FLAGS.checkpoint, "Race checkpoint"],
  [FLAGS.finish, "Race finish"]
]);

let panel = null;

export function initTrackKey() {
  panel = registerPanel({ box: elements["track-key"], handle: elements["track-key-heading"], button: elements["show-track-key"],
    position: () => workspace.settings.trackKeyPanel, render: renderTrackKey,
    isShown: () => workspace.settings.trackKey === true, setShown: (shown) => { workspace.settings.trackKey = shown; } });
  elements["layer-track-key"].addEventListener("change", (event) => panel.toggle(event.target.checked));
  elements["track-key-rows"].innerHTML = ROWS.map(([sample, meaning]) => `<tr><td>${sample}</td><td></td></tr>`).join("");
  // Meanings go in as text, so nothing in them is read as markup.
  [...elements["track-key-rows"].querySelectorAll("td:last-child")].forEach((cell, index) => { cell.textContent = ROWS[index][1]; });
  // Recorded wind by season: untick one to hide its wind.
  elements["track-key-seasons"].replaceChildren(...SEASONS.map((season) => {
    const label = document.createElement("label");
    label.className = "season-toggle";
    label.innerHTML = `<input type="checkbox"><span class="season-swatch season-${season}"></span><span></span>`;
    label.lastElementChild.textContent = SEASON_LABELS[season];
    label.firstElementChild.addEventListener("change", (event) => setViewLayer(SEASON_LAYER[season], event.target.checked));
    return label;
  }));
}

const SEASON_LAYER = Object.freeze({ winter: "windWinter", spring: "windSpring", summer: "windSummer", autumn: "windAutumn" });

export function renderTrackKey() {
  elements["layer-track-key"].checked = panel.isShown();
  showPanel(panel);
  const layers = viewLayers(activeChart());
  SEASONS.forEach((season, index) => { elements["track-key-seasons"].children[index].firstElementChild.checked = layers[SEASON_LAYER[season]] !== false; });
}
