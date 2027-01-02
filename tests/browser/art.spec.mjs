import { test, expect } from "./harness.mjs";

test("tool grouping and independent artwork and drawing visibility", async ({ chartroom, page }) => {
  await chartroom.open();
  expect(await page.locator(".tool-grid .tool").evaluateAll(buttons => buttons.map(b => b.dataset.mode)))
    .toEqual("select location measure dr area route search encounter note wind draw art".split(" "));
  await expect(page.locator('[data-mode="art"] b')).toHaveCount(0);
  await page.locator('[data-menu="view"] summary').click();
  await page.locator("#layer-artwork").uncheck();
  expect((await chartroom.chart()).layers).toMatchObject({ artwork: false, drawings: true });
  await page.locator("#layer-drawings").uncheck();
  await page.locator("#layer-artwork").check();
  expect((await chartroom.chart()).layers).toMatchObject({ artwork: true, drawings: false });
});

test("a freehand drag is one edit, selectable and erasable", async ({ chartroom, page }) => {
  await chartroom.open();
  await chartroom.press("p");
  await expect(page.locator('[data-art="color"]')).toHaveValue("#337bc7");
  await expect(page.locator("#inspector-host #art-heading")).toHaveText("Draw");
  await expect(page.locator("#art-picker")).toContainText("Fountain pen");
  async function choose(group, id) {
    const section = page.locator('[data-group="' + group + '"]');
    if (!(await section.evaluate(d => d.open))) await section.locator("summary").click();
    await section.locator('[data-brush="' + id + '"]').click();
  }
  await choose("Pencil", "graphite");
  await chartroom.dragChart({ x: 170, y: 220 }, { x: 300, y: 270 });
  expect((await chartroom.chart()).strokes).toHaveLength(1);
  expect((await chartroom.chart()).strokes[0].brush).toBe("graphite");
  await page.locator("#item-filter").selectOption("stroke");
  await expect(page.locator("#feature-list .kind-stroke")).toHaveCount(1);
  await chartroom.press("Control+z");
  expect((await chartroom.chart()).strokes).toHaveLength(0);
  await chartroom.press("Control+Shift+z");
  await chartroom.press("v");
  await chartroom.clickChart(235, 245);
  await expect(page.locator("#art-heading")).toHaveText("Stroke");
  const pixels = () => page.locator("#chart-canvas").evaluate(c => c.toDataURL());
  const pencil = await pixels();
  await choose("Ink", "calligraphy");
  const ink = await pixels();
  expect(ink === pencil).toBe(false);
  await choose("Texture", "splatter");
  expect((await pixels()) === ink).toBe(false);
  await choose("Pencil", "graphite");
  expect((await pixels()) === pencil).toBe(true);
  await page.locator('[data-mode="draw"]').click();
  await expect(page.getByLabel("Pin to view")).toBeHidden();
  await page.locator("#art-erase").click();
  await chartroom.clickChart(235, 265);
  expect((await chartroom.chart()).strokes).toHaveLength(1);
  await page.locator("#art-reach").fill("26");
  await chartroom.clickChart(235, 265);
  expect((await chartroom.chart()).strokes).toHaveLength(0);
  await chartroom.press("Control+z");
  expect((await chartroom.chart()).strokes).toHaveLength(1);
});

