// Owns the active look. The colours live in styles.css; this module picks the theme and light or dark mode,
// applies optional per-theme custom colour overrides, reads the chart canvas colours from the stylesheet,
// and loads the paper tile for the canvas.

export const THEMES = Object.freeze([
  { id: "chartroom", label: "Chartroom" },
  { id: "sailwind", label: "Sailwind" },
  { id: "vellum", label: "Vellum" },
  { id: "admiralty", label: "Admiralty" }
]);
export const APPEARANCES = Object.freeze([
  { id: "system", label: "Match Windows" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" }
]);
export const PAPER_TEXTURES = Object.freeze([
  { id: "theme", label: "Theme default" },
  { id: "none", label: "None" },
  { id: "subtle", label: "Subtle" },
  { id: "full", label: "Full" }
]);
export const COLOR_SLOTS = Object.freeze([
  { id: "panel", label: "Panels", group: "ui" },
  { id: "paper", label: "Chart paper", group: "ui" },
  { id: "ink", label: "Text & ink", group: "ui" },
  { id: "accent", label: "Accent", group: "ui" },
  { id: "route", label: "Routes", group: "marks" },
  { id: "track", label: "Recorded track", group: "marks" },
  { id: "wind", label: "Wind", group: "marks" },
  { id: "boat", label: "Boats", group: "marks" }
]);

const OVERRIDE_VARS = [
  "--panel", "--panel-2", "--panel-3", "--toast-bg",
  "--chart-bg", "--map-paper-a", "--map-paper-b", "--map-preview",
  "--ink", "--muted", "--faint", "--line", "--line-strong",
  "--map-ink", "--map-faded", "--map-grid", "--map-fine", "--map-preview-line",
  "--accent", "--accent-strong", "--on-accent", "--map-accent", "--map-select", "--map-area-fill",
  "--route", "--map-route",
  "--map-track",
  "--wind",
  "--boat", "--boat-strong", "--map-boat", "--map-boat-fill", "--map-boat-sail",
  "--map-boat-selected", "--map-boat-selected-fill", "--map-boat-selected-sail"
];

const darkQuery = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
let palette = null;
let sheet = null;
let sheetLoaded = () => {};
let current = { theme: "chartroom", dark: true, paperTexture: "theme" };

/** Applies the theme, mode, paper texture, corner style, and optional per-theme custom colours to the page. */
export function applyTheme({ theme, appearance, paperTexture = "theme", sharpCorners = false, customColors = null }) {
  const dark = appearance === "dark" || (appearance !== "light" && (darkQuery?.matches ?? true));
  const mode = dark ? "dark" : "light";
  const resolvedTheme = THEMES.some((entry) => entry.id === theme) ? theme : "chartroom";
  const resolvedPaper = PAPER_TEXTURES.some((entry) => entry.id === paperTexture) ? paperTexture : "theme";
  const root = document.documentElement;
  clearCustomVars(root);
  root.dataset.theme = resolvedTheme;
  root.dataset.mode = mode;
  if (resolvedPaper === "theme") delete root.dataset.paper;
  else root.dataset.paper = resolvedPaper;
  if (sharpCorners) root.dataset.corners = "sharp";
  else delete root.dataset.corners;

  const overrides = customColors?.[`${resolvedTheme}:${mode}`] ?? null;
  if (overrides) applyCustomVars(root, overrides, dark);

  current = { theme: resolvedTheme, dark, paperTexture: resolvedPaper };
  palette = readPalette(getComputedStyle(root), resolvedTheme, dark, resolvedPaper, Boolean(overrides?.paper));
  sheet = null;
  if (palette.texture > 0) {
    const wanted = { ...current };
    const image = new Image();
    image.onload = () => {
      // A later theme change may have replaced this one while it loaded.
      if (current.theme !== wanted.theme || current.dark !== wanted.dark || current.paperTexture !== wanted.paperTexture) return;
      sheet = image;
      sheetLoaded();
    };
    // Blended grain uses paper-light.jpg even in dark mode so fiber contrast stays visible under overlay compositing.
    image.src = `assets/sailwind/paper-${palette.textureBlend ? "light" : (dark ? "dark" : "light")}.jpg`;
  }
  return dark;
}

/** Reads the built-in default hex colours for every theme and light/dark combination from styles.css. */
export function readThemeDefaults() {
  const root = document.documentElement;
  const savedTheme = root.dataset.theme;
  const savedMode = root.dataset.mode;
  const savedPaper = root.dataset.paper;
  const savedInline = OVERRIDE_VARS.map((name) => [name, root.style.getPropertyValue(name)]);
  clearCustomVars(root);
  const defaults = {};
  for (const { id } of THEMES) {
    for (const mode of ["light", "dark"]) {
      root.dataset.theme = id;
      root.dataset.mode = mode;
      const style = getComputedStyle(root);
      defaults[`${id}:${mode}`] = {
        panel: toHex(style.getPropertyValue("--panel")),
        paper: toHex(style.getPropertyValue("--map-paper-a")),
        ink: toHex(style.getPropertyValue("--ink")),
        accent: toHex(style.getPropertyValue("--accent")),
        route: toHex(style.getPropertyValue("--map-route")),
        track: toHex(style.getPropertyValue("--map-track")),
        wind: toHex(style.getPropertyValue("--wind")),
        boat: toHex(style.getPropertyValue("--map-boat"))
      };
    }
  }
  if (savedTheme === undefined) delete root.dataset.theme; else root.dataset.theme = savedTheme;
  if (savedMode === undefined) delete root.dataset.mode; else root.dataset.mode = savedMode;
  if (savedPaper === undefined) delete root.dataset.paper; else root.dataset.paper = savedPaper;
  for (const [name, value] of savedInline) {
    if (value) root.style.setProperty(name, value);
  }
  return defaults;
}

/** Calls back when the paper tile has loaded, so the chart can redraw with it. */
export function onSheetLoaded(callback) {
  sheetLoaded = callback;
}

/** Calls back whenever Windows switches between light and dark. */
export function onSystemAppearanceChange(callback) {
  darkQuery?.addEventListener("change", callback);
}

export function isDark() {
  return current.dark;
}

/** The chart canvas colours for the active theme. */
export function mapPalette() {
  return palette;
}

/** The seamless paper tile repeated under the chart, or null. */
export function paperTile() {
  return sheet;
}

function clearCustomVars(root) {
  for (const name of OVERRIDE_VARS) root.style.removeProperty(name);
}

function applyCustomVars(root, overrides, dark) {
  const set = (name, value) => root.style.setProperty(name, value);
  if (overrides.panel) {
    const panel = parseHex(overrides.panel);
    if (panel) {
      set("--panel", formatHex(panel));
      set("--panel-2", formatHex(mix(panel, dark ? [0, 0, 0] : [0, 0, 0], dark ? 0.22 : 0.06)));
      set("--panel-3", formatHex(mix(panel, dark ? [255, 255, 255] : [0, 0, 0], dark ? 0.08 : 0.12)));
      if (dark) set("--toast-bg", formatHex(mix(panel, [0, 0, 0], 0.45)));
    }
  }
  if (overrides.paper) {
    const paper = parseHex(overrides.paper);
    if (paper) {
      const hex = formatHex(paper);
      const edge = formatHex(mix(paper, [0, 0, 0], dark ? 0.22 : 0.08));
      set("--chart-bg", edge);
      set("--map-paper-a", hex);
      set("--map-paper-b", edge);
      set("--map-preview", edge);
    }
  }
  if (overrides.ink) {
    const ink = parseHex(overrides.ink);
    if (ink) {
      const hex = formatHex(ink);
      set("--ink", hex);
      set("--map-ink", hex);
      set("--muted", rgba(ink, dark ? 0.72 : 0.72));
      set("--faint", rgba(ink, dark ? 0.56 : 0.58));
      set("--line", rgba(ink, dark ? 0.13 : 0.15));
      set("--line-strong", rgba(ink, dark ? 0.26 : 0.30));
      set("--map-faded", rgba(ink, 0.56));
      set("--map-grid", rgba(ink, dark ? 0.20 : 0.22));
      set("--map-fine", rgba(ink, 0.08));
      set("--map-preview-line", rgba(ink, 0.65));
    }
  }
  if (overrides.accent) {
    const accent = parseHex(overrides.accent);
    if (accent) {
      const hex = formatHex(accent);
      const strong = formatHex(mix(accent, dark ? [255, 255, 255] : [0, 0, 0], 0.18));
      const select = formatHex(mix(accent, [255, 245, 200], dark ? 0.45 : 0.12));
      set("--accent", hex);
      set("--accent-strong", strong);
      set("--on-accent", luminance(accent) > 0.42 ? "#181818" : "#ffffff");
      set("--map-accent", hex);
      set("--map-select", dark ? select : strong);
      set("--map-area-fill", rgba(accent, 0.10));
    }
  }
  if (overrides.route) {
    const route = parseHex(overrides.route);
    if (route) {
      const hex = formatHex(route);
      set("--route", hex);
      set("--map-route", hex);
    }
  }
  if (overrides.track) {
    const track = parseHex(overrides.track);
    if (track) set("--map-track", formatHex(track));
  }
  if (overrides.wind) {
    const wind = parseHex(overrides.wind);
    if (wind) set("--wind", formatHex(wind));
  }
  if (overrides.boat) {
    const boat = parseHex(overrides.boat);
    if (boat) {
      const hex = formatHex(boat);
      const strong = formatHex(mix(boat, dark ? [255, 255, 255] : [0, 0, 0], 0.24));
      const sel = formatHex(mix(boat, dark ? [255, 255, 255] : [0, 0, 0], 0.38));
      set("--boat", hex);
      set("--boat-strong", strong);
      set("--map-boat", hex);
      set("--map-boat-fill", rgba(boat, dark ? 0.34 : 0.22));
      set("--map-boat-sail", rgba(boat, dark ? 0.14 : 0.10));
      set("--map-boat-selected", sel);
      set("--map-boat-selected-fill", rgba(boat, dark ? 0.48 : 0.40));
      set("--map-boat-selected-sail", rgba(boat, dark ? 0.20 : 0.18));
    }
  }
}

function readPalette(style, theme, dark, paperTexture, hasCustomPaper) {
  const value = (name) => style.getPropertyValue(`--map-${name}`).trim();
  const cssTexture = Number(value("texture")) || 0;
  let texture = cssTexture;
  let textureBlend = theme !== "sailwind" || hasCustomPaper;
  if (paperTexture === "none") {
    texture = 0;
    textureBlend = false;
  } else if (paperTexture === "subtle") {
    texture = dark ? 0.25 : 0.30;
    textureBlend = true;
  } else if (paperTexture === "full") {
    texture = theme === "sailwind" && !hasCustomPaper ? (dark ? 0.8 : 1) : (dark ? 0.48 : 0.62);
    textureBlend = theme !== "sailwind" || hasCustomPaper;
  } else if (theme === "sailwind" && hasCustomPaper && cssTexture > 0) {
    texture = dark ? 0.45 : 0.58;
    textureBlend = true;
  }
  return Object.freeze({
    paperA: value("paper-a"), paperB: value("paper-b"), grid: value("grid"), fine: value("fine"), ink: value("ink"),
    faded: value("faded"), route: value("route"), track: value("track"), night: value("night"), bearing: value("bearing"),
    // The interface's wind colour, as on the Add wind tool, for the wind recorded along the track.
    wind: style.getPropertyValue("--wind").trim(),
    // Recorded wind by season, blended through the year (seasons.mjs).
    seasons: Object.freeze({ winter: value("season-winter"), spring: value("season-spring"), summer: value("season-summer"), autumn: value("season-autumn") }),
    searchRgb: value("search-rgb"), accent: value("accent"), select: value("select"), areaFill: value("area-fill"),
    boat: value("boat"), boatFill: value("boat-fill"), boatSail: value("boat-sail"),
    boatSelected: value("boat-selected"), boatSelectedFill: value("boat-selected-fill"), boatSelectedSail: value("boat-selected-sail"),
    islandFills: [value("land"), value("town"), value("rock")], islandDot: value("island-dot"),
    lines: { red: value("line-red"), blue: value("line-blue"), green: value("line-green") },
    preview: value("preview"), previewLine: value("preview-line"), texture, textureBlend
  });
}

function parseHex(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || "").trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

function formatHex([r, g, b]) {
  const byte = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rgba([r, g, b], alpha) {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

function luminance([r, g, b]) {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function toHex(value) {
  const text = String(value || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(text);
  return rgb ? formatHex([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]) : "#808080";
}
