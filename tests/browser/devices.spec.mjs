// The desktop page as the phone companion's hub: devices get the charts when they join, their changes apply
// outside the desktop's undo history, and every change goes out to them.
import { test, expect } from "./harness.mjs";

const sync = (page) => page.evaluate(() => window.__host.sync);
const emit = (page, message) => page.evaluate((message) => window.__host.emit(message), message);
// Read from the host's copy, which exists once anything has been saved.
const savedName = (page) => page.evaluate(() => window.__host.workspace?.charts?.[0]?.name);
const broadcasts = async (page) => (await sync(page)).filter((entry) => entry.type === "sync-broadcast").flatMap((entry) => entry.ops);

test("Game Link keeps the save's islands separate from parchment content", async ({ chartroom, page }) => {
  await chartroom.open(null, { devices: true });
  await emit(page, { type: "game-joined" });
  const send = (message) => emit(page, { type: "game-message", message });
  const layout = { kind: "scrambled", islandOffsets: Array(200).fill(9000) };
  const original = { type: "game-chart", gameId: "test", itemId: 1, chart: {
    name: "Original", features: [{ id: "mine", name: "Mine", lat: 30, lon: 1 }],
    segments: [{ id: "line", lat: 30, lon: 1, end: { lat: 31, lon: 2 }, color: "blue" }]
  } };
  await send({ ...original, layout });
  const first = await chartroom.chart();
  expect(first.gameRef.layout).toEqual(layout);
  expect(first.recording).toBeNull();
  await send({ ...original, itemId: 2, chart: { name: "Found" } });
  expect((await chartroom.chart()).id).toBe("game:test:2");
  await send({ type: "game-ops", chartId: "game:test:2", ops: [], layout });
  expect((await chartroom.chart()).gameRef.layout).toEqual(layout);
  const echoedGameRef = (await sync(page)).some((entry) =>
    entry.message?.type === "game-ops" && entry.message.ops?.some((op) => op.op === "field" && op.key === "gameRef"));
  expect(echoedGameRef).toBe(false);
  await send({ type: "game-active-chart", chartId: first.id });
  expect(await chartroom.chart()).toEqual(first);
  await emit(page, { type: "game-left" });
  await emit(page, { type: "game-joined" });
  await send({ ...original, chart: { ...original.chart, name: "Changed" } });
  await page.locator('#game-conflict-form button[value="game"]').click();
  const changed = await chartroom.chart();
  expect(changed.gameRef.layout).toEqual(layout);
  expect(changed.features).toEqual(first.features);
  expect(changed.segments).toEqual(first.segments);
  await send({ ...original, layout: { kind: "vanilla" } });
  await page.locator('#game-conflict-form button[value="desktop"]').click();
  expect((await chartroom.chart()).gameRef.layout).toEqual({ kind: "vanilla" });
  expect((await sync(page)).find((entry) => entry.message?.type === "game-replace").message.chart.name).toBe("Changed");
});

test("a Chartroom at Sea without the navigator's track doesn't make a chart that has one differ", async ({ chartroom, page }) => {
  const navigatorTrack = [{ id: "leg-1", t: 105, day: "4", time: "09:00", fromLat: 30, fromLon: 1, lat: 30.3, lon: 1.2, heading: 10, knots: 5, hours: 1, error: 0.75 }];
  const chart = { id: "game:test:1", name: "Main", gameRef: { gameId: "test", itemId: 1 }, navigatorTrack };
  await chartroom.open({ version: 3, activeChartId: chart.id, charts: [chart] }, { devices: true });
  await emit(page, { type: "game-joined" });
  const send = (list) => emit(page, { type: "game-message", message: { type: "game-chart", gameId: "test", itemId: 1, chart: { name: "Main", ...list } } });
  await send({});
  await expect(page.locator("#game-conflict-dialog")).toBeHidden();
  expect((await chartroom.chart()).navigatorTrack).toHaveLength(1);
  // One that has the list with nothing in it was cleared in the game, so it does differ.
  await send({ navigatorTrack: [] });
  await expect(page.locator("#game-conflict-dialog")).toBeVisible();
});

