const HULLS = Object.freeze({
  dhow: { deckY: 32, points: [[4, 31], [17, 33], [95, 28], [87, 38], [31, 42], [10, 38]] },
  sanbuq: { deckY: 29, points: [[5, 28], [19, 30], [94, 27], [87, 42], [29, 45], [10, 39]] },
  baghlah: { deckY: 28, points: [[4, 20], [17, 20], [25, 28], [94, 26], [86, 43], [29, 46], [9, 38]] },
  cog: { deckY: 29, points: [[5, 25], [17, 28], [78, 28], [91, 23], [95, 29], [84, 43], [34, 46], [13, 40]] },
  brig: { deckY: 30, points: [[3, 28], [18, 31], [97, 26], [88, 40], [25, 43], [8, 37]] },
  jong: { deckY: 27, points: [[4, 20], [17, 23], [25, 28], [85, 27], [95, 21], [92, 33], [83, 44], [27, 46], [9, 38]] },
  junk: { deckY: 29, points: [[5, 24], [18, 28], [83, 29], [94, 23], [91, 36], [82, 44], [29, 45], [10, 39]] },
  kakam: { deckY: 34, points: [[8, 33], [28, 35], [92, 32], [83, 40], [30, 42], [13, 39]] },
  lemsteraak: { deckY: 34, points: [[6, 29], [18, 32], [49, 34], [78, 31], [93, 26], [92, 35], [85, 41], [71, 44], [26, 44], [13, 40], [8, 35]] },
  heerenjacht: { deckY: 33, points: [[9, 27], [15, 29], [36, 30], [39, 33], [72, 33], [84, 31], [91, 25], [89, 36], [81, 42], [54, 43], [24, 42], [13, 38], [10, 33]] },
  harun: { deckY: 28, points: [[2, 17], [16, 19], [26, 27], [68, 28], [89, 24], [98, 20], [87, 36], [78, 41], [24, 43], [9, 36]] },
  happyBay: { deckY: 30, points: [[4, 25], [18, 29], [86, 29], [96, 24], [91, 37], [81, 44], [28, 45], [9, 39]] },
  clipper: { deckY: 31, points: [[2, 27], [17, 31], [98, 25], [89, 39], [22, 43], [7, 37]] },
  swan: { deckY: 30, points: [[3, 24], [15, 24], [20, 30], [97, 26], [88, 40], [25, 43], [8, 37]] },
  cygnet: { deckY: 31, points: [[6, 25], [22, 25], [27, 31], [94, 27], [86, 41], [26, 43], [9, 38]] },
  swanCutter: { deckY: 34, points: [[8, 33], [26, 35], [92, 31], [84, 39], [30, 42], [13, 39]] },
  shipsCutter: { deckY: 34, points: [[8, 33], [26, 36], [92, 31], [83, 40], [31, 42], [14, 39]] },
  starling: { deckY: 34, points: [[6, 30], [18, 32], [38, 34], [68, 34], [83, 32], [86, 32], [82, 37], [75, 41], [64, 43], [20, 43], [11, 40], [7, 35]] },
  shba: { deckY: 31, points: [[5, 29], [17, 32], [94, 27], [86, 40], [28, 43], [10, 38]] },
  gloriana: { deckY: 27, points: [[3, 17], [18, 18], [27, 27], [95, 24], [88, 42], [28, 45], [8, 37]] },
  aelasyl: { deckY: 26, points: [[3, 17], [18, 17], [25, 25], [88, 26], [97, 19], [92, 36], [84, 44], [25, 46], [7, 37]] },
  caelanor: { deckY: 29, points: [[5, 25], [19, 29], [93, 26], [87, 41], [30, 45], [10, 39]] },
  gallus: { deckY: 33, points: [[7, 31], [22, 34], [93, 29], [84, 40], [30, 43], [12, 39]] },
  leopard: { deckY: 25, points: [[2, 18], [16, 19], [25, 25], [98, 22], [89, 41], [23, 44], [6, 35]] },
  santaMaria: { deckY: 27, points: [[4, 16], [18, 17], [27, 27], [91, 25], [96, 29], [86, 43], [30, 46], [9, 38]] },
  asturias: { deckY: 24, points: [[2, 14], [18, 15], [27, 24], [90, 23], [98, 17], [92, 36], [83, 45], [24, 46], [6, 35]] },
  cagafuego: { deckY: 25, points: [[2, 12], [14, 13], [21, 18], [29, 25], [88, 24], [98, 18], [92, 37], [82, 46], [22, 47], [5, 36]] },
  paraw: { deckY: 35, points: [[5, 34], [24, 36], [94, 31], [85, 39], [27, 41], [10, 38]] },
  sanJuan: { deckY: 28, points: [[4, 20], [19, 21], [27, 28], [89, 26], [96, 29], [86, 42], [29, 45], [9, 38]] },
  cutter: { deckY: 35, points: [[9, 34], [27, 36], [91, 32], [82, 40], [31, 42], [14, 39]] }
});

