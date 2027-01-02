import { brushes, groups, loadTips, paintBrush } from "./brushes.mjs";
import { oilPaint } from "./oil.mjs";
import { emphasisOpacity, itemShown, makeId, pngSize, removeChartItems } from "./model.mjs";
import { canvas, context, showToast } from "./dom.mjs";
import { activeChart, workspace, persist, commit, isSelected, replaceSelectionState, revealLayer, selectedItem, selectedRefs, selection, selectItem, viewLayers } from "./state.mjs";
import { canvasSize, eventPoint, screenToWorld, worldToScreen } from "./viewport.mjs";
import { scheduleDraw } from "./render.mjs";
import { deleteSelected } from "./edits.mjs";
import { mode, pointerState, setMode } from "./interaction.mjs";

const ctx = context;
const byId = (id) => document.getElementById("art-" + id);
let preview = null;
const pen = { brush: "fountain", color: "#337bc7", width: 3, opacity: 100 };
let penChartId, penZoom;
let erasing = false, pending = null, hover = null;
const fields = () => document.querySelectorAll("[data-art]");
const span = (item, zoom) => item.width * (item.fixed ? 1 : zoom / item.baseZoom);

export function artScreen(item) {
  if (item.fixed) {
    const size = canvasSize();
    return { x: (item.screenX ?? 0.5) * size.width, y: (item.screenY ?? 0.5) * size.height };
  }
  return worldToScreen(item);
}

function sample(canvas, item, miniature = false) {
  const c = canvas.getContext("2d");
  const w = canvas.width/2, h = canvas.height/2;
  c.save();
  c.scale(2, 2);
  c.clearRect(0, 0, w, h);
  const points = [];
  const width = miniature ? 9 : item.width;
  const pad = Math.min(w/4, width*.7+2);
  for (let i = 0; i <= 24; i++) {
    const t = i/24;
    points.push((w-2*pad)*t, Math.sin(t*2*Math.PI)*Math.max(1,(h-width)*.23));
  }
  const origin = { x: pad, y: h/2 };
  paintBrush(c, { ...item, points, width, baseZoom: 1 }, origin, 1, width);
  c.restore();
}

let library;
function showLibrary(item) {
  const list = byId("groups");
  const favourites = workspace.settings.favouriteBrushes;
  // Keep focus and open categories across inspector refreshes while drawing.
  if (library?.item === item && library.color === item.color && library.favourites === favourites) {
    for (const button of list.querySelectorAll("[data-brush]"))
      button.setAttribute("aria-pressed", String(button.dataset.brush === item.brush));
    return;
  }
  library = { item, color: item.color, favourites };
  const open = new Set([...list.querySelectorAll("details[open]")].map(d => d.dataset.group));
  list.replaceChildren();
  const pinned = Object.fromEntries(favourites.map(id => [id, brushes[id]]));
  for (const [name, group] of Object.entries({ Favourites: pinned, ...groups })) {
    if (!Object.keys(group).length) continue;
    const section = document.createElement("details");
    section.dataset.group = name;
    section.open = name === "Favourites" || (open.size ? open.has(name) : Object.hasOwn(group, item.brush));
    const title = document.createElement("summary");
    title.textContent = name;
    section.append(title);
    for (const [id, label] of Object.entries(group)) {
      const row = document.createElement("div");
      row.className = "brush-row";
      const pick = document.createElement("button"), star = document.createElement("button");
      pick.type = star.type = "button";
      pick.dataset.brush = id;
      pick.textContent = label;
      pick.setAttribute("aria-pressed", String(item.brush === id));
      const thumb = document.createElement("canvas");
      thumb.width = 144; thumb.height = 52;
      sample(thumb, { brush: id, color: item.color, opacity: 100 }, true);
      pick.append(thumb);
      pick.onclick = () => {
        if (item === pen) pen.brush = id;
        else if (selectedItem() === item && !item.locked && item.brush !== id) commit(() => { item.brush = id; });
        renderArtPanel();
      };
      const saved = favourites.includes(id);
      star.textContent = saved ? "\u2605" : "\u2606";
      star.setAttribute("aria-label", "Favourite " + label);
      star.setAttribute("aria-pressed", String(saved));
      star.onclick = () => {
        workspace.settings.favouriteBrushes = saved ? favourites.filter(key => key !== id) : [...favourites, id];
        persist();
        showLibrary(item);
      };
      row.append(pick,star);
      section.append(row);
    }
    list.append(section);
  }
}

