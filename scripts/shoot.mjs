// Review screenshots with real device emulation, over the DevTools protocol.
// A plain `chrome --headless --window-size=390,…` lays the page out at Chrome's minimum
// window width (~500px) and crops it, so phone captures come out clipped.
//
// Usage: node scripts/shoot.mjs <out-dir> <width>x<height> <name>=<url>[::<js>] [ … ]
// The optional `::<js>` runs after load and before the shot — for dismissing a dialog
// that opens on first visit, or putting a screen into the state worth capturing.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [outDir, size, ...shots] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 500);
mkdirSync(outDir, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), `lw-shoot-${port}`)}`, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(path) {
  for (let i = 0; i < 50; i++) {
    try {
      return await (await fetch(`http://127.0.0.1:${port}${path}`)).json();
    } catch {
      await sleep(200);
    }
  }
  throw new Error('Chrome did not start');
}

try {
  const targets = await json('/json/list');
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });

  const mobile = width < 768;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.enable');

  for (const spec of shots) {
    const eq = spec.indexOf('=');
    const name = spec.slice(0, eq);
    const rest = spec.slice(eq + 1);
    const sep = rest.indexOf('::');
    const url = sep === -1 ? rest : rest.slice(0, sep);
    const after = sep === -1 ? null : rest.slice(sep + 2);
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url });
    await sleep(3500); // app boot, API round trips, fonts, entrance motion settling
    if (after) {
      await send('Runtime.evaluate', { expression: after, awaitPromise: true });
      await sleep(900); // the state change has its own transition
    }
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(outDir, name), Buffer.from(data, 'base64'));
    console.log(`${name.padEnd(30)} ${width}x${height} @2x`);
  }
  ws.close();
} finally {
  chrome.kill();
}