test("legs recorded before desktop knew of the navigator's track join its chart without a conflict", async ({ chartroom, page }) => {
  const leg = { id: "leg-1", t: 105, day: "4", time: "09:00", fromLat: 30, fromLon: 1, lat: 30.3, lon: 1.2, heading: 10, knots: 5, hours: 1, error: 0.75 };
  await chartroom.open({ version: 3, activeChartId: "game:test:1", charts: [{ id: "game:test:1", name: "Main", gameRef: { gameId: "test", itemId: 1 } }] }, { devices: true });
  await emit(page, { type: "game-joined" });
  await emit(page, { type: "game-message", message: { type: "game-chart", gameId: "test", itemId: 1, chart: { name: "Main", navigatorTrack: [leg] } } });
  await expect(page.locator("#game-conflict-dialog")).toBeHidden();
  expect((await chartroom.chart()).navigatorTrack).toEqual([leg]);
});

for (const conflict of [null, "game", "desktop"]) {
  test(`items hidden from the list while the game is closed reach it on reconnecting, ${conflict ? `after choosing ${conflict}` : "without a conflict"}`, async ({ chartroom, page }) => {
    await chartroom.open(null, { devices: true });
    const send = (message) => emit(page, { type: "game-message", message });
    const original = { type: "game-chart", gameId: "test", itemId: 1, chart: { name: "Main", features: [
      { id: "one", name: "One", lat: 30, lon: 1 }, { id: "two", name: "Two", lat: 31, lon: 1 }, { id: "three", name: "Three", lat: 32, lon: 1, unlisted: true }] } };
    await emit(page, { type: "game-joined" });
    await send(original);
    await emit(page, { type: "game-left" });
    await chartroom.items().filter({ hasText: "One" }).click();
    await page.locator("#hide-from-list").click();
    await expect(chartroom.items()).toHaveCount(1);
    // Remembered over a restart, though nothing else on the chart can change.
    expect((await chartroom.chart()).pendingUnlisted).toEqual({ "feature:one": true });
    await page.reload();
    await expect(chartroom.items()).toHaveCount(1);
    const before = (await sync(page)).length;
    await emit(page, { type: "game-joined" });
    await send(conflict ? { ...original, chart: { ...original.chart, name: "Renamed" } } : original);
    if (conflict) {
      await expect(page.locator("#game-conflict-dialog")).toBeVisible();
      await expect(chartroom.items()).toHaveCount(1); // still hidden while the question is open
    }
    if (conflict) await page.locator(`#game-conflict-form button[value="${conflict}"]`).click();
    else await expect(page.locator("#game-conflict-dialog")).toBeHidden();
    const ops = async () => (await sync(page)).slice(before).filter((entry) => entry.message?.type === "game-ops").flatMap((entry) => entry.message.ops);
    if (conflict === "desktop") {
      const sent = (await sync(page)).slice(before).find((entry) => entry.message?.type === "game-replace").message.chart;
      expect(sent.features.map((feature) => feature.unlisted === true)).toEqual([true, false, true]);
      expect(sent.pendingUnlisted).toBeUndefined();
    } else await expect.poll(async () => (await ops()).map((op) => [op.op, op.item?.id, op.item?.unlisted])).toEqual([["put", "one", true]]);
    const chart = await chartroom.chart();
    expect(chart.pendingUnlisted).toBeUndefined();
    expect(chart.features.map((feature) => feature.unlisted === true)).toEqual([true, false, true]);
    // A change made in the game while desktop was away is taken without asking, and saved.
    if (conflict) return;
    await emit(page, { type: "game-left" });
    await emit(page, { type: "game-joined" });
    await send({ ...original, chart: { ...original.chart, features: original.chart.features.map((feature) => ({ ...feature, unlisted: feature.id === "two" })) } });
    await expect(page.locator("#game-conflict-dialog")).toBeHidden();
    await expect.poll(async () => (await chartroom.chart()).features.map((feature) => feature.unlisted === true)).toEqual([false, true, false]);
  });
}