test("import, style, duplicate and reload a single embedded image", async ({ chartroom, page }) => {
  await chartroom.open();
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({ name: "Flag.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
  await expect(page.locator("#art-pending")).toContainText("Flag");
  await chartroom.clickChart(250, 300);
  await chartroom.dragChart({ x:320, y:370 }, { x:350, y:400 });
  await expect(page.locator('[data-art="width"]')).toBeHidden();
  expect((await chartroom.chart()).artwork[0].width).toBe(200);
  await chartroom.dragChart({ x:250, y:176 }, { x:374, y:300 });
  await expect(page.locator('[data-art="rotation"]')).toHaveValue("90");
  await page.locator("#item-filter").selectOption("art");
  await expect(page.locator("#feature-list .kind-art")).toHaveCount(1);
  await page.locator('[data-art="style"]').selectOption("ink");
  const sample = () => page.locator("#chart-canvas").evaluate(c => {
    const scale = c.width / c.getBoundingClientRect().width;
    return [...c.getContext("2d").getImageData(250*scale, 300*scale, 1, 1).data];
  });
  const input = (key, value) => page.locator('[data-art="' + key + '"]').evaluate((el, value) => {
    el.value = value;
    el.dispatchEvent(new Event("input"));
  }, value);
  await input("color", "#ff0000");
  await expect.poll(sample).toEqual([255, 0, 0, 255]);
  await page.locator('[data-art="color"]').dispatchEvent("change");
  await input("opacity", "70");
  await input("opacity", "20");
  await expect.poll(sample).not.toEqual([255, 0, 0, 255]);
  expect((await chartroom.chart()).artwork[0].opacity).toBe(100);
  await page.locator('[data-art="opacity"]').dispatchEvent("change");
  expect((await chartroom.chart()).artwork[0].opacity).toBe(20);
  await chartroom.press("Control+z");
  expect((await chartroom.chart()).artwork[0].opacity).toBe(100);
  await page.locator("#feature-list .kind-art .feature-row-main").click();
  await page.locator("#feature-list .kind-art .feature-row-main").click();
  await page.locator('[data-art="style"]').selectOption("parchment");
  const fixed = page.getByLabel("Pin to view");
  const box = await fixed.boundingBox();
  const row = await fixed.locator("..").boundingBox();
  expect(box.width).toBeLessThan(25);
  expect(Math.abs(box.y + box.height / 2 - row.y - row.height / 2)).toBeLessThan(2);
  await fixed.check();
  await page.locator("#art-copy").click();
  expect((await chartroom.chart()).imageAssets).toHaveLength(1);
  await page.reload();
  const chart = await chartroom.chart();
  expect(chart.artwork.map(({ width, fixed, rotation, screenX, screenY }) => ({
    width, fixed, rotation, hasScreen: typeof screenX === "number" && typeof screenY === "number"
  }))).toEqual([
    { width: 480, fixed: true, rotation: 90, hasScreen: true },
    { width: 480, fixed: true, rotation: 90, hasScreen: true }
  ]);
  const before = chart.artwork[0];
  await chartroom.dragChart({ x: 300, y: 300 }, { x: 420, y: 380 });
  const after = (await chartroom.chart()).artwork[0];
  expect(after.screenX).toBe(before.screenX);
  expect(after.screenY).toBe(before.screenY);
  expect(chart.artwork.map((a) => a.style)).toEqual(["parchment","parchment"]);
});

test("drop a JPEG and paste a PNG at the selected resolutions", async ({ chartroom, page }) => {
  await chartroom.open();
  const send = (paste) => page.evaluate(async (paste) => {
    const source = document.createElement("canvas");
    source.width = 1600;
    source.height = 800;
    const type = paste ? "image/png" : "image/jpeg";
    const blob = await new Promise((resolve) => source.toBlob(resolve, type));
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], paste ? "Flag.png" : "Ship.jpg", {type}));
    const target = document.querySelector("#chart-canvas");
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(paste
      ? new ClipboardEvent("paste", {bubbles:true, clipboardData:transfer})
      : new DragEvent("drop", {dataTransfer:transfer, clientX:rect.x+150, clientY:rect.y+210}));
  }, paste);
  await send(false);
  await expect(page.locator('[data-art="name"]')).toHaveValue("Ship");
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-quality").selectOption("1024");
  await send(true);
  await expect(page.locator("#art-pending")).toContainText("Flag");
  await chartroom.clickChart(300, 300);
  const chart = await chartroom.chart();
  const sizes = chart.imageAssets.map(({png}) => {
    const bytes = Buffer.from(png,"base64");
    return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  });
  expect(sizes).toEqual([[512,256],[1024,512]]);
});

test("brush library previews each recipe and keeps favourites after reload", async ({ chartroom, page }) => {
  await chartroom.open();
  await chartroom.press("p");
  const preview = () => page.locator("#art-sample").evaluate(c => c.toDataURL());
  const initial = await preview();
  await page.locator('[data-art="width"]').fill("14");
  expect(await preview()).not.toBe(initial);
  await expect(page.locator("#art-groups")).toBeVisible();
  const samples = await page.locator("#art-groups canvas").evaluateAll(nodes => nodes.map(c => c.toDataURL()));
  expect(samples.length).toBe(16);
  expect(new Set(samples).size).toBe(16);
  await page.getByRole("button", { name: "Favourite Fine liner" }).click();
  await expect.poll(async () => (await chartroom.saved()).settings.favouriteBrushes).toEqual(["fine"]);
  await page.reload();
  await chartroom.press("p");
  await page.locator('[data-group="Favourites"] [data-brush="fine"]').click();
  await expect(page.locator("#art-picker")).toContainText("Fine liner");
});

test("Draw marks on press, saves a single dot, and keeps chart thickness across zoom", async ({ chartroom, page }) => {
  await chartroom.open();
  await chartroom.press("p");
  const canvas = page.locator("#chart-canvas"), box = await canvas.boundingBox();
  const photo = () => canvas.evaluate(c => c.toDataURL());
  await page.mouse.move(box.x+200, box.y+200);
  const empty = await photo();
  await page.mouse.down();
  await expect.poll(photo, { timeout: 1500 }).not.toBe(empty);
  await page.mouse.up();
  const [dot] = (await chartroom.chart()).strokes;
  expect(dot.points).toEqual([0,0]);
  await chartroom.press("Control+z");
  expect((await chartroom.chart()).strokes).toHaveLength(0);
  await chartroom.press("Control+Shift+z");
  await canvas.dispatchEvent("wheel", { deltaY: -260, clientX: box.x+200, clientY: box.y+200 });
  await chartroom.dragChart({ x: 320, y: 250 }, { x: 400, y: 300 });
  const chart = await chartroom.chart();
  expect(chart.view.zoom).toBeGreaterThan(dot.baseZoom);
  expect(chart.strokes[1].baseZoom).toBeCloseTo(chart.view.zoom);
  await page.reload();
  await expect(page.locator("#app-version")).toBeVisible();
  await chartroom.press("v");
  await chartroom.clickChart(200,200);
  await expect(page.locator("#art-heading")).toHaveText("Stroke");
});