function brushPanel(item) {
  byId("library").hidden = !item;
  if (!item) return;
  byId("brush-name").textContent = "Brush · " + brushes[item.brush];
  sample(byId("sample"), item);
  byId("groups").hidden = !!item.locked;
  if (!item.locked) showLibrary(item);
}

function commitPreview(expectedKey) {
  if (!preview || (expectedKey && preview.key !== expectedKey)) return;
  const { item, key, value } = preview;
  preview = null;
  if (!item.locked && !Number.isNaN(value) && item[key] !== value) commit(() => { item[key] = value; });
  else scheduleDraw();
}

export function renderArtPanel() {
  const drawing = mode === "draw" && !selection;
  const image = selection?.kind === "art";
  const item = drawing ? pen : image || selection?.kind === "stroke" ? selectedItem() : null;
  byId("import").hidden = mode !== "art";
  byId("inspector").hidden = !item;
  if (preview && preview.item !== item) commitPreview();
  const erase = drawing && erasing;
  brushPanel(item && !item.groupId && !image && !erase ? item : null);
  byId("reach-row").hidden = !erase;
  if (!item) return false;
  byId("heading").textContent = drawing ? "Draw" : image ? "Artwork" : item.groupId ? "Drawing" : "Stroke";
  byId("actions").hidden = drawing;
  byId("erase").hidden = !drawing;
  byId("erase").setAttribute("aria-pressed", String(erasing));
  byId("erase").textContent = erasing ? "Eraser on · switch to pen" : "Erase strokes";
  byId("copy").hidden = !image;
  for (const field of fields()) {
    const key = field.dataset.art;
    const row = field.closest("label") || field.parentElement;
    row.hidden = (item.groupId && key !== "name") || erase || !(key in item) || (image && key === "width") || (image && key === "color" && item.style !== "ink");
    field.disabled = Boolean(item.locked);
    if (key === "width") {
      field.max = 40;
      const num = byId("width-number");
      if (num) { num.disabled = Boolean(item.locked); num.value = item[key] ?? ""; }
    }
    if (key === "fixed") field.checked = Boolean(item.fixed);
    else field.value = item[key] ?? "";
  }
  return drawing;
}

export function cancelPendingArt() {
  if (mode !== "art" || pending?.chart !== activeChart()) return false;
  pending = null;
  hover = null;
  byId("pending").textContent = "";
  scheduleDraw();
  return true;
}

export function artModeChanged() {
  if (mode !== "art") { pending = null; hover = null; byId("pending").textContent = ""; }
  if (mode !== "draw") erasing = false;
}

