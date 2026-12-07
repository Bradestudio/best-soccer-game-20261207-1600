// take-shots.mjs — renders the four ?shot= scenes in headless Chrome and
// saves them as JPEGs under screenshots/ (1280x480, each under 256 KiB).
// Run: node take-shots.mjs   (from the entry directory, with serve.ts running
// on http://localhost:8901)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const BASE = 'http://localhost:8901';
const shots = JSON.parse(readFileSync('shots.json', 'utf8'));

mkdirSync('screenshots', { recursive: true });
for (const old of readdirSync('screenshots')) {
  if (!old.startsWith('.')) unlinkSync(join('screenshots', old));
}

for (const shot of shots) {
  const png = `/tmp/shot-${shot.name}.png`;
  execFileSync(
    CHROME,
    [
      '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--window-size=1280,480', '--virtual-time-budget=10000',
      `--screenshot=${png}`, `${BASE}/${shot.query}`,
    ],
    { stdio: 'pipe', timeout: 120000 },
  );
  // Convert to JPEG (quality 82) with PIL and check the caps.
  const out = join('screenshots', shot.name);
  execFileSync('python3', ['-c', `
from PIL import Image
im = Image.open(${JSON.stringify(png)}).convert('RGB')
assert im.size == (1280, 480), im.size
im.save(${JSON.stringify(out)}, 'JPEG', quality=82)
`], { stdio: 'inherit' });
  const bytes = statSync(out).size;
  console.log(`${shot.name}: ${bytes} bytes${bytes > 262144 ? ' — OVER 256 KiB!' : ''}`);
  if (bytes > 262144) process.exitCode = 1;
}
console.log('shots done');
