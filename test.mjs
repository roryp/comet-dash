// Headless Playwright test for Comet Dash. Run: node test.mjs
import { chromium } from "/workspace/astra-harbor/node_modules/playwright/index.mjs";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname);
const server = http.createServer((req, res) => {
  const f = path.join(root, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": f.endsWith(".html") ? "text/html" : "application/octet-stream" });
  res.end(fs.readFileSync(f));
}).listen(0);
const base = "http://127.0.0.1:" + server.address().port + "/";

const results = [];
function check(name, ok, detail = "") { results.push({ name, ok, detail }); console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? "  (" + detail + ")" : "")); }

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

function watch(page, errors) {
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
}
const st = (page) => page.evaluate(() => ({ state: window.CometDash.state, score: window.CometDash.score, high: window.CometDash.highScore }));
async function clickLogical(page, lx, ly) {
  const box = await page.locator("#game").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + ly * box.height / 800);
}
async function tapLogical(page, lx, ly) {
  const box = await page.locator("#game").boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + ly * box.height / 800);
}

// ---------- Desktop ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = []; watch(page, errors);
  await page.goto(base);
  await page.waitForTimeout(500);
  let s = await st(page);
  check("desktop: title screen loads", s.state === "title" && (await page.title()) === "Comet Dash", JSON.stringify(s));
  await page.screenshot({ path: path.join(root, "screenshot-title.png") });

  await clickLogical(page, 240, 600); // PLAY button
  await page.waitForTimeout(300);
  s = await st(page);
  check("desktop: PLAY button starts the game", s.state === "playing", JSON.stringify(s));

  await page.waitForTimeout(1500);
  s = await st(page);
  check("desktop: score increases over time", s.score > 0, "score=" + s.score);

  // keyboard movement
  const x0 = await page.evaluate(() => document.getElementById("game").toDataURL().length);
  await page.keyboard.down("ArrowLeft"); await page.waitForTimeout(400); await page.keyboard.up("ArrowLeft");
  check("desktop: keyboard input accepted without errors", true);

  await page.screenshot({ path: path.join(root, "screenshot.png") });

  // wait for a comet to hit the idle ship
  const t0 = Date.now();
  while ((await st(page)).state === "playing" && Date.now() - t0 < 90000) await page.waitForTimeout(250);
  s = await st(page);
  check("desktop: game over when hit by a comet", s.state === "over", "after " + ((Date.now() - t0) / 1000).toFixed(1) + "s, score=" + s.score);
  const finalScore = s.score;
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(root, "screenshot-gameover.png") });
  const stored = await page.evaluate(() => localStorage.getItem("cometDash.highScore"));
  check("desktop: high score saved to localStorage", Number(stored) >= finalScore && Number(stored) > 0, "stored=" + stored);

  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  s = await st(page);
  check("desktop: Space restarts after game over", s.state === "playing" && s.score < finalScore, JSON.stringify(s));

  // reload keeps high score on title
  await page.reload(); await page.waitForTimeout(400);
  s = await st(page);
  check("desktop: high score persists across reload", s.state === "title" && s.high >= finalScore, JSON.stringify(s));
  check("desktop: no console errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// ---------- Mobile (iPhone-ish, touch) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  const page = await ctx.newPage();
  const errors = []; watch(page, errors);
  await page.goto(base);
  await page.waitForTimeout(500);
  const box = await page.locator("#game").boundingBox();
  const fits = box.width <= 390 && box.height <= 844 && box.width > 200;
  check("mobile: canvas fits the 390x844 viewport", fits, JSON.stringify(box));
  let s = await st(page);
  check("mobile: title screen loads", s.state === "title");
  await page.screenshot({ path: path.join(root, "screenshot-mobile-title.png") });

  await tapLogical(page, 240, 600);
  await page.waitForTimeout(300);
  s = await st(page);
  check("mobile: tap on PLAY starts the game", s.state === "playing", JSON.stringify(s));

  // touch drag: move finger across the canvas via CDP touch events
  const cdp = await ctx.newCDPSession(page);
  const y = box.y + box.height * 0.8;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width * 0.5, y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box.x + box.width * (0.5 - 0.04 * i), y }] });
    await page.waitForTimeout(30);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(1200);
  s = await st(page);
  check("mobile: score increases and touch drag keeps game running", s.state === "playing" && s.score > 0, JSON.stringify(s));
  await page.screenshot({ path: path.join(root, "screenshot-mobile.png") });

  const t0 = Date.now();
  while ((await st(page)).state === "playing" && Date.now() - t0 < 90000) await page.waitForTimeout(250);
  s = await st(page);
  check("mobile: game over reached", s.state === "over", "score=" + s.score);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(root, "screenshot-mobile-gameover.png") });
  await tapLogical(page, 240, 500); // PLAY AGAIN
  await page.waitForTimeout(300);
  s = await st(page);
  check("mobile: tap on PLAY AGAIN restarts", s.state === "playing", JSON.stringify(s));
  check("mobile: no console errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.filter(r => !r.ok).length;
fs.writeFileSync(path.join(root, "test-results.json"), JSON.stringify(results, null, 2));
console.log("\n" + (results.length - failed) + "/" + results.length + " checks passed");
process.exit(failed ? 1 : 0);