export function initArt() {
  loadTips().then(() => {
    library = null;
    bitmaps.clear();
    pixelsUsed = 0;
    renderArtPanel();
    scheduleDraw();
  }).catch(() => showToast("Could not load the brush tips.", true));
  byId("erase").onclick = () => { erasing = !erasing; renderArtPanel(); };
  byId("reach").onchange = e => { e.target.value = Math.max(1, Math.min(60, e.target.valueAsNumber || 5)); };
  byId("delete").onclick = deleteSelected;
  byId("copy").onclick = () => {
    const item = selectedItem();
    if (item && selection.kind === "art") {
      if (item.fixed) place({ ...item, locked: false, unlisted: false, chartHidden: false, screenX: Math.min(1, (item.screenX ?? 0.5) + 0.03) });
      else place({ ...item, locked: false, unlisted: false, chartHidden: false, lon: Math.min(180, item.lon + 16 / activeChart().view.zoom) });
    }
  };
  // Preview without writing intermediate values to history, sync or disk.
  for (const field of fields()) {
    const key = field.dataset.art;
    if (["color","width","opacity"].includes(key)) field.addEventListener("input", () => {
      const item = selectedItem() || pen;
      const value = key === "color" ? field.value : Math.min(+field.max, Math.max(+field.min, field.valueAsNumber));
      if (key === "width" && !Number.isNaN(value)) {
        const num = byId("width-number");
        if (num) num.value = value;
      }
      if (item.brush && !Number.isNaN(value)) sample(byId("sample"), { ...item, [key]: value });
    });
    if (key !== "color" && key !== "opacity") continue;
    field.oninput = () => {
      const item = selectedItem();
      if (!item || item.locked) return;
      preview = { item, key, value: key === "opacity" ? field.valueAsNumber : field.value };
      scheduleDraw();
    };
    field.onblur = () => commitPreview(key);
  }
  const widthRange = document.querySelector('#art-inspector [data-art="width"]');
  const widthNum = byId("width-number");
  if (widthRange && widthNum) {
    widthNum.addEventListener("input", () => {
      const value = Math.min(+widthRange.max, Math.max(+widthRange.min, widthNum.valueAsNumber));
      if (Number.isNaN(value)) return;
      widthRange.value = value;
      const item = selectedItem() || pen;
      if (item.brush) sample(byId("sample"), { ...item, width: value });
    });
    widthNum.addEventListener("change", () => {
      const value = Math.min(+widthRange.max, Math.max(+widthRange.min, widthNum.valueAsNumber));
      if (Number.isNaN(value)) return renderArtPanel();
      widthNum.value = value;
      widthRange.value = value;
      widthRange.dispatchEvent(new Event("change"));
    });
  }
  for (const field of fields()) field.onchange = () => {
    const key = field.dataset.art;
    const value = field.type === "checkbox" ? field.checked : ["number","range"].includes(field.type)
      ? Math.min(+field.max, Math.max(+field.min, field.valueAsNumber)) : field.value;
    const target = preview?.key === key ? preview.item : (["art","stroke"].includes(selection?.kind) ? selectedItem() : null);
    preview = null;
    scheduleDraw();
    if (Number.isNaN(value)) return renderArtPanel();
    if (!selection && !target && mode === "draw") {
      pen[key] = value;
      if (key === "width") penChartId = null;
      brushPanel(pen);
    }
    else if (target && !target.locked) {
      if (target[key] !== value) commit((chart) => {
        if (key === "name" && target.groupId) {
          for (const s of chart.strokes) if (s.groupId === target.groupId) s.name = value.trim() || "Drawing";
          return;
        }
        if (key === "fixed" && selection?.kind === "art") {
          const size = canvasSize();
          if (value) {
            const o = worldToScreen(target);
            target.screenX = Math.max(0, Math.min(1, Math.round((o.x / size.width) * 1e6) / 1e6));
            target.screenY = Math.max(0, Math.min(1, Math.round((o.y / size.height) * 1e6) / 1e6));
            target.width = Math.max(1, Math.min(2048, Math.round(span(target, chart.view.zoom))));
            target.fixed = true;
          } else {
            const o = artScreen(target);
            const w = screenToWorld(o.x, o.y);
            target.lon = w.lon;
            target.lat = w.lat;
            target.baseZoom = chart.view.zoom;
            delete target.screenX;
            delete target.screenY;
            target.fixed = false;
          }
        } else {
          target[key] = value;
        }
      });
    }
  };
  byId("browse").onclick = () => byId("file").click();
  byId("file").onchange = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) importArt(file);
  };
  canvas.addEventListener("pointermove", (e) => {
    if (mode === "art" && pending?.chart === activeChart()) { hover = eventPoint(e); scheduleDraw(); }
  });
  canvas.addEventListener("pointerleave", () => {
    if (hover) { hover = null; scheduleDraw(); }
  });
  canvas.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
  canvas.addEventListener("drop", (e) => {
    const file = e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    const p = eventPoint(e);
    importArt(file, screenToWorld(p.x, p.y));
  });
  document.addEventListener("paste", (e) => {
    if (e.target.closest?.("input, textarea, [contenteditable]") || document.querySelector("dialog[open]")) return;
    const file = e.clipboardData.files[0];
    if (file?.type.startsWith("image/")) { e.preventDefault(); importArt(file); }
  });
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp", "image/x-ms-bmp"]);
const FORMAT_LIST = "PNG, JPEG, WebP, GIF or BMP";