test("Draw places brush choices below the controls and offers a highlighter", async ({ chartroom, page }) => {
  await chartroom.open();
  await chartroom.press("p");
  const picker = page.locator("#art-picker");
  for (const field of ["color", "width", "opacity"]) {
    const input = page.locator('[data-art="' + field + '"]');
    expect((await input.boundingBox()).y).toBeLessThan((await picker.boundingBox()).y);
  }
  await page.locator('[data-group="Ink"]').getByRole("button", { name: "Highlighter", exact: true }).click();
  await expect(page.locator('[data-brush="highlighter"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-brush="fountain"]')).toBeVisible();
  await chartroom.clickChart(190, 240);
  expect((await chartroom.chart()).strokes[0].brush).toBe("highlighter");
});

test("import WebP, GIF and BMP artwork and reject oversized headers", async ({ chartroom, page }) => {
  await chartroom.open();
  await page.locator('[data-mode="art"]').click();

  // Lossy WebP generated by canvas, dropped with empty MIME type to verify magic-byte sniffing.
  await page.evaluate(async () => {
    const source = document.createElement("canvas");
    source.width = 1600;
    source.height = 800;
    const blob = await new Promise((resolve) => source.toBlob(resolve, "image/webp"));
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], "Compass.webp", { type: "" }));
    const target = document.querySelector("#chart-canvas");
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, clientX: rect.x + 150, clientY: rect.y + 210 }));
  });
  await expect(page.locator('[data-art="name"]')).toHaveValue("Compass");

  // Lossless VP8L WebP via file input.
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({
    name: "Rose.webp",
    mimeType: "image/webp",
    buffer: Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=", "base64")
  });
  await expect(page.locator("#art-pending")).toContainText("Rose");
  await chartroom.clickChart(220, 260);

  // GIF89a via file input.
  const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({ name: "Banner.gif", mimeType: "image/gif", buffer: gif });
  await expect(page.locator("#art-pending")).toContainText("Banner");
  await chartroom.clickChart(260, 260);

  // 24-bit BMP via file input.
  const bmp = Buffer.alloc(58);
  bmp.write("BM", 0, "ascii");
  bmp.writeUInt32LE(58, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(1, 18);
  bmp.writeInt32LE(1, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp[56] = 0xff;
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({ name: "Crest.bmp", mimeType: "image/bmp", buffer: bmp });
  await expect(page.locator("#art-pending")).toContainText("Crest");
  await chartroom.clickChart(300, 260);

  const chart = await chartroom.chart();
  expect(chart.artwork.map((a) => a.name)).toEqual(["Compass", "Rose", "Banner", "Crest"]);
  const sizes = chart.imageAssets.map(({ png }) => {
    const bytes = Buffer.from(png, "base64");
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  });
  expect(sizes[0]).toEqual([512, 256]);
  expect(sizes.slice(1).every(([w, h]) => w === 1 && h === 1)).toBe(true);

  // Oversized GIF header (> 8192 px) is rejected before decode.
  const hugeGif = Buffer.from(gif);
  hugeGif.writeUInt16LE(9000, 6);
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({ name: "Huge.gif", mimeType: "image/gif", buffer: hugeGif });
  await expect(page.locator("#toast")).toContainText("8192 px");
  expect((await chartroom.chart()).artwork).toHaveLength(4);
});

test("artwork ink colour saves when clicking directly onto the chart", async ({ chartroom, page }) => {
  await chartroom.open();
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({ name: "Flag.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
  await chartroom.clickChart(250, 300);
  await page.locator('[data-art="style"]').selectOption("ink");
  await page.locator('[data-art="color"]').evaluate((el) => {
    el.focus();
    el.value = "#12ab34";
    el.dispatchEvent(new Event("input"));
  });
  // Clicking empty sea deselects before a native color picker's change event can fire.
  await chartroom.clickChart(80, 80);
  await page.locator('[data-art="color"]').dispatchEvent("change");
  expect((await chartroom.chart()).artwork[0].color).toBe("#12ab34");
  await chartroom.press("Control+z");
  expect((await chartroom.chart()).artwork[0].color).toBe("#382718");
});

test("Add Art shows a cursor preview on the chart and right-click cancels placement", async ({ chartroom, page }) => {
  await chartroom.open();
  await page.locator('[data-mode="art"]').click();
  await page.locator("#art-file").setInputFiles({ name: "Flag.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
  await expect(page.locator("#art-pending")).toContainText("Flag");
  const canvas = page.locator("#chart-canvas"), box = await canvas.boundingBox();
  const photo = () => canvas.evaluate(c => c.toDataURL());
  const before = await photo();
  await page.mouse.move(box.x + 240, box.y + 240);
  await expect.poll(photo).not.toBe(before);
  await page.mouse.click(box.x + 240, box.y + 240, { button: "right" });
  await expect(page.locator("#art-pending")).toHaveText("");
  expect(await chartroom.saved()).toBeNull();
  await expect(page.locator("#art-import")).toBeVisible();
});