function rig(x, top, type, size = 24, direction = 1, options = {}) {
  return { x, top, type, size, direction, ...options };
}

function boat(id, name, provider, size, lengthM, profile) {
  return Object.freeze({ id, name, provider, size, lengthM, profile: Object.freeze(profile) });
}

// These are deliberately compact chart symbols. Their hull and rig combinations make the
// boats distinguishable at a glance; they are not measured drawings of the game meshes.
// Listed in library order: the stock boats by home region (Al'Ankh, Emerald, Aestrin), then each mod's
// boats together, mods alphabetically. Each group runs from small to large.
export const BOAT_CATALOG = Object.freeze([
  boat("vanilla/dhow", "Dhow", "Vanilla", "Small", 13.2, { hull: "dhow", rigs: [rig(52, 7, "lateen", 32, -1)], bowsprit: true }),
  boat("vanilla/sanbuq", "Sanbuq", "Vanilla", "Medium", 24.1, { hull: "sanbuq", rigs: [rig(32, 11, "lateen", 21, -1), rig(62, 5, "lateen", 29, -1)], structures: [[[6, 22], [22, 22], [26, 29], [8, 29]]], bowsprit: true }),
  boat("vanilla/baghlah", "Baghlah (Bigbuq)", "Vanilla", "Large", 27.8, { hull: "baghlah", rigs: [rig(34, 10, "lateen", 22, -1), rig(64, 5, "lateen", 30, -1)], structures: [[[5, 17], [21, 17], [26, 27], [7, 27]]], bowsprit: true, sternFlag: true }),
  boat("vanilla/kakam", "Kakam", "Vanilla", "Small", 12.5, { hull: "kakam", rigs: [rig(58, 7, "junk", 25, -1)], structures: [[[11, 27], [32, 27], [30, 32], [13, 32]]] }),
  boat("vanilla/junk", "Junk", "Vanilla", "Medium", 24.0, { hull: "junk", rigs: [rig(44, 5, "junk", 25, -1), rig(74, 9, "junk", 21, -1)], structures: [[[7, 22], [25, 22], [30, 29], [9, 29]]] }),
  boat("vanilla/jong", "Jong", "Vanilla", "Large", 31.4, { hull: "jong", rigs: [rig(32, 7, "junk", 20, -1), rig(58, 2, "junk", 23, -1), rig(81, 8, "junk", 18, -1)], structures: [[[6, 20], [25, 20], [30, 28], [8, 28]]] }),
  boat("vanilla/cog", "Cog", "Vanilla", "Small", 14.6, { hull: "cog", rigs: [rig(52, 5, "square", 28), rig(53, 8, "staysail", 34, 1, { mast: false })], structures: [[[7, 21], [24, 21], [29, 28], [8, 28]]] }),
  boat("vanilla/brig", "Brig", "Vanilla", "Medium", 29.7, { hull: "brig", rigs: [rig(40, 3, "square", 24, 1, { tiers: 2 }), rig(69, 5, "square", 22, 1, { tiers: 2 })], structures: [[[5, 23], [24, 23], [29, 30], [7, 30]]], bowsprit: true }),

  boat("age-of-exploration/santa-maria", "Santa Maria", "Age of Exploration", "Medium", null, { hull: "santaMaria", rigs: [rig(28, 10, "lateen", 19, -1), rig(53, 3, "square", 24, 1, { tiers: 2 }), rig(76, 7, "square", 19)], structures: [[[5, 14], [22, 14], [28, 26], [7, 26]]], bowsprit: true, sternFlag: true }),
  boat("age-of-exploration/asturias", "Asturias", "Age of Exploration", "Large", null, { hull: "asturias", rigs: [rig(24, 9, "lateen", 17, -1), rig(44, 3, "square", 20, 1, { tiers: 2 }), rig(63, 2, "square", 22, 1, { tiers: 2 }), rig(81, 6, "square", 18, 1, { tiers: 2 })], structures: [[[3, 11], [20, 11], [27, 23], [5, 23]]], bowsprit: true, gunports: 6, sternFlag: true }),
  boat("age-of-exploration/cagafuego", "Cagafuego", "Age of Exploration", "Large", 43.3, { hull: "cagafuego", rigs: [rig(18, 11, "lateen", 14, -1), rig(34, 8, "lateen", 17, -1), rig(55, 2, "square", 22, 1, { tiers: 2 }), rig(76, 4, "square", 19, 1, { tiers: 2 }), rig(86, 10, "staysail", 18, 1, { mast: false })], structures: [[[3, 10], [16, 10], [22, 18], [4, 18]], [[16, 16], [24, 16], [29, 24], [18, 24]]], bowsprit: true, gunports: 8, sternFlag: true }),
  boat("dinghies/cutter", "Cutter", "Dinghies", "Small", 7.9, { hull: "cutter", rigs: [rig(54, 9, "gaff", 23, -1), rig(55, 12, "staysail", 30, 1, { mast: false })], bowsprit: true }),
  boat("happy-bay/boat", "Happy Bay Boat", "Happy Bay Boat", "Medium", 18.6, { hull: "happyBay", rigs: [rig(47, 5, "junk", 24, -1), rig(71, 9, "junk", 19, -1), rig(72, 11, "staysail", 22, 1, { mast: false })], structures: [[[5, 18], [24, 18], [30, 23], [28, 29], [6, 29]]], bowsprit: true }),
  boat("harun/harun-al-rashid", "Harun al-Rashid", "Harun al-Rashid", "Medium", 27.0, { hull: "harun", rigs: [rig(22, 9, "lateen", 19, -1), rig(49, 2, "lateen", 29, -1), rig(79, 5, "lateen", 25, -1)], gunports: 5, bowsprit: true }),
  boat("hms-leopard/leopard", "HMS Leopard", "HMS Leopard", "Large", 53.0, { hull: "leopard", rigs: [rig(30, 2, "square", 21, 1, { tiers: 2 }), rig(52, 1, "square", 24, 1, { tiers: 2 }), rig(74, 4, "square", 20, 1, { tiers: 2 })], structures: [[[3, 12], [20, 12], [28, 24], [5, 24]]], bowsprit: true, gunports: 8, sternFlag: true }),
  boat("lowland-craft/heerenjacht", "Heerenjacht", "Lowland Craft", "Small", 14.4, { hull: "heerenjacht", rigs: [rig(61, 3, "gaff", 33, -1), rig(63, 7, "staysail", 31, 1, { mast: false })], bowsprit: true }),
  boat("coastal-craft/lemsteraak", "Lemsteraak", "Lowland Craft", "Small", 16.0, { hull: "lemsteraak", rigs: [rig(58, 3, "gaff", 37, -1), rig(60, 7, "staysail", 33, 1, { mast: false })], structures: [[[24, 33], [29, 27], [52, 27], [56, 34]]], bowsprit: true }),
  boat("old-chronian/gallus", "Gallus", "Old Chronian", "Small", 13.6, { hull: "gallus", rigs: [rig(56, 6, "gaff", 26, -1)], structures: [[[11, 25], [25, 25], [30, 33], [13, 33]]], bowsprit: true }),
  boat("old-chronian/caelanor", "Caelanor", "Old Chronian", "Medium", 21.6, { hull: "caelanor", rigs: [rig(42, 7, "gaff", 22, -1), rig(69, 5, "square", 22)], structures: [[[8, 20], [24, 20], [30, 29], [10, 29]]], bowsprit: true }),
  boat("old-chronian/gloriana", "Gloriana", "Old Chronian", "Large", 35.5, { hull: "gloriana", rigs: [rig(29, 8, "lateen", 20, -1), rig(52, 2, "square", 25, 1, { tiers: 2 }), rig(75, 5, "square", 20, 1, { tiers: 2 })], structures: [[[4, 14], [21, 14], [28, 26], [6, 26]]], bowsprit: true, sternFlag: true }),
  boat("old-chronian/aelasyl", "Aelasyl", "Old Chronian", "Large", 43.4, { hull: "aelasyl", rigs: [rig(29, 6, "lateen", 21, -1), rig(53, 1, "square", 25, 1, { tiers: 2 }), rig(77, 6, "lateen", 21, -1)], structures: [[[4, 14], [21, 14], [28, 25], [6, 25]]], bowsprit: true, sternFlag: true }),
  boat("paraw/paraw", "Paraw", "Paraw", "Small", 14.4, { hull: "paraw", rigs: [rig(50, 6, "crab", 28, 1)], outriggers: true }),
  boat("san-juan/san-juan", "San Juan", "San Juan", "Medium", 22.0, { hull: "sanJuan", rigs: [rig(33, 6, "lateen", 24, -1), rig(61, 8, "lateen", 22, -1), rig(62, 11, "staysail", 29, 1, { mast: false })], structures: [[[6, 19], [23, 19], [28, 28], [8, 28]]], bowsprit: true }),
  boat("shattered-seas/shba", "Sh'ba", "Shattered Seas", "Medium", 19.2, { hull: "shba", rigs: [rig(44, 6, "gaff", 23, -1), rig(72, 9, "lateen", 22, -1)], structures: [[[8, 24], [23, 24], [29, 31], [10, 31]]], bowsprit: true }),
  boat("shattered-seas/clipper", "Clipper", "Shattered Seas", "Large", 39.5, { hull: "clipper", rigs: [rig(30, 3, "square", 22, 1, { tiers: 2 }), rig(52, 2, "square", 24, 1, { tiers: 2 }), rig(74, 5, "square", 20, 1, { tiers: 2 })], structures: [[[4, 21], [21, 21], [27, 30], [6, 30]]], bowsprit: true, sternFlag: true }),
  boat("swan/cutter", "Swan Cutter", "Swan", "Small", 7.5, { hull: "swanCutter", rigs: [rig(58, 5, "lug", 31, -1)] }),
  boat("swan/ships-cutter", "Ship's Cutter", "Swan", "Small", 7.7, { hull: "shipsCutter", rigs: [rig(54, 8, "gaff", 23, -1), rig(56, 12, "staysail", 29, 1, { mast: false })], bowsprit: true }),
  boat("swan/cygnet", "Cygnet", "Swan", "Medium", 20.2, { hull: "cygnet", rigs: [rig(54, 3, "gaff", 34, -1), rig(56, 6, "staysail", 33, 1, { mast: false })], bowsprit: true, sternFlag: true }),
  boat("swan/swan", "Swan", "Swan", "Large", 34, { hull: "swan", rigs: [rig(62, 2, "square", 26, 1, { tiers: 2 }), rig(41, 8, "gaff", 18, -1)], bowsprit: true, sternFlag: true }),
  boat("the-starling/starling", "The Starling", "The Starling", "Medium", 20.0, { hull: "starling", rigs: [rig(52, 3, "gaff", 43, -1), rig(54, 6, "staysail", 40, 1, { mast: false }), rig(54, 14, "staysail", 27, 1, { mast: false })], bowsprit: true })
]);