// Limit decoded memory before a very large compressed source reaches the image decoder.
function canDecode(data) {
  const fits = (w, h) => w > 0 && h > 0 && w <= 8192 && h <= 8192 && w * h <= 16777216;
  if (data.byteLength < 10) return false;
  if (data.getUint32(0) === 0x47494638 && (data.getUint16(4) === 0x3761 || data.getUint16(4) === 0x3961)) {
    return fits(data.getUint16(6, true), data.getUint16(8, true));
  }
  if (data.byteLength >= 24 && data.getUint32(0) === 0x89504e47 && data.getUint32(4) === 0x0d0a1a0a) {
    return fits(data.getUint32(16), data.getUint32(20));
  }
  if (data.byteLength >= 26 && data.getUint16(0) === 0x424d) {
    const dib = data.getUint32(14, true);
    if (dib === 12) return fits(data.getUint16(18, true), data.getUint16(20, true));
    if (dib >= 40) return fits(data.getInt32(18, true), Math.abs(data.getInt32(22, true)));
    return false;
  }
  if (data.byteLength >= 25 && data.getUint32(0) === 0x52494646 && data.getUint32(8) === 0x57454250) {
    const chunk = data.getUint32(12);
    if (chunk === 0x56503820 && data.byteLength >= 30 && (data.getUint8(20) & 1) === 0 &&
        data.getUint8(23) === 0x9d && data.getUint8(24) === 0x01 && data.getUint8(25) === 0x2a) {
      return fits(data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff);
    }
    if (chunk === 0x5650384c && data.getUint8(20) === 0x2f) {
      const bits = data.getUint32(21, true);
      return fits((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (chunk === 0x56503858 && data.byteLength >= 30) {
      const w = (data.getUint8(24) | (data.getUint8(25) << 8) | (data.getUint8(26) << 16)) + 1;
      const h = (data.getUint8(27) | (data.getUint8(28) << 8) | (data.getUint8(29) << 16)) + 1;
      return fits(w, h);
    }
    return false;
  }
  if (data.byteLength < 24 || data.getUint16(0) !== 0xffd8) return false;
  for (let i = 2; i + 9 < data.byteLength && data.getUint8(i) === 255;) {
    const marker = data.getUint8(i + 1), length = data.getUint16(i + 2);
    if (marker === 255) { i++; continue; }
    if (length < 2 || i + 2 + length > data.byteLength || marker === 0xda) return false;
    if (marker >= 0xc0 && marker <= 0xc2) return length >= 8 && fits(data.getUint16(i + 7), data.getUint16(i + 5));
    i += length + 2;
  }
  return false;
}

async function importArt(file, point) {
  const type = (file.type || "").toLowerCase();
  if ((type && !IMAGE_TYPES.has(type)) || file.size > 16*1024*1024) return showToast(`Choose a ${FORMAT_LIST} up to 16 MiB.`);
  const chart = activeChart(), limit = +byId("quality").value;
  pending = null;
  byId("pending").textContent = "";
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    if (!canDecode(new DataView(await file.arrayBuffer()))) {
      return showToast(`Choose a ${FORMAT_LIST} up to 16 megapixels and 8192 px per side.`);
    }
    image.src = url;
    await image.decode();
    if (activeChart() !== chart) return;
    const scale = Math.min(1, limit / Math.max(image.width, image.height));
    const surface = document.createElement("canvas");
    surface.width = Math.max(1, Math.round(image.width * scale));
    surface.height = Math.max(1, Math.round(image.height * scale));
    surface.getContext("2d").drawImage(image, 0, 0, surface.width, surface.height);
    const png = surface.toDataURL("image/png").split(",")[1];
    if (!pngSize(png)) throw new Error();
    setMode("art");
    const longSide = Math.max(surface.width, surface.height);
    pending = { chart, png, surface, name: file.name.replace(/\.[^.]+$/, "").slice(0, 100),
      width: Math.max(1, Math.round(140 * surface.width / longSide)),
      height: Math.max(1, Math.round(140 * surface.height / longSide)) };
    byId("pending").textContent = pending.name + " · Click the chart to place (right-click to cancel)";
    if (point) placePending(point);
  } catch { showToast(`Could not read this image. Choose another ${FORMAT_LIST}.`); }
  finally { URL.revokeObjectURL(url); }
}

function place(item, png) {
  commit((chart) => {
    if (png) {
      let asset = chart.imageAssets.find((a) => a.png === png);
      if (!asset) chart.imageAssets.push(asset = { id: makeId("image"), png });
      item.assetId = asset.id;
    }
    const kind = item.points ? "stroke" : "art";
    item.id = makeId(kind);
    chart[item.points ? "strokes" : "artwork"].push(item);
    revealLayer(chart, kind, item);
    if (!item.points) replaceSelectionState(kind, item.id);
  });
  if (!item.points) setMode("select");
}

function placePending(point) {
  if (pending?.chart !== activeChart()) return byId("file").click();
  place({ ...point, name: pending.name, baseZoom: activeChart().view.zoom, width: pending.width,
    style: "original", rotation: 0, fixed: false, color: "#382718", opacity: 100 }, pending.png);
}

export function beginArt(screen, pointerId, event = null) {
  const point = screenToWorld(screen.x, screen.y);
  if (mode === "art") { placePending(point); return null; }
  if (selection) selectItem(null, null);
  if (erasing) {
    const chart = activeChart();
    const hit = [...artHits(chart, viewLayers(chart), screen.x, screen.y, byId("reach").valueAsNumber)].find(([kind,s]) => kind === "stroke" && !s.locked && !s.groupId);
    if (hit) commit(() => removeChartItems(chart, [{ kind:"stroke", id:hit[1].id }]));
    return null;
  }
  const chart = activeChart();
  if (document.body.classList.contains("phone")) document.body.classList.add("draw-sheet-hidden");
  const baseZoom = chart.view.zoom;
  const isPen = event?.pointerType === "pen" && Number.isFinite(event.pressure) && event.pressure > 0;
  const p0 = isPen ? Math.round(Math.max(0.05, Math.min(1, event.pressure)) * 100) / 100 : null;
  const stroke = { ...point, ...pen, baseZoom, points: [0,0], ...(isPen && { pressures: [p0] }) };
  return { type: "draw", pointerId, chart, stroke, hasPressure: isPen };
}

export function extendStroke(draft, screen, finish = false, event = null) {
  const s = draft.stroke, p = s.points;
  if (draft.chart !== activeChart()) return;
  const point = screenToWorld(screen.x, screen.y);
  const x = point.lon - s.lon, y = point.lat - s.lat;
  const distance = Math.hypot(x-p.at(-2), y-p.at(-1))*draft.chart.view.zoom;
  if (p.length < 32768 && distance >= (finish ? 0.1 : 2)) {
    p.push(x,y);
    if (draft.hasPressure) {
      const raw = event?.pointerType === "pen" && Number.isFinite(event.pressure) && event.pressure > 0 ? event.pressure : (s.pressures.at(-1) ?? 0.5);
      s.pressures.push(Math.round(Math.max(0.05, Math.min(1, raw)) * 100) / 100);
    }
  }
  if (finish) {
    // At maximum zoom the rounding error stays below 0.01 pixel.
    for (let i = 0; i < p.length; i++) p[i] = Math.round(p[i]*1e7)/1e7;
    place(s);
  }
  scheduleDraw();
}

const cache = new WeakMap();
// Cache the alpha mask once. Tinting in place avoids decoding a PNG per picker event.
function styledImage(asset, style, color) {
  if (!cache.has(asset)) cache.set(asset, new Map());
  const styles = cache.get(asset);
  if (styles.has(style)) {
    const cached = styles.get(style);
    if (style === "ink" && cached.surface && cached.color !== color) {
      const c = cached.surface.getContext("2d");
      c.globalCompositeOperation = "source-in";
      c.fillStyle = color;
      c.fillRect(0, 0, cached.surface.width, cached.surface.height);
      cached.color = color;
    }
    return cached.surface;
  }
  const entry = {};
  styles.set(style, entry);
  const img = new Image();
  img.onload = () => {
    if (styles.get(style) !== entry || img.width > 1024 || img.height > 1024) return;
    const surface = document.createElement("canvas");
    surface.width = img.width; surface.height = img.height;
    const c = surface.getContext("2d");
    c.drawImage(img, 0, 0);
    if (style === "oil") {
      const pixels = c.getImageData(0, 0, img.width, img.height);
      oilPaint(pixels.data, img.width, img.height);
      c.putImageData(pixels, 0, 0);
    } else if (style !== "original") {
      const pixels = c.getImageData(0, 0, img.width, img.height), d = pixels.data;
      const ink = style !== "parchment";
      const rgb = [240,210,157];
      for (let i = 0; i < d.length; i += 4) {
        const light = (d[i]*0.3+d[i+1]*0.59+d[i+2]*0.11)/255;
        for (let j = 0; j < 3; j++) d[i+j] = ink ? rgb[j] : rgb[j]*(0.2+0.8*light);
        d[i+3] *= ink ? 1-light : 0.8;
      }
      c.putImageData(pixels, 0, 0);
    }
    entry.surface = surface;
    scheduleDraw();
  };
  img.src = "data:image/png;base64," + asset.png;
}

function imageBox(chart, item) {
  const asset = chart.imageAssets.find((a) => a.id === item.assetId);
  const size = pngSize(asset?.png);
  if (!size) return null;
  const w = span(item, chart.view.zoom);
  return { asset, w, h: w*size.height/size.width, angle: item.rotation*Math.PI/180 };
}

export function imageHandle(screen) {
  if (mode !== "select" || selection?.kind !== "art" || !viewLayers().artwork) return null;
  const item = selectedItem();
  if (!item || item.locked || !itemShown(activeChart(), "art", item, viewLayers())) return null;
  const box = imageBox(activeChart(), item);
  if (!box) return null;
  const center = artScreen(item);
  const dx = screen.x-center.x, dy = screen.y-center.y;
  const c = Math.cos(box.angle), s = Math.sin(box.angle);
  const x = dx*c+dy*s, y = dy*c-dx*s;
  if (Math.hypot(x,y+box.h/2+24) <= 10) return { center, rotate:true };
  if (Math.hypot(Math.abs(x)-box.w/2, Math.abs(y)-box.h/2) <= 9) {
    return { center, ratio:2*item.width/Math.hypot(box.w,box.h) };
  }
  return null;
}

export function transformImage(handle, screen) {
  const item = selectedItem();
  if (selection?.kind !== "art" || !item || item.locked) return;
  const dx = screen.x-handle.center.x, dy = screen.y-handle.center.y;
  if (handle.rotate) item.rotation = Math.round(Math.atan2(dx,-dy)*180/Math.PI);
  else item.width = Math.max(1,Math.min(2048,Math.round(Math.hypot(dx,dy)*handle.ratio)));
}

export function addArtBounds(chart, layers, points) {
  if (layers.drawings) for (const s of chart.strokes) {
    if (!itemShown(chart, "stroke", s, layers)) continue;
    for (let i = 0; i < s.points.length; i += 2) points.push({ lon: s.lon+s.points[i], lat: s.lat+s.points[i+1] });
  }
  if (layers.artwork) for (const a of chart.artwork) {
    if (!itemShown(chart, "art", a, layers)) continue;
    const box = imageBox(chart, a);
    if (!box || a.fixed) continue;
    const c = Math.abs(Math.cos(box.angle)), s = Math.abs(Math.sin(box.angle));
    const dx = (box.w*c + box.h*s)/(2*chart.view.zoom), dy = (box.w*s + box.h*c)/(2*chart.view.zoom);
    points.push({ lon:a.lon-dx, lat:a.lat-dy }, { lon:a.lon+dx, lat:a.lat+dy });
  }
}

export function* artHits(chart, layers, x, y, reach = 5) {
  const z = chart.view.zoom;
  if (layers.drawings) for (let i = chart.strokes.length-1; i >= 0; i--) {
    const s = chart.strokes[i];
    if (!itemShown(chart, "stroke", s, layers)) continue;
    const p = s.points, o = worldToScreen(s);
    if (p.length === 2 && Math.hypot(x-o.x-p[0]*z,y-o.y+p[1]*z) <= span(s,z)/2+reach) yield ["stroke",s];
    for (let j = 2; j < p.length; j += 2) {
      const dx = (p[j]-p[j-2])*z, dy = (p[j-1]-p[j+1])*z;
      const u = x-o.x-p[j-2]*z, v = y-o.y+p[j-1]*z;
      const t = Math.min(1, Math.max(0, (u*dx+v*dy)/(dx*dx+dy*dy || 1)));
      if (Math.hypot(u-t*dx, v-t*dy) <= span(s,z)/2+reach) { yield ["stroke",s]; break; }
    }
  }
  if (layers.artwork) for (let i = chart.artwork.length-1; i >= 0; i--) {
    const a = chart.artwork[i];
    if (!itemShown(chart, "art", a, layers)) continue;
    const box = imageBox(chart,a);
    if (!box) continue;
    const o = artScreen(a), c = Math.cos(box.angle), s = Math.sin(box.angle);
    if (Math.abs((x-o.x)*c+(y-o.y)*s) <= box.w/2 && Math.abs((y-o.y)*c-(x-o.x)*s) <= box.h/2) yield ["art",a];
  }
}

// Sample in placement pixels, so grain stays attached to the paper at any zoom.
// One bitmap per immutable stroke path, with a shared 48 MiB RGBA budget.
// Hold the same resolution across small wheel steps. Very large strokes stay vector.
const bounds = new WeakMap(), bitmaps = new Map();
let pixelsUsed = 0;
function drawFinished(s, o, z, width, refresh) {
  const p = s.points;
  let box = bounds.get(p);
  if (!box) {
    let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      x = Math.min(x,p[i]); right = Math.max(right,p[i]);
      y = Math.min(y,-p[i+1]); bottom = Math.max(bottom,-p[i+1]);
    }
    box = { x,y,right,bottom };
    bounds.set(p,box);
  }
  const size = canvasSize(), pad = width*1.5+2;
  if (o.x+box.x*z > size.width+pad || o.y+box.y*z > size.height+pad ||
      o.x+box.right*z < -pad || o.y+box.bottom*z < -pad) return;
  const scale = 2**Math.ceil(Math.log2(z*canvas.width/size.width));
  const margin = Math.ceil(1.5*Math.max(.5,s.width*scale/s.baseZoom))+2;
  const w = Math.ceil((box.right-box.x)*scale)+2*margin, h = Math.ceil((box.bottom-box.y)*scale)+2*margin;
  if (w*h > 2000000 || w > 4096 || h > 4096 || p.length === 2) {
    paintBrush(ctx,s,o,z,width);
    return;
  }
  const key = [s.brush,s.color,s.opacity,s.width,s.baseZoom].join("/");
  let entry = bitmaps.get(p);
  if (entry) {
    bitmaps.delete(p);
    pixelsUsed -= entry.area;
  }
  // When crossing a resolution boundary, sharpen a few paths per frame.
  // Edits must always repaint immediately, even while zooming.
  if (entry?.key === key && entry.scale !== scale) {
    if (refresh.remaining > 0) { refresh.remaining--; entry = null; }
    else scheduleDraw();
  }
  if (entry?.key !== key) {
    const image = document.createElement("canvas");
    image.width = w; image.height = h;
    paintBrush(image.getContext("2d"),s,{ x: margin-box.x*scale, y: margin-box.y*scale },scale,Math.max(.5,span(s,scale)));
    entry = { key, image, scale, margin, area: w*h };
  }
  bitmaps.set(p,entry);
  pixelsUsed += entry.area;
  while (pixelsUsed > 12*1024*1024 || bitmaps.size > 1024) {
    const oldest = bitmaps.keys().next().value;
    pixelsUsed -= bitmaps.get(oldest).area;
    bitmaps.delete(oldest);
  }
  const ratio = z/entry.scale;
  ctx.drawImage(entry.image, o.x+box.x*z-entry.margin*ratio, o.y+box.y*z-entry.margin*ratio,
    entry.image.width*ratio, entry.image.height*ratio);
}

function previewed(item) {
  return preview?.item === item ? { ...item, [preview.key]: preview.value } : item;
}

export function drawArt(chart, layers) {
  const z = chart.view.zoom;
  const refs = selectedRefs();
  const dim = workspace.settings.dimUnselectedSameType;
  if (layers.artwork) {
    const shownArt = chart.artwork.filter((placement) => itemShown(chart, "art", placement, layers));
    for (const placement of [...shownArt.filter((a) => !isSelected("art", a.id)), ...shownArt.filter((a) => isSelected("art", a.id))]) {
      const a = previewed(placement);
      const box = imageBox(chart, a);
      if (!box) continue;
      const { asset, w, h, angle } = box;
      const image = styledImage(asset, a.style, a.color);
      const o = artScreen(a);
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(angle);
      ctx.globalAlpha = (a.opacity / 100) * emphasisOpacity(chart, "art", placement, refs, dim, (workspace.settings.dimUnselectedOpacity ?? 35) / 100);
      if (image) ctx.drawImage(image, -w/2, -h/2, w, h);
      ctx.restore();
    }
  }
  const refresh = { remaining: 8 };
  function stroke(item) {
    if (item.id && !itemShown(chart, "stroke", item, layers)) return;
    const s = previewed(item);
    const o = worldToScreen(s), width = span(s,z);
    ctx.save();
    if (s.id) ctx.globalAlpha *= emphasisOpacity(chart, "stroke", item, refs, dim, (workspace.settings.dimUnselectedOpacity ?? 35) / 100);
    if (s.id && isSelected("stroke", s.id)) {
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < s.points.length; i += 2) ctx.lineTo(o.x+s.points[i]*z, o.y-s.points[i+1]*z);
      if (s.points.length === 2) ctx.lineTo(o.x,o.y);
      ctx.strokeStyle = "#b55127"; ctx.lineWidth = width+4; ctx.stroke();
    }
    if (s.id && s === item) drawFinished(s, o, z, Math.max(.5,width), refresh);
    else paintBrush(ctx, s, o, z, Math.max(.5,width));
    ctx.restore();
  }
  if (layers.drawings) {
    const shownStrokes = chart.strokes.filter((s) => itemShown(chart, "stroke", s, layers));
    [...shownStrokes.filter((s) => !isSelected("stroke", s.id)), ...shownStrokes.filter((s) => isSelected("stroke", s.id))].forEach(stroke);
  }
  if (pointerState?.type === "draw" && pointerState.chart === chart) stroke(pointerState.stroke);
}

