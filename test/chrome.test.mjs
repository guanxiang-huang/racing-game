// EMBERLINE GP — headless Chrome test + screenshot driver.
// Serves game/ locally, drives the installed Chrome over CDP with Node's
// built-in WebSocket, and:
//   1. loads the game, counts console errors and network requests (every
//      request must be localhost or a data: URI — zero external ones);
//   2. plays it with real key events: the car must accelerate, move along
//      the track, and the lap counter must advance when it crosses the line;
//   3. opens each ?shot= scene from shots.json and saves a real render as
//      screenshots/<name> (JPEG, 1280x720, under 256 KiB).
//   node test/chrome.test.mjs [--shoot-only]
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = '/home/hatch/workspace/.chrome/chrome-linux64/chrome';
const PORT = 8092;
const CDP_PORT = 9334;
const PROFILE = '/tmp/emberline-chrome-profile';
const shootOnly = process.argv.includes('--shoot-only');

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${detail}`); }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { const res = await fetch(url); if (res.ok) return true; } catch { /* not up yet */ }
    await sleep(200);
  }
  return false;
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    };
  }
  ready() { return new Promise((res) => { this.ws.onopen = res; }); }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(fn) { this.listeners.push(fn); }
}

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${PROFILE}`,
  '--window-size=1280,720', '--hide-scrollbars',
  'about:blank',
], { stdio: 'ignore' });

let exitCode = 0;
try {
  check('local server starts', await waitFor(`http://127.0.0.1:${PORT}/index.html`));
  check('chrome devtools responds', await waitFor(`http://127.0.0.1:${CDP_PORT}/json/list`));
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.ready();
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: page.id, flatten: true });
  const send = (m, p = {}) => cdp.send(m, p, sessionId);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  const consoleErrors = [];
  const requests = [];
  cdp.on((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'exception');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Network.requestWillBeSent') {
      requests.push(msg.params.request.url);
    }
  });

  async function evalJs(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval failed');
    return r.result.value;
  }
  async function key(type, k, code, keyCode) {
    await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  }
  async function navigate(url) {
    await send('Page.navigate', { url });
    await sleep(2500);
  }

  if (!shootOnly) {
    // --- Play test: load, start, drive, lap. ---
    await navigate(`http://127.0.0.1:${PORT}/index.html`);
    check('game object exists', await evalJs(`!!window.__emberline`));
    check('title phase on load', await evalJs(`window.__emberline.race.phase === 'title'`));
    // Click START RACE (button centred at 640, 361).
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 361, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 361, button: 'left', clickCount: 1 });
    await sleep(500);
    check('countdown starts on click', await evalJs(`window.__emberline.race.phase === 'countdown'`));
    await sleep(3400);
    check('race starts after countdown', await evalJs(`window.__emberline.race.phase === 'racing'`));
    // Hold ArrowUp for 4 s: the car must pick up speed and move. It will
    // reach the first corner and scrub speed off-track (no steering here),
    // so judge the peak speed, not the final one.
    await key('keyDown', 'ArrowUp', 'ArrowUp', 38);
    let peakSpeed = 0;
    for (let i = 0; i < 8; i++) {
      await sleep(500);
      peakSpeed = Math.max(peakSpeed, await evalJs(`Math.abs(window.__emberline.race.player.speed)`));
    }
    await key('keyUp', 'ArrowUp', 'ArrowUp', 38);
    const prog = await evalJs(`window.__emberline.race.player.totalProgress`);
    check('car accelerates', peakSpeed > 400, `peakSpeed=${Math.round(peakSpeed)}`);
    check('car moves along the track', prog > 500, `progress=${Math.round(prog)}`);
    // Steering: hold left for a moment, heading must change.
    const a0 = await evalJs(`window.__emberline.race.player.angle`);
    await key('keyDown', 'ArrowLeft', 'ArrowLeft', 37);
    await sleep(1200);
    await key('keyUp', 'ArrowLeft', 'ArrowLeft', 37);
    const a1 = await evalJs(`window.__emberline.race.player.angle`);
    check('steering turns the car', Math.abs(a1 - a0) > 0.15, `dAngle=${(a1 - a0).toFixed(2)}`);
    // Lap counter: teleport the player just past the line on lap 1 with
    // progress past halfway, then let one step run.
    const lapOk = await evalJs(`(() => {
      const r = window.__emberline.race;
      const p = r.player;
      p.totalProgress = window.__emberline.trackLength + 5; p.lap = 1; p.lapStartMs = performance.now() - 60000;
      return true;
    })()`);
    await sleep(300);
    check('lap counter advances', await evalJs(`window.__emberline.race.player.lap === 2`), `lap=${await evalJs(`window.__emberline.race.player.lap`)}`);
    void lapOk;
    check('no console errors while playing', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
    const external = requests.filter((u) => !u.startsWith(`http://127.0.0.1:${PORT}`) && !u.startsWith('data:') && !u.startsWith('about:'));
    check('zero external network requests', external.length === 0, external.slice(0, 3).join(', '));
  }

  // --- Screenshots: real renders of each ?shot= scene. ---
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  for (const shot of shots) {
    await navigate(`http://127.0.0.1:${PORT}/index.html${shot.query}`);
    await sleep(1200);
    if (shot.query.includes('shot=race') || shot.query.includes('shot=finish')) {
      const laterals = await evalJs(`window.__emberline.race.cars.map((c) => Math.round(Math.abs(c.lateral)))`);
      check(`all cars on track in ${shot.name}`, laterals.every((l) => l < 180), `laterals=${laterals.join(',')}`);
    }
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const buf = Buffer.from(data, 'base64');
    const out = join(root, 'screenshots', shot.name);
    writeFileSync(out, buf);
    const bytes = statSync(out).size;
    check(`screenshot ${shot.name} under 256 KiB`, bytes < 262144, `${bytes} bytes`);
    console.log(`     ${shot.name}: ${bytes} bytes`);
  }
  // Shot scenes must also be error-free.
  check('no console errors in shot scenes', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
} finally {
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) exitCode = 1;
process.exit(exitCode);