const BY_ID = new Map(BOAT_CATALOG.map((entry) => [entry.id, entry]));

export function boatById(id) {
  return BY_ID.get(String(id ?? "")) ?? null;
}

const GAME_BOAT_IDS = Object.freeze({
  "dhow small": "vanilla/dhow",
  "dhow medium": "vanilla/sanbuq",
  "dhow large": "vanilla/baghlah",
  "junk small singleroof": "vanilla/kakam",
  "junk medium": "vanilla/junk",
  "junk large": "vanilla/jong",
  "medi small": "vanilla/cog",
  "medi medium": "vanilla/brig",
  "santa maria": "age-of-exploration/santa-maria",
  "asturias": "age-of-exploration/asturias",
  "cagafuego": "age-of-exploration/cagafuego",
  "dng cutter": "dinghies/cutter",
  "happybayboat": "happy-bay/boat",
  "harun al-rashid": "harun/harun-al-rashid",
  "harun": "harun/harun-al-rashid",
  "leopard": "hms-leopard/leopard",
  "yacht": "lowland-craft/heerenjacht",
  "heerenjacht": "lowland-craft/heerenjacht",
  "lemsteraak": "coastal-craft/lemsteraak",
  "gallus": "old-chronian/gallus",
  "caelanor": "old-chronian/caelanor",
  "gloriana": "old-chronian/gloriana",
  "aelasyl": "old-chronian/aelasyl",
  "paraw": "paraw/paraw",
  "san juan": "san-juan/san-juan",
  "shroud small": "shattered-seas/shba",
  "shba": "shattered-seas/shba",
  "clipper": "shattered-seas/clipper",
  "swan": "swan/swan",
  "cygnet": "swan/cygnet",
  "cygnet_class": "swan/cygnet",
  "swan cutter": "swan/cutter",
  "cutterboat": "swan/ships-cutter",
  "ship's cutter": "swan/ships-cutter",
  "the starling": "the-starling/starling",
  "starling": "the-starling/starling"
});