test("scrambled layout survives clearing recording, malformed or missing layouts, and switching to a found chart", async ({ chartroom, page }) => {
  const offsets = [9000, -18000];
  const layout = { kind: "scrambled", islandOffsets: offsets };
  const features = [{ id: "mine", name: "Mine", lat: 30, lon: 1 }];
  const segments = [{ id: "line", lat: 30, lon: 1, end: { lat: 31, lon: 2 }, color: "blue" }];
  const seedChart = {
    id: "game:test:1", name: "Main", gameRef: { gameId: "test", itemId: 1 },
    layers: { vanillaMap: true },
    recording: { game: "save-1", world: { kind: "scrambled" }, islandOffsets: offsets },
    features, segments, updatedAt: "2026-01-01T00:00:00.000Z"
  };
  await chartroom.open({ version: 3, activeChartId: "game:test:1", charts: [seedChart] }, { devices: true });
  await emit(page, { type: "device-joined", deviceId: "phone" });
  await emit(page, { type: "game-joined" });
  const send = (message) => emit(page, { type: "game-message", message });

  // Older game chart without layout or recording opens a conflict; accepting game promotes legacy recording offsets.
  await send({ type: "game-chart", gameId: "test", itemId: 1, chart: { name: "Main", features, segments, recording: null } });
  await page.locator('#game-conflict-form button[value="game"]').click();
  let main = await chartroom.chart();
  expect(main.gameRef.layout).toEqual(layout);
  expect(main.recording).toBeNull();
  expect(main.features).toMatchObject(features);
  expect(main.segments).toMatchObject(segments);

  // Syncing a found shipwreck chart (no recording) switches active chart while both keep scrambled islands.
  await send({ type: "game-chart", gameId: "test", itemId: 2, layout, chart: { name: "Shipwreck", features: [{ id: "wreck", name: "Wreck", lat: 32, lon: 2 }] } });
  expect((await chartroom.chart()).id).toBe("game:test:2");
  expect((await chartroom.chart()).gameRef.layout).toEqual(layout);
  await send({ type: "game-active-chart", chartId: "game:test:1" });
  expect((await chartroom.chart()).id).toBe("game:test:1");

  // Null or malformed layout updates must leave the confirmed scrambled layout intact.
  const savesBefore = await page.evaluate(() => window.__host.saves);
  const updatedBefore = (await chartroom.chart()).updatedAt;
  await send({ type: "game-ops", chartId: "game:test:1", ops: [], layout: null });
  await send({ type: "game-ops", chartId: "game:test:1", ops: [], layout: { kind: "scrambled", islandOffsets: [] } });
  expect((await chartroom.chart()).gameRef.layout).toEqual(layout);
  expect((await chartroom.chart()).updatedAt).toBe(updatedBefore);
  expect(await page.evaluate(() => window.__host.saves)).toBe(savesBefore);

  // A valid layout-only update persists once, forwards to paired devices, bumps nothing in content, and does not echo gameRef to the game.
  const updatedLayout = { kind: "scrambled", islandOffsets: [18000, -9000] };
  await send({ type: "game-ops", chartId: "game:test:1", ops: [], layout: updatedLayout });
  main = await chartroom.chart();
  expect(main.gameRef.layout).toEqual(updatedLayout);
  expect(main.updatedAt).toBe(updatedBefore);
  expect(await page.evaluate(() => window.__host.saves)).toBe(savesBefore + 1);
  await expect.poll(async () => (await broadcasts(page)).some((op) => op.op === "field" && op.key === "gameRef" && op.value?.layout?.islandOffsets?.[0] === 18000)).toBe(true);
  const echoedGameRef = (await sync(page)).some((entry) =>
    entry.message?.type === "game-ops" && entry.message.ops?.some((op) => op.op === "field" && op.key === "gameRef"));
  expect(echoedGameRef).toBe(false);

  // A layout-only update while a conflict is pending updates the chart's map regardless of the player's choice.
  await emit(page, { type: "game-left" });
  await emit(page, { type: "game-joined" });
  await send({ type: "game-chart", gameId: "test", itemId: 1, chart: { name: "Main edited", features, segments } });
  await send({ type: "game-ops", chartId: "game:test:1", ops: [], layout });
  await page.locator('#game-conflict-form button[value="desktop"]').click();
  expect((await chartroom.chart()).gameRef.layout).toEqual(layout);
  expect((await chartroom.chart()).features).toMatchObject(features);
  expect((await chartroom.chart()).segments).toMatchObject(segments);
});

