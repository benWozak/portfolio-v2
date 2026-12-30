// Drives headless Chrome over the DevTools protocol: sweeps a cursor path across
// the page in real time and saves screenshots, so a cursor-driven canvas effect
// can be checked without a person at the mouse.
//
// Usage: node shoot.mjs <url> <outPrefix> [dark|light] [width] [height] [scrollY]
// Writes <outPrefix>-moving.png, -end.png, -after1500.png and -after4000.png.
// With scrollY the page is scrolled there before the sweep, and right after -end
// it scrolls SCROLL_STEP further under the live trail and writes -scrolled.png.
// Needs Node 22 (global WebSocket) and Google Chrome in /Applications.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, outPrefix, theme = 'dark', W = '1440', H = '900', scrollY] = process.argv.slice(2);
if (!url || !outPrefix) {
  console.error('Usage: node shoot.mjs <url> <outPrefix> [dark|light] [width] [height] [scrollY]');
  process.exit(1);
}

const SCROLL_STEP = 220;
const port = 9300 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'fxshot-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  `--window-size=${W},${H}`, '--hide-scrollbars', '--no-first-run', '--enable-unsafe-swiftshader',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function debuggerUrl() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []);
    const page = list.find((t) => t.type === 'page');
    if (page) return page.webSocketDebuggerUrl;
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

try {
  const ws = new WebSocket(await debuggerUrl());
  await new Promise((resolve) => (ws.onopen = resolve));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) { pending.get(data.id)(data.result ?? data); pending.delete(data.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const callId = ++id;
    pending.set(callId, resolve);
    ws.send(JSON.stringify({ id: callId, method, params }));
  });
  const shot = async (name) => {
    const result = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${outPrefix}-${name}.png`, Buffer.from(result.data, 'base64'));
  };
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: false });
  // The site follows the system theme by default, so emulating the media feature picks the theme.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
  await send('Page.navigate', { url });

  // The site's canvas is marked data-cursor-background and keeps the default 300px
  // backing width until its engine has started. Pages without it just get a short wait.
  let ready = 'no data-cursor-background canvas; waited 1.5s';
  await sleep(1500);
  for (let attempt = 0; attempt < 60; attempt++) {
    const width = await evaluate("document.querySelector('[data-cursor-background]')?.width ?? null");
    if (width === null) break;
    if (width !== 300) { ready = `engine started (canvas ${width}px wide)`; await sleep(300); break; }
    ready = 'canvas found but the engine never started';
    await sleep(250);
  }

  const scrollTo = (top) => evaluate(`window.scrollTo({ top: ${top}, behavior: 'instant' })`);
  if (scrollY) {
    await scrollTo(+scrollY);
    // Long enough for a section that has just come into view to fade in.
    await sleep(2500);
  }

  // A hand-like path: an S-curve across the hero, then down towards the tiles.
  const w = +W, h = +H, start = Date.now(), DURATION = 3200;
  let tookMoving = false;
  while (Date.now() - start < DURATION) {
    const u = (Date.now() - start) / DURATION;
    const x = w * (0.12 + 0.76 * u) + 60 * Math.sin(u * 9);
    const y = h * (0.30 + 0.34 * Math.sin(u * 5.2) + 0.22 * u);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    if (!tookMoving && u > 0.62) { tookMoving = true; await shot('moving'); }
    await sleep(12);
  }
  await shot('end');
  if (scrollY) {
    await scrollTo(+scrollY + SCROLL_STEP);
    await sleep(100);
    await shot('scrolled');
  }
  await sleep(1500);
  await shot('after1500');
  await sleep(2500);
  await shot('after4000');
  console.log(`${theme}: ${ready}`);
  ws.close();
} finally {
  chrome.kill();
}
