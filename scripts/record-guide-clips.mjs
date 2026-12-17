// Records focused, human-paced, captioned WebP guide clips from desktop Sailwind Chartroom using Playwright + ffmpeg.
// Usage: node scripts/record-guide-clips.mjs
import { chromium } from "@playwright/test";
import http from "node:http";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = join(root, "assets", "guide");
const tmpDir = join(root, ".local", "guide-clips-tmp");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8"
};

function startServer() {
  return new Promise((resolveServer) => {
    const server = http.createServer(async (req, res) => {
      try {
        const clean = decodeURIComponent((req.url || "/").split("?")[0]);
        const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
        const file = resolve(root, rel);
        if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
        const data = await readFile(file);
        res.writeHead(200, { "Content-Type": MIME[extname(file).toLowerCase()] || "application/octet-stream" });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function openFreshPage(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__skipFirstRunTutorial = true;
    localStorage.clear();
    localStorage.setItem("sailwind-chartroom:v1", JSON.stringify({
      settings: { theme: "dark", appearance: "dark", tutorialSeen: true }
    }));
  });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForSelector("#chart-canvas");
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = `
      #guide-caption {
        position: fixed;
        left: 50%;
        bottom: 18px;
        transform: translateX(-50%);
        z-index: 99999;
        padding: 10px 20px;
        border-radius: 10px;
        background: rgba(16, 23, 28, 0.90);
        color: #f6f2e8;
        font: 600 18px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
        letter-spacing: 0.01em;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
        border: 1px solid rgba(255, 255, 255, 0.16);
        pointer-events: none;
        white-space: nowrap;
      }
      #guide-cursor {
        position: fixed;
        left: 0;
        top: 0;
        z-index: 100001;
        pointer-events: none;
        display: none;
        filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
      }
      #guide-ripple {
        position: fixed;
        width: 28px;
        height: 28px;
        margin: -14px 0 0 -14px;
        border-radius: 50%;
        border: 3px solid rgba(232, 92, 54, 0.9);
        background: rgba(232, 92, 54, 0.22);
        z-index: 100000;
        pointer-events: none;
        display: none;
      }
    `;
    document.head.appendChild(style);
    const caption = document.createElement("div");
    caption.id = "guide-caption";
    caption.hidden = true;
    document.body.appendChild(caption);

    const ripple = document.createElement("div");
    ripple.id = "guide-ripple";
    document.body.appendChild(ripple);

    const cursor = document.createElement("div");
    cursor.id = "guide-cursor";
    cursor.innerHTML = `<svg width="26" height="30" viewBox="0 0 26 30" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 2L2 24L7.8 18.6L12.4 27.6L16.2 25.6L11.6 16.8L19.8 16.2L2 2Z" fill="#FFFFFF" stroke="#111111" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
    document.body.appendChild(cursor);
  });
  await page.waitForTimeout(250);
  return { context, page };
}

function encodeWebp(frameDir, webpPath, fps = 10) {
  execFileSync("ffmpeg", [
    "-y",
    "-framerate", String(fps),
    "-i", join(frameDir, "frame_%04d.png"),
    "-vf", "scale=960:-1:flags=lanczos",
    "-vcodec", "libwebp_anim",
    "-lossless", "0",
    "-compression_level", "5",
    "-q:v", "76",
    "-loop", "0",
    "-an",
    webpPath
  ], { stdio: "inherit" });
}

async function zoomCanvas(page, pt, steps = 10) {
  const [cx, cy] = pt(0.5, 0.5);
  await page.mouse.move(cx, cy);
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, -180);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(150);
}

async function placeSilentLocation(page, pt, fx, fy, name) {
  await page.locator('[data-mode="location"]').click();
  const [x, y] = pt(fx, fy);
  await page.mouse.click(x, y);
  const input = page.locator("#feature-name");
  await input.fill(name);
  await input.press("Enter");
  await page.waitForTimeout(150);
}

async function recordClip(browser, url, name, setup, scenario) {
  const only = process.argv.slice(2);
  if (only.length > 0 && !only.includes(name)) return;
  const frameDir = join(tmpDir, name);
  await mkdir(frameDir, { recursive: true });
  const { context, page } = await openFreshPage(browser, url);
  const canvas = await page.locator("#chart-canvas").boundingBox();
  const pt = (fx, fy) => [Math.round(canvas.x + canvas.width * fx), Math.round(canvas.y + canvas.height * fy)];

  if (setup) await setup(page, pt);

  let index = 0;
  let curX = Math.round(canvas.x + canvas.width * 0.5);
  let curY = Math.round(canvas.y + canvas.height * 0.5);

  const snap = async (frames = 1) => {
    const buf = await page.screenshot({ type: "png" });
    for (let i = 0; i < frames; i++) {
      index += 1;
      await writeFile(join(frameDir, `frame_${String(index).padStart(4, "0")}.png`), buf);
    }
  };

  const setCaption = async (text) => {
    await page.evaluate((t) => {
      const el = document.getElementById("guide-caption");
      el.textContent = t || "";
      el.hidden = !t;
    }, text);
  };

  const showCursor = async (x, y, ripple = false) => {
    curX = x;
    curY = y;
    await page.evaluate(({ cx, cy, showRipple }) => {
      const c = document.getElementById("guide-cursor");
      c.style.display = "block";
      c.style.left = `${cx - 2}px`;
      c.style.top = `${cy - 2}px`;
      const r = document.getElementById("guide-ripple");
      r.style.display = showRipple ? "block" : "none";
      r.style.left = `${cx}px`;
      r.style.top = `${cy}px`;
    }, { cx: x, cy: y, showRipple: ripple });
  };

  const moveTo = async (tx, ty, steps = 8) => {
    const sx = curX, sy = curY;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const nx = Math.round(sx + (tx - sx) * t);
      const ny = Math.round(sy + (ty - sy) * t);
      await page.mouse.move(nx, ny);
      await showCursor(nx, ny, false);
      await snap(1);
    }
  };

  const clickAt = async (tx, ty, holdAfter = 8) => {
    await moveTo(tx, ty, 7);
    await showCursor(tx, ty, true);
    await page.mouse.click(tx, ty);
    await snap(2);
    await showCursor(tx, ty, false);
    await snap(holdAfter);
  };

  const clickLocator = async (selector, holdAfter = 8) => {
    const loc = page.locator(selector);
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    const tx = Math.round(box.x + box.width / 2);
    const ty = Math.round(box.y + box.height / 2);
    await moveTo(tx, ty, 7);
    await showCursor(tx, ty, true);
    await loc.click();
    await snap(2);
    await showCursor(tx, ty, false);
    await snap(holdAfter);
  };

  const smoothDrag = async (x1, y1, x2, y2, steps = 16, holdAfter = 14) => {
    await moveTo(x1, y1, 7);
    await showCursor(x1, y1, true);
    await page.mouse.down();
    await snap(2);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const nx = Math.round(x1 + (x2 - x1) * t);
      const ny = Math.round(y1 + (y2 - y1) * t);
      await page.mouse.move(nx, ny);
      await showCursor(nx, ny, true);
      await snap(1);
    }
    await page.mouse.up();
    await showCursor(x2, y2, false);
    await snap(holdAfter);
  };

  const typeInto = async (selector, text, { pressEnter = true, holdAfter = 14, framesPerChar = 2 } = {}) => {
    const loc = page.locator(selector);
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (box) await moveTo(Math.round(box.x + box.width * 0.4), Math.round(box.y + box.height / 2), 6);
    await loc.fill("");
    let acc = "";
    for (let i = 0; i < text.length; i++) {
      acc += text[i];
      await loc.fill(acc);
      await snap(framesPerChar);
    }
    if (pressEnter) await loc.press("Enter");
    await snap(holdAfter);
  };

  const h = { pt, snap, setCaption, moveTo, clickAt, clickLocator, smoothDrag, typeInto, showCursor };
  await scenario(page, h);
  await snap(25); // 2.5s hold on final state before looping

  await context.close();
  const webpPath = join(outDir, `${name}.webp`);
  encodeWebp(frameDir, webpPath, 10);
  console.log(`Recorded ${webpPath} (${index} frames, ${(index / 10).toFixed(1)}s)`);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  await rm(tmpDir, { recursive: true, force: true });
  const { server, url } = await startServer();
  const browser = await chromium.launch({ channel: "msedge" });

  try {
    // 1. Adding a location zoomed in so the island outline appears clearly without filling the whole screen (~12s).
    await recordClip(
      browser,
      url,
      "locations-and-islands",
      async (page, pt) => {
        await zoomCanvas(page, pt, 18);
      },
      async (page, h) => {
        await h.setCaption("1. Pick Add location (L) and click the chart");
        await h.snap(10);
        await h.clickLocator('[data-mode="location"]', 8);
        const [ax, ay] = h.pt(0.48, 0.50);
        await h.clickAt(ax, ay, 10);

        await h.setCaption("2. Type a Sailwind island name to attach its outline");
        await h.typeInto("#feature-name", "Gold Rock City", { holdAfter: 20, framesPerChar: 2 });
      }
    );

    // 2. Measuring and plotting a route between existing ports (~14s).
    await recordClip(
      browser,
      url,
      "measure-and-route",
      async (page, pt) => {
        await placeSilentLocation(page, pt, 0.28, 0.58, "Gold Rock City");
        await placeSilentLocation(page, pt, 0.70, 0.36, "Fort Aestrin");
        await page.locator('[data-mode="select"]').click();
      },
      async (page, h) => {
        const [ax, ay] = h.pt(0.28, 0.58);
        const [bx, by] = h.pt(0.70, 0.36);
        const [mx, my] = h.pt(0.50, 0.42);

        await h.setCaption("1. Drag with Measure (M) to check bearing and distance");
        await h.snap(10);
        await h.clickLocator('[data-mode="measure"]', 8);
        await h.smoothDrag(ax, ay, bx, by, 16, 18);

        await h.setCaption("2. Use Plot route (R) to click waypoints and see passage time");
        await h.clickLocator('[data-mode="route"]', 8);
        await h.clickAt(ax, ay, 8);
        await h.clickAt(mx, my, 8);
        await h.clickAt(bx, by, 12);
      }
    );

    // 3. Rough area + overlapping Search areas from two already-charted ports (~17s).
    await recordClip(
      browser,
      url,
      "search-areas",
      async (page, pt) => {
        await placeSilentLocation(page, pt, 0.28, 0.64, "Port A");
        await placeSilentLocation(page, pt, 0.66, 0.66, "Port B");
        await page.locator('[data-mode="select"]').click();
      },
      async (page, h) => {
        const [ax, ay] = h.pt(0.28, 0.64);
        const [bx, by] = h.pt(0.66, 0.66);
        const [rx, ry] = h.pt(0.20, 0.34);
        const [rx2, ry2] = h.pt(0.29, 0.34);
        const [t1x, t1y] = h.pt(0.49, 0.34);
        const [t2x, t2y] = h.pt(0.47, 0.35);

        await h.setCaption("1. Use Rough area (A) for a general distance guess");
        await h.snap(10);
        await h.clickLocator('[data-mode="area"]', 8);
        await h.smoothDrag(rx, ry, rx2, ry2, 14, 16);

        await h.setCaption("2. Use Search area (S) when a mission gives a direction");
        await h.clickLocator('[data-mode="search"]', 8);
        await h.smoothDrag(ax, ay, t1x, t1y, 16, 16);

        await h.setCaption("3. Overlap a second Search area to narrow down the island");
        await h.smoothDrag(bx, by, t2x, t2y, 16, 14);
      }
    );

    // 4. Dead reckoning framed to ~2x2 degrees around the port and both chained legs (~20s).
    await recordClip(
      browser,
      url,
      "dead-reckoning",
      async (page, pt) => {
        await zoomCanvas(page, pt, 16);
        await placeSilentLocation(page, pt, 0.24, 0.72, "Gold Rock City");
        await page.locator('[data-mode="select"]').click();
      },
      async (page, h) => {
        const [ax, ay] = h.pt(0.24, 0.72);

        await h.setCaption("1. Pick Dead reckoning (D) and click your starting port");
        await h.snap(10);
        await h.clickLocator('[data-mode="dr"]', 8);
        await h.clickAt(ax, ay, 10);

        await h.setCaption("2. Enter course, speed, and hours sailed, then plot");
        await h.typeInto("#dr-course", "NE", { pressEnter: false, holdAfter: 4, framesPerChar: 3 });
        await h.typeInto("#dr-speed", "6", { pressEnter: false, holdAfter: 4, framesPerChar: 3 });
        await h.typeInto("#dr-hours", "12", { pressEnter: false, holdAfter: 6, framesPerChar: 3 });
        await h.clickLocator('#dr-plot-form button[type="submit"]', 20);

        await h.setCaption("3. Plot another leg to chain positions as uncertainty grows");
        await h.typeInto("#dr-course", "065", { pressEnter: false, holdAfter: 4, framesPerChar: 3 });
        await h.typeInto("#dr-hours", "10", { pressEnter: false, holdAfter: 6, framesPerChar: 3 });
        await h.clickLocator('#dr-plot-form button[type="submit"]', 16);
      }
    );
  } finally {
    await browser.close();
    server.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
