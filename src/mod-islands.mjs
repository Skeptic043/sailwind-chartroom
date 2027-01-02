// Island outlines added by mods. Each was traced at sea level from the mod's own island terrain and
// converted to chart degrees (9000 world metres per degree, latitude 36 at world zero).
// Mod islands are offered in the island library; the vanilla map does not draw them. Terra Incognita's islands for a
// recorded game draw on their own Map layer (terraMapIslands).

import { TERRA_INCOGNITA_ISLANDS } from "./terra-incognita-islands.generated.mjs";
import { TAMARACK_SHAPES } from "./tamarack-island.generated.mjs";
import { HUELVA_SHAPES } from "./huelva-island.generated.mjs";
import { CAPE_MERCY_SHAPES } from "./cape-mercy-island.generated.mjs";
import { PUERTO_MONTEBLANCO_SHAPES } from "./puerto-monteblanco-island.generated.mjs";

function ringBounds(rings) {
  const bounds = { minLon: Infinity, maxLon: -Infinity, minLat: Infinity, maxLat: -Infinity };
  for (const ring of rings) {
    for (let index = 0; index < ring.length; index += 2) {
      bounds.minLon = Math.min(bounds.minLon, ring[index]);
      bounds.maxLon = Math.max(bounds.maxLon, ring[index]);
      bounds.minLat = Math.min(bounds.minLat, ring[index + 1]);
      bounds.maxLat = Math.max(bounds.maxLat, ring[index + 1]);
    }
  }
  return bounds;
}

const rotatedTerraOutlines = new Map();

// Chart rings are east/north pairs. Positive Unity yaw turns north toward east.
export function terraOutlineAtYaw(island, yaw) {
  const key = `${island.id}@${yaw}`;
  if (!rotatedTerraOutlines.has(key)) {
    const angle = yaw * Math.PI / 180;
    const cos = Math.round(Math.cos(angle));
    const sin = Math.round(Math.sin(angle));
    const shapes = island.shapes.map((shape) => ({ ...shape, rings: shape.rings.map((ring) => {
      const rotated = [];
      for (let i = 0; i < ring.length; i += 2) {
        const east = ring[i];
        const north = ring[i + 1];
        rotated.push(cos * east + sin * north, cos * north - sin * east);
      }
      return rotated;
    }) }));
    rotatedTerraOutlines.set(key, { ...island, shapes, bounds: ringBounds(shapes.flatMap((shape) => shape.rings)) });
  }
  return rotatedTerraOutlines.get(key);
}

function modIsland(id, name, provider, port, sourceCenter, shapes, rootName = null, layerKey = null) {
  const landRings = shapes.filter((shape) => !shape.layerKey).flatMap((shape) => shape.rings);
  return { id, name, region: provider, provider, port, secret: false, sourceCenter, ...(rootName && { rootName }), ...(layerKey && { layerKey }), bounds: ringBounds(landRings), shapes };
}

export const MOD_ISLANDS = [
  // Better Ports 1.1.1, `island 67 Bottleneck` with its port "Bottleneck Is.": a ring of five low islets around a lagoon.
  modIsland("better-ports/bottleneck", "Bottleneck Isle", "Better Ports", true, { lon: 3.27618, lat: 31.1206 }, [{ kind: 0, rings: [
    [0.00616, -0.02081, 0.00051, -0.01921, -0.00838, -0.01945, -0.00943, -0.01878, -0.00817, -0.01755, 0.0016, -0.01547, 0.0042, -0.01316, 0.00811, -0.0124, 0.01028, -0.01025, 0.01332, -0.00967, 0.01662, -0.0127, 0.01932, -0.01391, 0.01924, -0.0168, 0.01185, -0.02075, 0.01006, -0.02029],
    [-0.0316, 0.00473, -0.03305, 0.00659, -0.0315, 0.01206, -0.02922, 0.01506, -0.02596, 0.01709, -0.01771, 0.01945, -0.0099, 0.02013, -0.00577, 0.01951, -0.00621, 0.01818, -0.01641, 0.01678, -0.01988, 0.01546, -0.02278, 0.01085, -0.02331, 0.00872, -0.02705, 0.00809, -0.02948, 0.0069, -0.0302, 0.00538],
    [0.02764, -0.00727, 0.02693, -0.00526, 0.02875, -0.00328, 0.0297, -0.00009, 0.02879, 0.0028, 0.02932, 0.00583, 0.02683, 0.0113, 0.02221, 0.01632, 0.02224, 0.01738, 0.0233, 0.01819, 0.0246, 0.01798, 0.03121, 0.01282, 0.03305, 0.00978, 0.03254, 0.00112, 0.02974, -0.00404, 0.02959, -0.00577],
    [-0.01837, -0.0162, -0.02271, -0.01391, -0.02922, -0.00724, -0.03215, -0.00176, -0.0322, 0.00249, -0.03104, 0.00204, -0.02938, -0.00404, -0.02683, -0.0074, -0.02538, -0.00784, -0.02256, -0.01118, -0.01766, -0.01498, -0.01699, -0.01619],
    [0.01788, 0.01721, 0.00203, 0.01906, 0.00088, 0.02011, 0.00268, 0.02081, 0.0105, 0.02064, 0.01874, 0.01958, 0.02001, 0.0189, 0.02016, 0.01799]
  ] }], null, "modBottleneck"),
  // Tamarack Island & Dalkey Reef 0.22.19-beta, the Dalkey Islands chain at 42 N 5 E: Tamarack, reef islets, Maiden Rock, Dalkey Lighthouse and the barrier reef.
  modIsland("tamarack-island/tamarack", "Tamarack", "Tamarack Island", true, { lon: 5, lat: 42 }, TAMARACK_SHAPES, "Dalkey Island (Martello Tower)", "modTamarack"),
  // Age of Exploration 0.3.0, island 68 Huelva with port "Huelva" at 37.29 N 9.83 W.
  modIsland("age-of-exploration/huelva", "Huelva", "Age of Exploration", true, { lon: -9.83, lat: 37.29 }, HUELVA_SHAPES, null, "modHuelva"),
  // Cape Mercy 0.8.3 (UnpaidNPC-SD/cape-mercy), port "Cape Mercy" at 51 N 3 W.
  modIsland("cape-mercy/cape-mercy", "Cape Mercy", "Cape Mercy", true, { lon: -3, lat: 51 }, CAPE_MERCY_SHAPES, "Cape Mercy", "modCapeMercy"),
  // The Tartessian Isles 0.1.1 (FluffyJesus/The-Tartessian-Isles), island 74 "Puerto Monteblanco" at 36.3 N 6.2 W.
  modIsland("tartessian-isles/puerto-monteblanco", "Puerto Monteblanco", "The Tartessian Isles", true, { lon: -6.2, lat: 36.3 }, PUERTO_MONTEBLANCO_SHAPES, "tartessian puerto_monteblanco", "modTartessianIsles"),
  ...TERRA_INCOGNITA_ISLANDS
];

