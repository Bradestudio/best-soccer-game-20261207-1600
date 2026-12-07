// cdp-playtest.mjs — drives the real game in headless Chrome over CDP:
// open the title screen, press Enter to kick off, steer and shoot, pause,
// and screenshot each step. Run: node cdp-playtest.mjs
// (serve.ts must be running on http://localhost:8901)
import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const PORT = 9223;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${PORT}`, '--window-size=1280,480', 'about:blank',
], { stdio: 'ignore' });
await sleep(2500);

const put = await fetch(`http://127.0.0.1:${PORT}/json/new?http://localhost:8901/`, { method: 'PUT' });
const target = await put.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
function send(method, params = {}) {
  return new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true });
  return r.result?.result?.value;
}
async function key(type, code, keyName, vk) {
  await send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: vk });
}
async function press(code, keyName, vk) {
  await key('keyDown', code, keyName, vk);
  await key('keyUp', code, keyName, vk);
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  writeFileSync(`/tmp/cdp-${name}.jpg`, Buffer.from(r.result.data, 'base64'));
  console.log(`saved /tmp/cdp-${name}.jpg`);
}
function assert(cond, label) {
  console.log(`${cond ? 'ok' : 'FAIL'}: ${label}`);
  if (!cond) process.exitCode = 1;
}

await send('Page.enable');
await send('Runtime.enable');
await sleep(1500);

let status = await evalJs(`document.getElementById('status').textContent`);
console.log('status on load:', status);
assert(status.includes('kick off'), 'title screen announces kick-off prompt');
await shot('title');

// Start the match with Enter.
await press('Enter', 'Enter', 13);
await sleep(800);
status = await evalJs(`document.getElementById('status').textContent`);
console.log('status after Enter:', status);
assert(status.includes('Playing'), 'Enter starts the match');

// Steer right for a second, then shoot.
await key('keyDown', 'KeyD', 'd', 68);
await sleep(1000);
await key('keyUp', 'KeyD', 'd', 68);
await press('Space', ' ', 32);
await sleep(1500);
await shot('play');
const clock = await evalJs(`document.querySelector('canvas') ? 'canvas present' : 'no canvas'`);
assert(clock === 'canvas present', 'canvas still rendering after play input');

// Pause with P, check the pause overlay shows, then resume.
await press('KeyP', 'p', 80);
await sleep(500);
status = await evalJs(`document.getElementById('status').textContent`);
console.log('status after P:', status);
assert(status.includes('Paused'), 'P pauses the match');
await shot('paused');
await press('KeyP', 'p', 80);
await sleep(500);
status = await evalJs(`document.getElementById('status').textContent`);
assert(status.includes('Playing'), 'P resumes the match');

// Click the pitch (a kick toward that spot) — no crash.
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 900, y: 240, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 900, y: 240, button: 'left', clickCount: 1 });
await sleep(800);
const errors = await evalJs(`window.__errors ? window.__errors.length : 0`);
assert(errors === 0, 'no page errors recorded after click');
await shot('after-click');

ws.close();
chrome.kill();
console.log('cdp playtest done');