export function isExcludedCompanionBoat(rawName) {
  const s = String(rawName ?? "").trim().toLowerCase();
  return s.includes("boat cutter (212)") ||
    (s.includes("jolly") && s.includes("swan")) ||
    s.includes("jollyboat") || s.includes("jolly boat") ||
    (s.includes("starling") && s.includes("rowboat"));
}

export function boatIdForGameName(name) {
  if (!name || isExcludedCompanionBoat(name)) return null;
  let cleaned = String(name).trim();
  while (cleaned.toLowerCase().endsWith("(clone)")) cleaned = cleaned.slice(0, -7).trimEnd();
  cleaned = cleaned.replace(/\s*\(\d+\)$/, "").replace(/^boat\s+/i, "").trim().toLowerCase();
  if (!cleaned) return null;
  if (Object.hasOwn(GAME_BOAT_IDS, cleaned)) return GAME_BOAT_IDS[cleaned];
  if (BY_ID.has(cleaned)) return cleaned;
  const byName = BOAT_CATALOG.find((entry) => entry.name.toLowerCase() === cleaned);
  return byName?.id ?? null;
}

export function mapGameBoats(names, limit = 12) {
  if (!Array.isArray(names)) return [];
  const found = [];
  for (const name of names) {
    const id = boatIdForGameName(name);
    if (id && !found.includes(id)) {
      found.push(id);
      if (found.length >= limit) break;
    }
  }
  return found;
}