// A Terra Incognita island root such as "terra incognita SeaStacks (route) #12" is shown as "Sea Stacks #12".
export function terraIslandName(rootName) {
  const generated = /^terra incognita ([A-Za-z]+) \(.+\) (#\d+)$/.exec(String(rootName ?? ""));
  return generated ? `${generated[1].replace(/([a-z])([A-Z])/g, "$1 $2")} ${generated[2]}` : null;
}

// The islands Terra Incognita built for one game, as Voyage Recorder or a voyage file lists them.
export function sanitizeTerraIncognita(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.islands)) return null;
  const islands = value.islands.slice(0, 200).filter((island) => Number.isFinite(island?.lat) && Number.isFinite(island?.lon) && Math.abs(island.lat) <= 90 && Math.abs(island.lon) <= 360).map((island) => ({
    id: text(island.id, 120),
    ...(text(island.name, 100) && { name: text(island.name, 100) }),
    ...(typeof island.prefab === "string" && /^[a-z]+_\d+$/.test(island.prefab) && { prefab: island.prefab }),
    ...([0, 90, 180, 270].includes(island.yaw) && { yaw: island.yaw }),
    lat: Number(island.lat), lon: Number(island.lon)
  }));
  if (!islands.length) return null;
  return {
    ...(Number.isInteger(value.seed) && { seed: value.seed }),
    ...(text(value.version, 40) && { version: text(value.version, 40) }),
    islands
  };
}

function text(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

const TERRA_BY_ID = new Map(TERRA_INCOGNITA_ISLANDS.map((island) => [island.id, island]));
const terraMaps = new WeakMap();

// The islands Terra Incognita built for a game, each turned as the game turned it. One whose variant the
// recording couldn't tell has no outline to draw.
export function terraMapIslands(terra) {
  if (!terra?.islands?.length) return [];
  if (!terraMaps.has(terra)) {
    terraMaps.set(terra, terra.islands.flatMap((entry) => {
      const outline = TERRA_BY_ID.get(`terra-incognita/${entry.prefab ?? ""}`);
      if (!outline) return [];
      const island = entry.yaw ? terraOutlineAtYaw(outline, entry.yaw) : outline;
      // Two games can each have an island with the same root name; its position tells them apart.
      return [{ island, centre: { lat: entry.lat, lon: entry.lon }, kind: "terra", id: `${entry.id}@${entry.lat},${entry.lon}`, rootName: entry.id,
        name: terraIslandName(entry.id) ?? entry.name ?? island.name }];
    }));
  }
  return terraMaps.get(terra);
}

const MOD_BY_ROOT = new Map(MOD_ISLANDS.filter((island) => island.rootName).map((island) => [island.rootName, island]));

export function modIslandByRootName(rootName) {
  return MOD_BY_ROOT.get(String(rootName ?? "")) ?? null;
}

// Whether an island may show: a mod island only while its own Map menu switch is on. They start off, so a
// recording or a scrambled world that has the mod doesn't reveal them on its own.
export function modIslandSwitchedOn(island, layers) {
  return !island?.layerKey || layers?.[island.layerKey] === true;
}

// The mod islands whose own switch is on, at the places their mods put them.
export function modMapIslands(layers) {
  return MOD_ISLANDS.filter((island) => island.sourceCenter && island.layerKey && modIslandSwitchedOn(island, layers))
    .map((island) => ({ island, centre: island.sourceCenter, kind: "vanilla" }));
}
