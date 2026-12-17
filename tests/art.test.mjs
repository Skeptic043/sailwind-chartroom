import test from "node:test";
import assert from "node:assert/strict";
import { createWorkspace, exportFile, importChartData, sanitizeChart, removeChartItems, translateChartItems, shownItems } from "../src/model.mjs";

import { applyOps, createShadow, diffWorkspace } from "../src/sync.mjs";
import { oilPaint } from "../src/oil.mjs";

test("brush choices survive reload", () => {
  for (const brush of ["fine", "fountain", "calligraphy", "dry-ink", "mechanical", "sketch", "graphite", "charcoal", "round", "flat", "bristle", "highlighter", "stipple", "sponge", "splatter", "rake"]) {
    const chart = sanitizeChart({ strokes: [{ ...data.strokes[0], brush }] });
    assert.equal(sanitizeChart(chart).strokes[0].brush, brush);
  }
});

const data = {
  "strokes": [
    {
      "id": "s",
      "brush": "fountain",
      "lon": 15,
      "lat": 36,
      "points": [
        0,
        0,
        2,
        1
      ],
      "width": 4,
      "color": "#2199af",
      "opacity": 70,
      "baseZoom": 30
    }
  ],
  "imageAssets": [
    {
      "id": "a",
      "png": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    }
  ],
  "artwork": [
    {
      "id": "p",
      "lon": 10,
      "lat": 30,
      "assetId": "a",
      "name": "Flag",
      "style": "ink",
      "color": "#112233",
      "opacity": 60,
      "width": 120,
      "rotation": 45,
      "baseZoom": 30,
      "fixed": true,
      "screenX": 0.85,
      "screenY": 0.9,
      "locked": true
    }
  ]
};
test("artwork and freehand survive chart import, move, visibility and removal", () => {
  const chart = sanitizeChart(data);
  assert.deepEqual(chart.strokes, data.strokes);
  assert.deepEqual(chart.artwork, data.artwork);
  assert.deepEqual(chart.imageAssets, data.imageAssets);
  const [restored] = importChartData(JSON.parse(JSON.stringify(exportFile([chart]))));
  assert.deepEqual(restored.artwork, data.artwork);
  assert.deepEqual(restored.strokes, data.strokes);
  assert.deepEqual(restored.imageAssets, data.imageAssets);
  translateChartItems(chart, [{kind:"stroke",id:"s"}, {kind:"art",id:"p"}], {lon:1,lat:0});
  assert.equal(chart.strokes[0].lon, 16);
  assert.equal(chart.artwork[0].lon, 10);
  chart.artwork[0].locked = false;
  translateChartItems(chart, [{kind:"art",id:"p"}], {lon:5,lat:5,screenX:-0.1,screenY:-0.05});
  assert.equal(chart.artwork[0].lon, 10);
  assert.equal(chart.artwork[0].screenX, 0.75);
  assert.equal(chart.artwork[0].screenY, 0.85);
  chart.layers.drawings = false;
  assert.equal(shownItems(chart, "stroke", chart.layers).length, 0);
  removeChartItems(chart, [{kind: "art", id: "p"}]);
  assert.deepEqual(chart.imageAssets, []);
});

test("discard broken artwork references and malformed stroke coordinates", () => {
  const chart = sanitizeChart({...data, imageAssets: [{id:"a", png:"invalid"}], strokes:[{...data.strokes[0], points:[0,0,1]}]});
  assert.deepEqual(chart.artwork, []);
  assert.deepEqual(chart.strokes, []);
});

test("device changes carry embedded images, placements, edits and strokes", () => {
  const source = createWorkspace(), target = structuredClone(source);
  const shadow = createShadow(source);
  const sync = () => applyOps(target, diffWorkspace(shadow, source), {check:true});
  Object.assign(source.charts[0], structuredClone(data));
  sync();
  assert.deepEqual(target.charts[0].imageAssets, data.imageAssets);
  assert.deepEqual(target.charts[0].artwork, data.artwork);
  assert.deepEqual(target.charts[0].strokes, data.strokes);
  source.charts[0].artwork[0].rotation = 90;
  sync();
  assert.equal(target.charts[0].artwork[0].rotation, 90);
});

test("phone deleting artwork does not strip shared PNG when desktop duplicated or edited it", () => {
  // Scenario A: phone deletes original artwork while desktop duplicates it.
  const desktop = createWorkspace();
  Object.assign(desktop.charts[0], structuredClone(data));
  desktop.charts[0].artwork[0].locked = false;
  const phone = structuredClone(desktop);
  const phoneShadow = createShadow(phone);

  desktop.charts[0].artwork.push({ ...structuredClone(desktop.charts[0].artwork[0]), id: "p2", lon: 12 });
  removeChartItems(phone.charts[0], [{ kind: "art", id: "p" }]);
  assert.deepEqual(phone.charts[0].imageAssets, []);

  const opsA = diffWorkspace(phoneShadow, phone);
  applyOps(desktop, opsA, { check: true });
  const reloadedA = sanitizeChart(desktop.charts[0]);
  assert.equal(reloadedA.artwork.length, 1);
  assert.equal(reloadedA.artwork[0].id, "p2");
  assert.equal(reloadedA.imageAssets.length, 1);
  assert.equal(reloadedA.imageAssets[0].id, "a");

  // Scenario B: phone deletes artwork while desktop edits it.
  const desktopB = createWorkspace();
  Object.assign(desktopB.charts[0], structuredClone(data));
  desktopB.charts[0].artwork[0].locked = false;
  const phoneB = structuredClone(desktopB);
  const phoneShadowB = createShadow(phoneB);

  desktopB.charts[0].artwork[0].rotation = 90;
  removeChartItems(phoneB.charts[0], [{ kind: "art", id: "p" }]);

  const opsB = diffWorkspace(phoneShadowB, phoneB);
  const { conflicts } = applyOps(desktopB, opsB, { check: true });
  assert.ok(conflicts.some((c) => c.op.list === "artwork" && c.op.id === "p"));
  const reloadedB = sanitizeChart(desktopB.charts[0]);
  assert.equal(reloadedB.artwork.length, 1);
  assert.equal(reloadedB.artwork[0].id, "p");
  assert.equal(reloadedB.imageAssets.length, 1);
  assert.equal(reloadedB.imageAssets[0].id, "a");
});

test("a grouped drawing retains its name and parts through chart reload", () => {
  const strokes = ["a","b"].map(id => ({ ...data.strokes[0], id, groupId: "pair", name: "Compass" }));
  const chart = sanitizeChart({ strokes });
  assert.deepEqual(chart.strokes.map(s => [s.groupId,s.name]), [["pair","Compass"],["pair","Compass"]]);
});

test("the oil appearance survives reload, keeps hard edges and leaves transparency alone", () => {
  const chart = sanitizeChart({ ...data, artwork: [{ ...data.artwork[0], style: "oil" }] });
  assert.equal(sanitizeChart(chart).artwork[0].style, "oil");
  const width = 64, height = 64, picture = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    picture.fill(x < width / 2 ? 30 : 220, i, i + 3);
    picture[i + 3] = y * 4;
  }
  const oil = oilPaint(picture.slice(), width, height);
  const row = (height / 2) * width * 4;
  assert.ok(oil.every((value, i) => i % 4 !== 3 || value === picture[i]), "alpha changed");
  assert.ok(oil.some((value, i) => i % 4 !== 3 && value !== picture[i]), "colours unchanged");
  assert.ok(oil[row + (width / 2 - 2) * 4] < 100 && oil[row + (width / 2 + 1) * 4] > 150, "edge blurred");
});