// The boats at a location or search area, in the order they were added.
export function assignedBoats(item) {
  return (item?.boatIds ?? []).map(boatById).filter(Boolean);
}

export function boatMarkerSize(entry) {
  const boatEntry = typeof entry === "string" ? boatById(entry) : entry;
  const fallbackLength = { Small: 12, Medium: 24, Large: 38 }[boatEntry?.size] ?? 20;
  const length = Number.isFinite(boatEntry?.lengthM) && boatEntry.lengthM > 0 ? boatEntry.lengthM : fallbackLength;
  const minScaled = Math.pow(7.9, 0.75);
  const span = Math.pow(53, 0.75) - minScaled;
  const scale = Math.max(0, Math.min(1, (Math.pow(length, 0.75) - minScaled) / span));
  return Object.freeze({
    width: Math.round(20 + scale * 32),
    height: Math.round(11 + scale * 17)
  });
}

function polygonPath(context, points, left, top, width, height, close = true) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    const px = left + x / 100 * width;
    const py = top + y / 48 * height;
    if (index) context.lineTo(px, py); else context.moveTo(px, py);
  });
  if (close) context.closePath();
}

function sailPolygon(mast, deckY) {
  const { x, top, type, size, direction } = mast;
  if (type === "lateen") return [[x + direction * size * .65, top], [x - direction * size * .5, deckY - 3], [x + direction * size * .45, deckY - 5]];
  if (type === "gaff") return [[x, top + 5], [x, deckY - 2], [x + direction * size, deckY - 4], [x + direction * size * .85, top + 1]];
  if (type === "lug") return [[x - direction * size * .25, top + 7], [x - direction * size * .22, deckY - 2], [x + direction * size * .85, deckY - 4], [x + direction * size * .65, top]];
  if (type === "crab") return [[x, top + 2], [x - size * .8, deckY - 3], [x + size, deckY - 5]];
  if (type === "junk") return [[x, top + 2], [x, deckY - 2], [x + direction * size, deckY - 5], [x + direction * size * .85, top + 5]];
  if (type === "staysail") return [[x, top + 3], [x + direction * size, deckY - 2], [x, deckY - 4]];
  return [[x - size * .55, top + 4], [x + size * .55, top + 4], [x + size * .48, top + 13], [x - size * .48, top + 13]];
}