export function drawArtOverlay(chart, layers) {
  if (layers.artwork) for (const placement of chart.artwork) {
    if (!itemShown(chart, "art", placement, layers) || !isSelected("art", placement.id)) continue;
    const a = previewed(placement);
    const box = imageBox(chart, a);
    if (!box) continue;
    const { w, h, angle } = box;
    const o = artScreen(a);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(angle);
    ctx.strokeStyle = "#b55127"; ctx.lineWidth = 2;
    ctx.strokeRect(-w/2, -h/2, w, h);
    if (!a.locked && selection?.id === a.id && mode === "select") {
      ctx.fillStyle = "#fff3cd";
      ctx.beginPath();
      ctx.moveTo(0, -h/2);
      ctx.lineTo(0, -h/2 - 24);
      ctx.stroke();
      for (const x of [-w/2, w/2]) for (const y of [-h/2, h/2]) {
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.strokeRect(x - 4, y - 4, 8, 8);
      }
      ctx.beginPath();
      ctx.arc(0, -h/2 - 24, 6, 0, 2*Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  if (mode === "art" && pending?.chart === chart && hover && pending.surface) {
    const w = pending.width, h = pending.height;
    ctx.save();
    ctx.translate(hover.x, hover.y);
    ctx.globalAlpha = 0.6;
    ctx.drawImage(pending.surface, -w/2, -h/2, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#b55127";
    ctx.lineWidth = 2;
    ctx.strokeRect(-w/2, -h/2, w, h);
    ctx.restore();
  }
}
