import { test, expect } from "./harness.mjs";

test("vertical tool rail stays visible when the left panel is hidden and can expand", async ({ chartroom, page }) => {
  await chartroom.open();
  await expect(page.locator(".tool-rail")).toBeVisible();
  await expect(page.locator(".tool-rail .tool")).toHaveCount(12);

  const leftBefore = await page.locator(".left-panel").boundingBox();
  await page.locator("#toggle-tool-rail").click();
  await expect(page.locator("body")).toHaveClass(/tools-expanded/);
  const leftAfter = await page.locator(".left-panel").boundingBox();
  expect(leftAfter.x).toBeGreaterThan(leftBefore.x + 100);
  await page.locator("#toggle-tool-rail").click();
  await expect(page.locator("body")).not.toHaveClass(/tools-expanded/);

  await page.locator("#show-left-panel").click();
  await expect(page.locator("body")).toHaveClass(/left-panel-hidden/);
  await expect(page.locator(".tool-rail")).toBeVisible();
  await expect(page.locator('.tool-rail .tool[data-mode="measure"]')).toBeVisible();

  await page.locator('.tool-rail .tool[data-mode="measure"]').click();
  await expect(page.locator('.tool-rail .tool[data-mode="measure"]')).toHaveClass(/active/);
  await expect(page.locator("#active-tool-name")).toHaveText("Measure");
});

test("measure wind breakdown shows only when a wind layer is enabled and uses knots for Climate", async ({ chartroom, page }) => {
  await chartroom.open({
    version: 4,
    activeChartId: "chart-wind-test",
    charts: [{
      id: "chart-wind-test",
      name: "Wind Test",
      view: { lat: 31, lon: -2, zoom: 40 },
      layers: { tradeWinds: false, expandedWinds: false, climateWinds: false },
      segments: [{ id: "m1", lat: 31, lon: -6, end: { lat: 31, lon: 2 }, color: "red" }]
    }]
  });

  await chartroom.items().first().click();
  await expect(page.locator("#measure-inspector")).toBeVisible();
  await expect(page.locator("#measure-wind")).toBeHidden();

  await page.locator('details[data-menu="map"] summary').click();
  await page.locator("#layer-trade-winds").check();
  await expect(page.locator("#measure-wind")).toBeVisible();
  await expect(page.locator("#measure-wind")).toContainText("Trade winds");
  await expect(page.locator("#measure-wind")).toContainText("Downwind");
  await expect(page.locator("#measure-wind")).toContainText("50%");

  await page.locator("#layer-climate-winds").check();
  await expect(page.locator("#measure-wind")).toContainText("Climate winds");
  await expect(page.locator("#measure-wind")).toContainText("kn");
  const winterText = await page.locator("#measure-wind").textContent();

  await page.locator("#climate-winds-day").fill("46");
  await page.locator("#climate-winds-day").dispatchEvent("input");
  const summerText = await page.locator("#measure-wind").textContent();
  expect(summerText).not.toEqual(winterText);
});

test("tool bar can sit at top as a horizontal icon-only bar", async ({ chartroom, page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await chartroom.open({
    version: 4,
    settings: { toolbarPosition: "top", overlay: { shown: true, x: 0.02, y: 0.0 }, routePanel: { shown: true, x: 1.0, y: 0.0 } },
    activeChartId: "chart-top-bar",
    charts: [{
      id: "chart-top-bar",
      name: "Top Bar",
      route: [{ id: "r1", lat: 31, lon: -6 }, { id: "r2", lat: 31, lon: 2 }]
    }]
  });
  await expect(page.locator("body")).toHaveClass(/toolbar-top/);
  await expect(page.locator("#toggle-tool-rail")).toBeHidden();
  await expect(page.locator("#show-tool-rail")).toBeVisible();
  const topRail = await page.locator(".tool-rail").boundingBox();
  const topLeft = await page.locator(".left-panel").boundingBox();
  const stage = await page.locator(".chart-stage").boundingBox();
  const hotkeys = await page.locator("#key-overlay").boundingBox();
  const route = await page.locator("#route-summary").boundingBox();
  expect(topRail.width).toBeGreaterThan(topRail.height * 4);
  expect(topRail.width).toBeLessThan(stage.width + 2);
  expect(Math.abs(topRail.x - stage.x)).toBeLessThan(2);
  expect(topLeft.x).toBeLessThan(2);
  expect(Math.abs(topLeft.y - stage.y)).toBeLessThan(2);
  expect(Math.abs(topRail.y - stage.y)).toBeLessThan(2);
  expect(hotkeys.y).toBeGreaterThanOrEqual(topRail.y + topRail.height);
  expect(route.y).toBeLessThan(topRail.y + topRail.height);

  await page.locator("#show-tool-rail").click();
  await expect(page.locator(".tool-rail")).toBeHidden();
  await page.locator("#show-tool-rail").click();
  await expect(page.locator(".tool-rail")).toBeVisible();
});

test("tool bar can sit at bottom as a horizontal icon-only bar", async ({ chartroom, page }) => {
  await chartroom.open({
    version: 4,
    settings: { toolbarPosition: "bottom", overlay: { shown: true, x: 0.02, y: 1.0 } },
    activeChartId: "chart-bottom-bar",
    charts: [{ id: "chart-bottom-bar", name: "Bottom Bar" }]
  });
  await expect(page.locator("body")).toHaveClass(/toolbar-bottom/);
  await expect(page.locator("#toggle-tool-rail")).toBeHidden();
  await expect(page.locator("#show-tool-rail")).toBeVisible();
  const bottomRail = await page.locator(".tool-rail").boundingBox();
  const bottomLeft = await page.locator(".left-panel").boundingBox();
  const stage = await page.locator(".chart-stage").boundingBox();
  const hotkeys = await page.locator("#key-overlay").boundingBox();
  expect(bottomRail.width).toBeGreaterThan(bottomRail.height * 4);
  expect(bottomRail.width).toBeLessThan(stage.width + 2);
  expect(bottomRail.x - stage.x).toBeLessThan(16);
  expect(bottomLeft.x).toBeLessThan(2);
  expect(Math.abs(bottomLeft.height - stage.height)).toBeLessThan(2);
  expect(Math.abs((bottomRail.y + bottomRail.height) - (stage.y + stage.height))).toBeLessThan(2);
  expect(hotkeys.y + hotkeys.height).toBeLessThanOrEqual(bottomRail.y + 1);
});

test("right-click Dead reckoning opens the Dead reckoning panel at the clicked spot", async ({ chartroom, page }) => {
  await chartroom.open({
    version: 4,
    settings: { rightClickTool: "dr" },
    activeChartId: "chart-rc-dr",
    charts: [{ id: "chart-rc-dr", name: "Right-Click DR" }]
  });
  await expect(page.locator("#dr-panel")).toBeHidden();
  const box = await page.locator("#chart-canvas").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
  await expect(page.locator("#dr-panel")).toBeVisible();
  await expect(page.locator("#active-tool-name")).toHaveText("Dead reckoning");
});
