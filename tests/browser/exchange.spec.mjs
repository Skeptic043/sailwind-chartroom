import { test, expect } from "./harness.mjs";
import { decode } from "../../src/exchange-png.mjs";

test("editable PNG exports isolate grouped strokes and reopen as drawings and charts", async ({chartroom,page}) => {
  await chartroom.open();
  await chartroom.press("p");
  for (const y of [180,260,340]) await chartroom.dragChart({x:170,y},{x:300,y:y+30});
  await page.evaluate(async()=>{
    const {selectItem,activeChart}=await import("/src/state.mjs");
    selectItem("stroke",activeChart().strokes[0].id);
    selectItem("stroke",activeChart().strokes[1].id,{additive:true});
  });
  async function menu(name,id) {
    await page.locator('[data-menu="'+name+'"] summary').click();
    await page.locator("#"+id).click();
  }
  // One stroke hidden from the list doesn't hide the drawing it joins.
  await page.evaluate(async()=>{ const {activeChart,commit}=await import("/src/state.mjs"); commit(()=>{ activeChart().strokes[0].unlisted=true; }); });
  await menu("edit","group-drawing");
  const parts=(await chartroom.chart()).strokes;
  expect(parts.some(part=>part.unlisted)).toBe(false);
  expect(parts[0].groupId).toBeTruthy();
  expect(parts[1].groupId).toBe(parts[0].groupId);
  for (const kind of ["drawing","chart"]) {
    const suffix = kind==="chart"?"chart-png":kind;
    await menu("file","export-"+suffix);
    await expect(page.locator("#exchange-preview")).toBeVisible();
    await page.locator("#exchange-accept").click();
    await expect.poll(()=>page.evaluate(()=>window.__host.exports.length)).toBe(kind==="drawing"?1:2);
    const png=Buffer.from(await page.evaluate(()=>window.__host.exports.at(-1).contents),"base64");
    const {data}=decode(png,kind);
    if (kind==="drawing") {
      expect(Object.keys(data)).toEqual(["strokes"]);
      expect(data.strokes).toHaveLength(2);
      expect(data.strokes[0].groupId).toBeUndefined();
    } else expect(data.strokes).toHaveLength(5);
    const chooser=page.waitForEvent("filechooser");
    await menu("file","import-"+suffix);
    await (await chooser).setFiles({name:"test.png",mimeType:"image/png",buffer:png});
    await page.locator("#exchange-accept").click();
    if (kind==="drawing") {
      // Placement starts after the dialog's close event; clicking earlier would draw a dot instead.
      await expect(page.locator("#toast")).toHaveText(/Click to place/);
      await chartroom.clickChart(320,350);
    } else await expect.poll(async()=>(await chartroom.saved()).charts.length).toBe(2);
    await expect.poll(async()=>(await chartroom.chart()).strokes.length).toBe(5);
  }
});

test("image-only chart remains visible without editable metadata", async ({chartroom,page}) => {
  await chartroom.open();
  await page.locator('[data-menu="file"] summary').click();
  await page.locator("#export-chart-png").click();
  await page.locator("#exchange-editable").uncheck();
  await expect.poll(()=>page.locator("#exchange-preview").evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await page.locator("#exchange-accept").click();
  await expect.poll(()=>page.evaluate(()=>window.__host.exports.length)).toBe(1);
  const png=Buffer.from(await page.evaluate(()=>window.__host.exports[0].contents),"base64");
  expect(()=>decode(png,"chart")).toThrow(/no editable/);
  png[30]^=1;
  expect(()=>decode(png,"chart")).toThrow(/Invalid/);
});