test("legacy linked chart keeps scrambled layout when a game-ops batch clears recording before layout arrives", async ({ chartroom, page }) => {
  const offsets = [9000, -18000];
  const features = [{ id: "mine", name: "Mine", lat: 30, lon: 1 }];
  const seedChart = {
    id: "game:test:1", name: "Main", gameRef: { gameId: "test", itemId: 1 },
    layers: { vanillaMap: true },
    recording: { game: "save-1", world: { kind: "scrambled" }, islandOffsets: offsets },
    features
  };
  await chartroom.open({ version: 3, activeChartId: "game:test:1", charts: [seedChart] }, { devices: true });
  await emit(page, { type: "game-joined" });
  const send = (message) => emit(page, { type: "game-message", message });
  // Same content with recording matches silently (no layout sent yet).
  await send({ type: "game-chart", gameId: "test", itemId: 1, chart: { name: "Main", features, recording: seedChart.recording } });
  await send({ type: "game-ops", chartId: "game:test:1", ops: [{ op: "field", chartId: "game:test:1", key: "recording", value: null, base: seedChart.recording }] });
  const after = await chartroom.chart();
  expect(after.recording).toBeNull();
  expect(after.gameRef.layout).toEqual({ kind: "scrambled", islandOffsets: offsets });
  expect(after.features).toMatchObject(features);
});

async function join(chartroom, page) {
  await chartroom.open(null, { devices: true });
  await emit(page, { type: "device-joined", deviceId: "phone" });
  await expect.poll(async () => (await sync(page)).find((entry) => entry.message?.type === "workspace")?.deviceId).toBe("phone");
  return (await sync(page)).find((entry) => entry.message?.type === "workspace").message.workspace.activeChartId;
}

test("a joining phone gets the charts, and the desktop's edits go out to it", async ({ chartroom, page }) => {
  await join(chartroom, page);
  await chartroom.press("l");
  await chartroom.clickChart(400, 300);
  await expect.poll(async () => (await broadcasts(page)).filter((op) => op.op === "put" && op.list === "features").length).toBe(1);
});

test("a phone's note shows on the desktop, survives the desktop's undo, and is confirmed", async ({ chartroom, page }) => {
  const chartId = await join(chartroom, page);
  // The desktop places a location, then the phone adds a note.
  await chartroom.press("l");
  await chartroom.clickChart(400, 300);
  await expect.poll(async () => (await chartroom.chart()).features.length).toBe(1);
  const note = { id: "note-phone", lat: 20, lon: 5, text: "Seen from the phone" };
  await emit(page, { type: "device-message", deviceId: "phone", message: { type: "ops", batch: 1, ops: [{ op: "put", chartId, list: "notes", item: note, base: null, after: null }] } });
  await expect.poll(async () => (await sync(page)).find((entry) => entry.message?.type === "ack")?.message).toEqual({ type: "ack", batch: 1, conflicts: [] });
  expect((await chartroom.chart()).notes.map((entry) => entry.text)).toEqual(["Seen from the phone"]);
  // Undo takes back the desktop's own location only.
  await chartroom.press("Control+z");
  const chart = await chartroom.chart();
  expect(chart.features).toEqual([]);
  expect(chart.notes.map((entry) => entry.text)).toEqual(["Seen from the phone"]);
  expect((await broadcasts(page)).some((op) => op.op === "remove" && op.list === "features")).toBe(true);
});

test("a phone's change to something the desktop changed since is answered as a conflict", async ({ chartroom, page }) => {
  const chartId = await join(chartroom, page);
  const ops = (name, base) => [{ op: "field", chartId, key: "name", value: name, base }];
  await emit(page, { type: "device-message", deviceId: "phone", message: { type: "ops", batch: 1, ops: ops("Phone sea", "My Scrambled Sea") } });
  await expect.poll(() => savedName(page)).toBe("Phone sea");
  await emit(page, { type: "device-message", deviceId: "phone", message: { type: "ops", batch: 2, ops: ops("Stale sea", "My Scrambled Sea") } });
  await expect.poll(async () => (await sync(page)).find((entry) => entry.message?.batch === 2)?.message.conflicts[0]?.current).toBe("Phone sea");
  expect(await savedName(page)).toBe("Phone sea");
});

test("positions the desktop follows reach the phone, and a phone that leaves gets nothing more", async ({ chartroom, page }) => {
  await join(chartroom, page);
  await page.locator('.app-menu[data-menu="voyage"] > summary').click();
  await page.locator("#follow-track-cv").click();
  await expect.poll(async () => (await broadcasts(page)).filter((op) => op.list === "track").length).toBe(2);
  await emit(page, { type: "device-left", deviceId: "phone" });
  const before = (await sync(page)).length;
  await chartroom.press("l");
  await chartroom.clickChart(400, 300);
  await expect.poll(async () => (await chartroom.chart()).features.length).toBe(1);
  expect((await sync(page)).length).toBe(before);
});

