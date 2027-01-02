// App settings live in the workspace and are saved with the charts. The desktop host shows them in a
// native Settings window and sends back what the player applies; this module checks and applies them.
import { APPEARANCE_IDS, CHART_TOOLS, RIGHT_CLICK_TOOLS, RIGHT_CLICK_TOOL_IDS, TOOLBAR_POSITIONS, TOOLBAR_POSITION_IDS, SEARCH_POINT_CHOICES, INTERFACE_SIZES, PAPER_TEXTURE_IDS, THEME_IDS, sanitizeCustomColors, setShareViewSettings, validateShortcuts, ICON_SIZES, ICON_SIZE_CHOICES } from "./model.mjs";
import { APPEARANCES, COLOR_SLOTS, PAPER_TEXTURES, THEMES, applyTheme, isDark, onSheetLoaded, onSystemAppearanceChange, readThemeDefaults } from "./theme.mjs";
import { drawChart } from "./render.mjs";
import { elements, showToast } from "./dom.mjs";
import { host, persist, workspace } from "./state.mjs";
import { renderEverything } from "./panels.mjs";
import { applyLayout } from "./layout.mjs";
import { placeFloatingPanels } from "./overlay.mjs";
import { renderBoatLibrary, renderIslandLibrary } from "./dialogs.mjs";
import { SEASON_CALENDARS, SEASON_CALENDAR_IDS } from "./seasons.mjs";

// The theme must be in place before the first render, so app.mjs calls this before drawing.
export function initTheme() {
  onSheetLoaded(drawChart);
  applyAppearance();
  onSystemAppearanceChange(() => {
    if (workspace.settings.appearance !== "system") return;
    applyAppearance();
    renderEverything();
  });
}

function applyAppearance() {
  host.setAppearance(applyTheme(workspace.settings), workspace.settings.appearance === "system");
  if (elements["island-dialog"].open) renderIslandLibrary();
  if (elements["boat-dialog"].open) renderBoatLibrary();
}

export function initSettings() {
  applyInterfaceSize();
  if (host.device) initDeviceSettings();
  if (!host.desktop) return;
  for (const id of ["open-settings", "text-menu"]) elements[id].hidden = false;
  elements["open-settings"].addEventListener("click", openSettings);
  elements["zoom-in"].addEventListener("click", () => stepInterfaceSize(1));
  elements["zoom-out"].addEventListener("click", () => stepInterfaceSize(-1));
  elements["zoom-reset"].addEventListener("click", () => stepInterfaceSize(0));
  host.on("settings-changed", ({ settings }) => applySettings(settings));
  // The macOS app menu has its own Settings item.
  host.on("show-settings", openSettings);
}

function openSettings() {
  const { shortcuts, checkForUpdates, searchPoints, clearReachedAreas, navigatorFixLimitEnabled, navigatorFixLimit, interfaceSize, theme, appearance, paperTexture, sharpCorners, customColors, iconSize, shareViewSettings, followGameChart, followDesktopChart, seasonCalendar, rightClickTool, toolbarPosition, routeShowSailMaster, routeShowGameClock, routeShowCircumnavigation, dimUnselectedSameType, dimUnselectedOpacity } = workspace.settings;
  const tools = CHART_TOOLS.map(({ mode, label }) => ({ mode, label, key: shortcuts[mode] }));
  host.openSettings({ tools, checkForUpdates, searchPoints, clearReachedAreas, navigatorFixLimitEnabled, navigatorFixLimit, interfaceSize, theme, appearance, paperTexture, sharpCorners, customColors, iconSize, shareViewSettings, followGameChart, followDesktopChart, seasonCalendar, rightClickTool, rightClickTools: RIGHT_CLICK_TOOLS, toolbarPosition, toolbarPositions: TOOLBAR_POSITIONS, routeShowSailMaster, routeShowGameClock, routeShowCircumnavigation, dimUnselectedSameType, dimUnselectedOpacity, iconSizes: ICON_SIZE_CHOICES, themes: THEMES, appearances: appearanceChoices(), paperTextures: PAPER_TEXTURES, colorSlots: COLOR_SLOTS, themeDefaults: readThemeDefaults(), seasonCalendars: SEASON_CALENDARS, dark: isDark() },
    CHART_TOOLS.map(({ mode, label, key }) => ({ mode, label, key })));
}

