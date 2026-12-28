import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("/workspace/webkit-test/node_modules/playwright");

const pubDir = "/workspace/thermemap/public";
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const filePath = path.join(pubDir, urlPath === "/" ? "index.html" : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({ headless: true, executablePath: "/usr/bin/google-chrome" });

try {
  // === DESKTOP (1280x800) ===
  const dCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const dPage = await dCtx.newPage();
  const dErrors = [];
  dPage.on("console", (m) => { if (m.type() === "error") dErrors.push(m.text()); });
  dPage.on("pageerror", (e) => dErrors.push(String(e)));

  await dPage.goto(baseUrl, { waitUntil: "networkidle" });
  await dPage.waitForSelector(".bath-marker", { timeout: 10000 });
  await dPage.waitForTimeout(1200); // let map tiles finish rendering

  const totalPins = await dPage.locator(".bath-marker").count();
  const totalCards = await dPage.locator(".bath-card").count();
  const dOverflow = await dPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

  // Test filtering: Country CH -> Rating 4.4+ -> Mountain View
  await dPage.click('[data-country="CH"]');
  const chPins = await dPage.locator(".bath-marker").count();
  await dPage.click('[data-rating="4.4"]');
  const ch44Pins = await dPage.locator(".bath-marker").count();
  await dPage.click('[data-feature="mountainView"]');
  const ch44MtnPins = await dPage.locator(".bath-marker").count();

  // Reset filters
  await dPage.click("#resetFiltersBtn");
  const resetPins = await dPage.locator(".bath-marker").count();

  // Test sort dropdown
  await dPage.selectOption("#sortSelect", "value");
  const firstValueTitle = await dPage.locator(".bath-card .bc-title").first().textContent();
  await dPage.selectOption("#sortSelect", "rating");

  // Click Tamina Therme card to open Detail Card and screenshot desktop with detail card open
  await dPage.locator(".bath-card", { hasText: "Tamina Therme" }).click();
  await dPage.waitForSelector("#detailView:not(.hidden)");
  await dPage.evaluate(() => { /* keep overview zoom for screenshot */ });
  await dPage.waitForTimeout(1000);
  const detailHeading = await dPage.locator("#detailView h2").textContent();
  await dPage.screenshot({ path: "/workspace/thermemap/screenshots/desktop.png" });

  console.log("DESKTOP:", JSON.stringify({ totalPins, totalCards, chPins, ch44Pins, ch44MtnPins, resetPins, firstValueTitle, detailHeading, dOverflow, errors: dErrors }));
  await dCtx.close();

  // === MOBILE (390x844 iPhone) ===
  const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mPage = await mCtx.newPage();
  const mErrors = [];
  mPage.on("console", (m) => { if (m.type() === "error") mErrors.push(m.text()); });
  mPage.on("pageerror", (e) => mErrors.push(String(e)));

  await mPage.goto(baseUrl, { waitUntil: "networkidle" });
  await mPage.waitForSelector(".bath-marker", { timeout: 10000 });
  await mPage.waitForTimeout(1200);

  const mTotalPins = await mPage.locator(".bath-marker").count();
  const mOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

  // Open mobile filter drawer, filter by Switzerland, close drawer
  await mPage.click("#mobileFilterBtn");
  await mPage.waitForSelector("#filterBar.mobile-open");
  await mPage.click('[data-country="CH"]');
  const mChPins = await mPage.locator(".bath-marker").count();
  await mPage.click("#resetFiltersBtn");
  await mPage.click("#mobileFilterBtn");

  // Open mobile bottom sheet, click first bath to open Detail Card
  await mPage.click("#sheetToggleBtn");
  await mPage.waitForSelector("#sheet.open");
  await mPage.locator(".bath-card").first().click();
  await mPage.waitForSelector("#detailView:not(.hidden)");
  await mPage.waitForTimeout(800);
  const mDetailHeading = await mPage.locator("#detailView h2").textContent();
  await mPage.screenshot({ path: "/workspace/thermemap/screenshots/mobile.png" });

  console.log("MOBILE:", JSON.stringify({ mTotalPins, mChPins, mDetailHeading, mOverflow, errors: mErrors }));
  await mCtx.close();
} finally {
  await browser.close();
  server.close();
}