test("the Phones and tablets dialog turns devices on, shows the code to scan and lists paired devices", async ({ chartroom, page }) => {
  await chartroom.open(null, { devices: true });
  await page.locator('.app-menu[data-menu="file"] > summary').click();
  await page.locator("#open-devices").click();
  await page.locator("#devices-enabled").check();
  await expect.poll(() => chartroom.messages()).toContain("devices-enable");
  const qr = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  await emit(page, { type: "devices-state", enabled: true, running: true, addresses: ["192.168.1.20"], devices: [], pairing: null });
  await page.locator("#devices-connect").click();
  await expect.poll(() => chartroom.messages()).toContain("devices-pair");
  await emit(page, {
    type: "devices-state", enabled: true, running: true, addresses: ["192.168.1.20"],
    devices: [{ id: "device-1", name: "Android phone", lastSeen: new Date().toISOString(), connected: true }],
    pairing: { code: "123456", url: "http://192.168.1.20:47821/#pair=123456", address: "192.168.1.20", qr }
  });
  await expect(page.locator("#devices-code")).toHaveText("123456");
  await expect(page.locator("#devices-url")).toHaveText("http://192.168.1.20:47821/");
  await expect(page.locator("#devices-list li")).toContainText("Connected");
  await page.locator("#devices-list button").click();
  await expect.poll(() => chartroom.messages()).toContain("devices-remove");
  await page.locator("#devices-form button[type=submit]").click();
  await expect.poll(() => chartroom.messages()).toContain("devices-pair-stop");
});

test("a batch a phone sends again after a lost answer is confirmed but not applied twice", async ({ chartroom, page }) => {
  const chartId = await join(chartroom, page);
  const message = { type: "ops", batch: "b1", ops: [{ op: "field", chartId, key: "name", value: "Phone sea", base: "My Scrambled Sea" }] };
  await emit(page, { type: "device-message", deviceId: "phone", message });
  await expect.poll(() => savedName(page)).toBe("Phone sea");
  await page.evaluate(() => { document.querySelector("#chart-settings").click(); });
  await page.locator("#dialog-chart-name").fill("Desktop sea");
  await page.locator("#chart-form button[type=submit]").click();
  await expect.poll(() => savedName(page)).toBe("Desktop sea");
  await emit(page, { type: "device-message", deviceId: "phone", message });
  await expect.poll(async () => (await sync(page)).filter((entry) => entry.message?.type === "ack").length).toBe(2);
  expect((await sync(page)).filter((entry) => entry.message?.type === "ack").at(-1).message.conflicts).toEqual([]);
  expect(await savedName(page)).toBe("Desktop sea");
});

test("a phone can answer the question about missing positions, which then closes here", async ({ chartroom, page }) => {
  const line = (hour, lat) => `{"type":"position","day":3,"hour":${hour},"lat":${lat},"lon":0.5}
`;
  const runs = [line(9, 40) + line(9.5, 40.01) + line(10, 40.02) + line(10.5, 40.03), line(11, 40.04)];
  await chartroom.open(null, { devices: true, recording: { name: "slot1.jsonl", runs } });
  await emit(page, { type: "device-joined", deviceId: "phone" });
  await page.locator('.app-menu[data-menu="voyage"] > summary').click();
  await page.locator("#paste-track").click();
  await page.locator("#paste-text").fill(line(9, 40) + line(9.5, 40.01));
  await page.locator("#paste-form button.primary").click();
  await page.locator('.app-menu[data-menu="voyage"] > summary').click();
  await page.locator("#follow-track").click();
  await expect(page.locator("#missing-dialog")).toBeVisible();
  await expect.poll(async () => (await sync(page)).find((entry) => entry.message?.type === "missing")?.message.text).toContain("1 position was recorded");
  await emit(page, { type: "device-message", deviceId: "phone", message: { type: "missing-answer", add: true } });
  await expect(page.locator("#missing-dialog")).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__host.workspace?.charts?.[0]?.track?.length ?? 0)).toBe(5);
  await expect.poll(async () => (await sync(page)).filter((entry) => entry.message?.type === "missing").at(-1).message.text).toBe(null);
});