// The system choice is named for the system the app runs on.
function appearanceChoices() {
  const systemLabel = host.platform === "mac" ? "Match macOS" : host.platform === "linux" ? "Match system" : null;
  return systemLabel ? APPEARANCES.map((choice) => choice.id === "system" ? { ...choice, label: systemLabel } : choice) : APPEARANCES;
}

function applySettings({ shortcuts, checkForUpdates, searchPoints, clearReachedAreas, navigatorFixLimitEnabled, navigatorFixLimit, interfaceSize, theme, appearance, paperTexture, sharpCorners, customColors, iconSize, shareViewSettings, followGameChart, followDesktopChart, seasonCalendar, rightClickTool, toolbarPosition, routeShowSailMaster, routeShowGameClock, routeShowCircumnavigation, dimUnselectedSameType, dimUnselectedOpacity }) {
  try {
    workspace.settings.shortcuts = validateShortcuts(shortcuts);
  } catch (error) {
    showToast(error.message, true);
    return;
  }
  const prev = workspace.settings;
  const prevAppearance = JSON.stringify([prev.theme, prev.appearance, prev.paperTexture, prev.sharpCorners, prev.customColors]);
  const prevLayout = JSON.stringify([prev.toolbarPosition, prev.interfaceSize]);
  const prevZoom = prev.interfaceSize;
  workspace.settings.checkForUpdates = checkForUpdates !== false;
  if (SEARCH_POINT_CHOICES.includes(searchPoints)) workspace.settings.searchPoints = searchPoints;
  workspace.settings.clearReachedAreas = clearReachedAreas !== false;
  if (typeof navigatorFixLimitEnabled === "boolean") workspace.settings.navigatorFixLimitEnabled = navigatorFixLimitEnabled;
  if (Number.isFinite(Number(navigatorFixLimit))) workspace.settings.navigatorFixLimit = Math.max(1, Math.min(50, Math.round(Number(navigatorFixLimit))));
  if (INTERFACE_SIZES.includes(interfaceSize)) workspace.settings.interfaceSize = interfaceSize;
  if (THEME_IDS.includes(theme)) workspace.settings.theme = theme;
  if (APPEARANCE_IDS.includes(appearance)) workspace.settings.appearance = appearance;
  if (PAPER_TEXTURE_IDS.includes(paperTexture)) workspace.settings.paperTexture = paperTexture;
  if (typeof sharpCorners === "boolean") workspace.settings.sharpCorners = sharpCorners;
  if (customColors !== undefined) workspace.settings.customColors = sanitizeCustomColors(customColors);
  if (Object.hasOwn(ICON_SIZES, iconSize)) workspace.settings.iconSize = iconSize;
  if (SEASON_CALENDAR_IDS.includes(seasonCalendar)) workspace.settings.seasonCalendar = seasonCalendar;
  if (typeof shareViewSettings === "boolean") setShareViewSettings(workspace, shareViewSettings);
  if (typeof followGameChart === "boolean") workspace.settings.followGameChart = followGameChart;
  if (typeof followDesktopChart === "boolean") workspace.settings.followDesktopChart = followDesktopChart;
  if (RIGHT_CLICK_TOOL_IDS.includes(rightClickTool)) workspace.settings.rightClickTool = rightClickTool;
  if (TOOLBAR_POSITION_IDS.includes(toolbarPosition)) workspace.settings.toolbarPosition = toolbarPosition;
  if (typeof routeShowSailMaster === "boolean") workspace.settings.routeShowSailMaster = routeShowSailMaster;
  if (typeof routeShowGameClock === "boolean") workspace.settings.routeShowGameClock = routeShowGameClock;
  if (typeof routeShowCircumnavigation === "boolean") workspace.settings.routeShowCircumnavigation = routeShowCircumnavigation;
  if (typeof dimUnselectedSameType === "boolean") workspace.settings.dimUnselectedSameType = dimUnselectedSameType;
  if (dimUnselectedOpacity != null && dimUnselectedOpacity !== "" && Number.isFinite(Number(dimUnselectedOpacity))) {
    workspace.settings.dimUnselectedOpacity = Math.max(5, Math.min(90, Math.round(Number(dimUnselectedOpacity))));
  }
  persist();
  const next = workspace.settings;
  if (JSON.stringify([next.theme, next.appearance, next.paperTexture, next.sharpCorners, next.customColors]) !== prevAppearance) applyAppearance();
  if (JSON.stringify([next.toolbarPosition, next.interfaceSize]) !== prevLayout) {
    applyLayout();
    placeFloatingPanels();
  }
  renderEverything();
  if (next.interfaceSize !== prevZoom) applyInterfaceSize();
}