export function drawBoatSilhouette(context, entry, bounds, colors = {}) {
  const boatEntry = typeof entry === "string" ? boatById(entry) : entry;
  if (!boatEntry || !context) return;
  const { x, y, width, height } = bounds;
  const left = x - width / 2;
  const top = y - height / 2;
  const profile = boatEntry.profile;
  const hull = HULLS[profile.hull] ?? HULLS.sharp;
  const stroke = colors.stroke ?? "#72dce2";
  const fill = colors.fill ?? "rgba(55, 178, 190, .38)";
  const sailFill = colors.sailFill ?? "rgba(114, 220, 226, .16)";
  const lineWidth = colors.lineWidth ?? 1.25;
  const detail = colors.detail ?? "full";
  const point = ([px, py]) => [left + px / 100 * width, top + py / 48 * height];

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = stroke;
  context.fillStyle = sailFill;
  context.lineWidth = lineWidth;

  for (const mast of profile.rigs ?? []) {
    const sail = sailPolygon(mast, hull.deckY);
    polygonPath(context, sail, left, top, width, height);
    context.fill();
    context.stroke();
    if (mast.type === "junk") {
      const [a, b, c, d] = sail;
      for (const fraction of [.25, .5, .75]) {
        const p1 = [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
        const p2 = [d[0] + (c[0] - d[0]) * fraction, d[1] + (c[1] - d[1]) * fraction];
        polygonPath(context, [p1, p2], left, top, width, height, false);
        context.stroke();
      }
    } else if (mast.type === "square" && mast.tiers > 1) {
      const step = detail === "marker" ? 9 : 10;
      for (let tier = 1; tier < mast.tiers; tier += 1) {
        const lower = sail.map(([sx, sy]) => [sx, sy + step * tier]);
        polygonPath(context, lower, left, top, width, height);
        context.fill();
        context.stroke();
      }
    }
  }

  context.fillStyle = fill;
  polygonPath(context, hull.points, left, top, width, height);
  context.fill();
  context.stroke();

  for (const structure of profile.structures ?? []) {
    polygonPath(context, structure, left, top, width, height);
    context.fill();
    context.stroke();
  }

  for (const mast of profile.rigs ?? []) {
    if (mast.mast === false) continue;
    const mastTop = mast.type === "lateen" ? mast.top + (hull.deckY - mast.top) * .48 : mast.top;
    polygonPath(context, [[mast.x, mastTop], [mast.x, hull.deckY]], left, top, width, height, false);
    context.stroke();
  }
  if (profile.bowsprit) {
    polygonPath(context, [[86, hull.deckY], [99, hull.deckY - 8]], left, top, width, height, false);
    context.stroke();
  }
  if (profile.sternFlag && detail !== "marker") {
    polygonPath(context, [[13, hull.deckY - 5], [13, 8], [23, 11], [13, 14]], left, top, width, height, false);
    context.stroke();
  }
  if (profile.outriggers) {
    polygonPath(context, [[17, 40], [83, 42]], left, top, width, height, false);
    context.stroke();
    polygonPath(context, [[27, 36], [20, 44], [14, 45], [25, 43], [34, 36]], left, top, width, height, false);
    context.stroke();
    polygonPath(context, [[69, 36], [77, 44], [85, 45], [77, 42], [61, 36]], left, top, width, height, false);
    context.stroke();
  }
  if (profile.gunports && detail !== "marker") {
    context.fillStyle = stroke;
    for (let index = 0; index < profile.gunports; index += 1) {
      const [gx, gy] = point([23 + index * (55 / Math.max(1, profile.gunports - 1)), 32]);
      context.beginPath();
      context.arc(gx, gy, Math.max(1, width / 105), 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}
