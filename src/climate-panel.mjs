// The Climate winds panel: shown over the chart with the Climate winds layer, with a slider through the year.
// The day it shows belongs to the chart; Latest recorded day goes back to following the recording. Its heading
// drags it, and where it sits is kept with the other settings.
import { elements } from "./dom.mjs";
import { activeChart, persist, viewLayers, workspace } from "./state.mjs";
import { registerPanel, showPanel } from "./overlay.mjs";
import { climateSettings } from "./climate-winds.mjs";
import { SEASON_LABELS, seasonAt } from "./seasons.mjs";
import { CLIMATE_WIND_COLOURS, climateWindsDay, drawChart } from "./render.mjs";

let panel = null;

export function initClimatePanel({ onDayChange } = {}) {
  // Its Winds button shows only while the Climate winds layer is on.
  panel = registerPanel({ box: elements["climate-winds-panel"], handle: elements["climate-winds-heading"], button: elements["show-climate-panel"],
    position: () => workspace.settings.climateWindsPanel, render: renderClimatePanel,
    available: () => viewLayers(activeChart()).climateWinds === true, buttonOnlyWhenAvailable: true });
  elements["climate-winds-day"].addEventListener("input", (event) => {
    const day = event.target.valueAsNumber;
    if (!Number.isInteger(day)) return;
    activeChart().climateDay = day;
    persist();
    renderClimatePanel();
    onDayChange?.();
    drawChart();
  });
  elements["climate-winds-colourblind"].addEventListener("change", (event) => {
    workspace.settings.climateWindsColourblind = event.target.checked;
    persist();
    renderClimatePanel();
    drawChart();
  });
  elements["climate-winds-latest"].addEventListener("click", () => {
    activeChart().climateDay = null;
    persist();
    renderClimatePanel();
    onDayChange?.();
    drawChart();
  });
}

export function renderClimatePanel() {
  const chart = activeChart();
  if (!showPanel(panel)) return;
  const { yearLength } = climateSettings(chart);
  const day = climateWindsDay(chart);
  // Realistic Skies' calendar has only a 92-day year, so a 365-day Climate year is labelled by Climate's own.
  const calendar = yearLength === 365 ? "climate" : workspace.settings.seasonCalendar;
  const { season, seasonDay, seasonLength } = seasonAt(day, calendar, yearLength);
  const slider = elements["climate-winds-day"];
  slider.max = String(yearLength - 1);
  slider.value = String(day);
  const off = chart.recording?.climate?.customWinds === false ? " · Climate's custom winds were off" : "";
  elements["climate-winds-label"].textContent = `Day ${day} · ${SEASON_LABELS[season]} ${seasonDay}/${seasonLength}${off}`;
  elements["climate-winds-latest"].disabled = !Number.isInteger(chart.climateDay);
  const colourblind = workspace.settings.climateWindsColourblind === true;
  elements["climate-winds-colourblind"].checked = colourblind;
  // The key's ramp is the arrows' own colours; ink when colourblind colours are on (styles.css).
  elements["climate-winds-ramp"].classList.toggle("colourblind", colourblind);
  elements["climate-winds-ramp"].style.backgroundImage = colourblind ? "" : `linear-gradient(to right, ${CLIMATE_WIND_COLOURS.join(", ")})`;
  elements["climate-winds-strongest"].textContent = "Strong";
  showPanel(panel);
}