// Ctrl + and Ctrl - step through the fixed sizes from the current one; 0 returns to the Windows text size.
export function stepInterfaceSize(direction) {
  if (!host.desktop) return;
  const sizes = INTERFACE_SIZES.filter(Boolean);
  const current = effectiveSize();
  const next = direction > 0 ? sizes.find((size) => size > current)
    : direction < 0 ? sizes.findLast((size) => size < current)
    : 0;
  // Already as large or as small as the steps go: leave the setting as it is.
  if (next === undefined) return;
  workspace.settings.interfaceSize = next;
  persist();
  applyInterfaceSize();
  showToast(next ? `Interface size ${next}%` : (host.platform === "mac" || host.platform === "linux") ? "Interface size 100%" : `Interface size matches Windows (${host.textScale}%)`);
}

function effectiveSize() {
  return workspace.settings.interfaceSize || host.textScale;
}

function applyInterfaceSize() {
  host.setZoom(effectiveSize() / 100);
}

// A phone or tablet can't show the desktop's Settings window, so it gets a dialog of its own with the
// settings that take effect on it. They stay on the device.
function initDeviceSettings() {
  const fill = (select, choices, value) => select.replaceChildren(...choices.map(({ id, label }) => new Option(label, id, false, id === value)));
  elements["open-settings"].hidden = false;
  elements["open-settings"].addEventListener("click", () => {
    const { theme, appearance, iconSize, shareViewSettings, seasonCalendar, navigatorFixLimitEnabled, navigatorFixLimit, dimUnselectedSameType, dimUnselectedOpacity } = workspace.settings;
    fill(elements["device-search-points"], SEARCH_POINT_CHOICES.map(id => ({ id, label: String(id) })), workspace.settings.searchPoints);
    elements["device-dim-unselected"].checked = dimUnselectedSameType === true;
    elements["device-dim-opacity"].value = String(dimUnselectedOpacity ?? 35);
    elements["device-dim-opacity"].disabled = dimUnselectedSameType !== true;
    fill(elements["device-theme"], THEMES, theme);
    fill(elements["device-appearance"], APPEARANCES.map((choice) => choice.id === "system" ? { ...choice, label: "Match this device" } : choice), appearance);
    fill(elements["device-icon-size"], ICON_SIZE_CHOICES, iconSize);
    fill(elements["device-season-calendar"], SEASON_CALENDARS, seasonCalendar);
    elements["device-share-view"].checked = shareViewSettings;
    elements["device-fix-limit-enabled"].checked = navigatorFixLimitEnabled;
    elements["device-fix-limit"].value = String(navigatorFixLimit);
    elements["device-fix-limit"].disabled = !navigatorFixLimitEnabled;
    elements["device-settings-dialog"].showModal();
  });
  elements["device-settings-form"].addEventListener("change", () => {
    const settings = workspace.settings;
    const limitEnabled = elements["device-fix-limit-enabled"].checked;
    elements["device-fix-limit"].disabled = !limitEnabled;
    const dimEnabled = elements["device-dim-unselected"].checked;
    elements["device-dim-opacity"].disabled = !dimEnabled;
    applySettings({
      shortcuts: settings.shortcuts, checkForUpdates: settings.checkForUpdates, clearReachedAreas: settings.clearReachedAreas,
      searchPoints: Number(elements["device-search-points"].value),
      navigatorFixLimitEnabled: limitEnabled,
      navigatorFixLimit: elements["device-fix-limit"].valueAsNumber || settings.navigatorFixLimit,
      interfaceSize: settings.interfaceSize,
      theme: elements["device-theme"].value,
      appearance: elements["device-appearance"].value,
      iconSize: elements["device-icon-size"].value,
      seasonCalendar: elements["device-season-calendar"].value,
      shareViewSettings: elements["device-share-view"].checked,
      dimUnselectedSameType: dimEnabled,
      dimUnselectedOpacity: Number(elements["device-dim-opacity"].value) || settings.dimUnselectedOpacity
    });
  });
}
