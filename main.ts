// Ember Derby — the hand-in script (best-soccer-game-20261207-1600).
//
// The game is finished: a 5-a-side soccer match, Foxes vs Sharks, living
// in game/ as plain static files (game/index.html plus its ES modules —
// no library, no network, a desktop browser just opens it). This file is
// the courier, not the game: it carries game/ and screenshots/ into the
// hand-in directory and asks the vendored make.fun library to write the
// dossier.json the judge reads.
//
// The run, step by step:
//   1. Find this file's own directory, and the hand-in directory:
//      MAKEFUN_OUTPUT_DIR when it is set, /output inside the grader.
//   2. Copy game/ into the hand-in, make screenshots/ there, and copy
//      the screenshots in when the folder exists beside this file.
//   3. Build dossier.json from the hand-in with the scorer's caps.
//   4. If the library refuses the entry, print every reason it can
//      find — the library stops at the first refusal, this script lists
//      them all — and leave with exit code 1 so the failure is loud.
//
// Local runs:
//   Serve the game:  node serve.ts        (then http://localhost:8080)
//   Hand it in:      mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// ------------------------------------------------------------------ paths

/** The directory this file lives in — game/ and screenshots/ sit beside it. */
const entryDir = fileURLToPath(new URL('.', import.meta.url));

/** Where the hand-in goes: the grader's /output, or MAKEFUN_OUTPUT_DIR locally. */
const handInDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ------------------------------------------------------------------ caps

// The scorer's caps (best-game-01's gate): text_max_bytes is the only one
// that shapes dossier.json itself; the rest are gates that refuse an
// entry the scorer would refuse — more than 4 screenshots, or one over
// 256 KiB; more than 993 entries under game/, or 48 MiB of game files in
// all, or any path under game/ over 1000 bytes long.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// ------------------------------------------------------------------ small helpers

/** A count with thousands separators, for messages a human reads. */
function pretty(n: number): string {
  return n.toLocaleString('en-US');
}

/** True when path exists and is a directory; false for anything else. */
function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * The entries of a directory, or an empty list when it cannot be read —
 * with the failure itself recorded as a complaint.
 */
function readEntries(path: string, shown: string, complaints: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    complaints.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

// ------------------------------------------------------------------ the game tree

/** What one walk of game/ finds: its files, its directories, its totals. */
interface TreeWalk {
  files: { path: string; bytes: number }[];
  directories: string[];
  entries: number;
  totalBytes: number;
  /** Entries below the tree's root, counted per top-level folder. */
  perTop: Map<string, number>;
  /** Paths over the path cap, in walk order. */
  overlong: string[];
}

/**
 * Walk game/ the way buildDossier walks it: every file, directory and
 * link counts as one entry, the files' sizes are summed, and each path is
 * measured in UTF-8 bytes. Complaints are collected, not thrown, so one
 * run can report everything that is wrong at once.
 */
function walkGameTree(rootDir: string, complaints: string[]): TreeWalk {
  const walk: TreeWalk = {
    files: [],
    directories: [],
    entries: 0,
    totalBytes: 0,
    perTop: new Map(),
    overlong: [],
  };
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  if (!isDirectory(rootDir)) {
    complaints.push(
      'dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)',
    );
    return walk;
  }

  const pending = [''];
  while (pending.length > 0) {
    const rel = pending.pop()!;
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    const here = rel === '' ? rootDir : join(rootDir, rel);
    for (const entry of readEntries(here, shown, complaints)) {
      const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const pathBytes = Buffer.byteLength(relPath);
      if (pathBytes > maxPath) {
        walk.overlong.push(
          `dossier cap: game/${relPath} is a path of ${pretty(pathBytes)} bytes (max ${pretty(maxPath)})`,
        );
      }
      walk.entries += 1;
      const top = relPath.split('/')[0]!;
      const info = lstatSync(join(rootDir, relPath));
      if (info.isDirectory()) {
        walk.directories.push(relPath);
        pending.push(relPath);
      } else if (info.isFile()) {
        walk.files.push({ path: relPath, bytes: info.size });
        walk.totalBytes += info.size;
      } else {
        complaints.push(
          `dossier: game/${relPath} is a symbolic link or special file (game/ holds plain files and directories only)`,
        );
      }
      if (rel !== '') walk.perTop.set(top, (walk.perTop.get(top) ?? 0) + 1);
    }
  }

  for (const line of walk.overlong.slice(0, 5)) complaints.push(line);
  if (walk.overlong.length > 5) {
    complaints.push(
      `dossier cap: ... and ${pretty(walk.overlong.length - 5)} more paths under game/ over ${pretty(maxPath)} bytes`,
    );
  }
  if (walk.entries > maxEntries) {
    const busiest = [...walk.perTop]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${pretty(count)})`);
    complaints.push(
      `dossier cap: game/ has ${pretty(walk.entries)} files and directories (max ${pretty(maxEntries)})` +
        (busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''),
    );
  }
  if (walk.totalBytes > maxBytes) {
    const biggest = [...walk.files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.path} (${pretty(f.bytes)} bytes)`);
    complaints.push(
      `dossier cap: game/'s files come to ${pretty(walk.totalBytes)} bytes (max ${pretty(maxBytes)}); the largest: ${biggest.join(', ')}`,
    );
  }

  const index = walk.files.find((f) => f.path === 'index.html');
  if (walk.directories.includes('index.html')) {
    complaints.push('dossier: game/index.html is a directory, not the page');
  } else if (index === undefined) {
    complaints.push(`dossier: game/index.html is missing (the page a browser opens, at game/'s root)`);
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    complaints.push(
      `dossier cap: game/index.html is ${pretty(index.bytes)} bytes (max ${pretty(INDEX_HTML_MAX_BYTES)})`,
    );
  }
  return walk;
}

// ------------------------------------------------------------------ screenshots

/** The 8-byte signature at the start of every PNG file. */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A screenshot name: letters, digits, . _ -, 1 to 128 characters, never starting with . or -. */
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/**
 * Check screenshots/: plain files whose names do not start with '.', in
 * name order, exactly as buildDossier reads them. Only the first 8 bytes
 * of each file are read, to tell a PNG from a JPEG.
 */
function checkShots(handIn: string, complaints: string[]): void {
  const shotsDir = join(handIn, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDirectory(shotsDir)) {
    complaints.push(
      'dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)',
    );
    return;
  }

  const names = readEntries(shotsDir, 'screenshots/', complaints)
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  if (names.length === 0) {
    complaints.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (names.length > maxShots) {
    complaints.push(
      `dossier cap: screenshots/ has ${pretty(names.length)} files (max ${pretty(maxShots)}): ${names.join(', ')}`,
    );
  }

  for (const name of names) {
    const path = join(shotsDir, name);
    if (!SHOT_NAME.test(name)) {
      complaints.push(
        `dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`,
      );
    }
    const size = lstatSync(path).size;
    if (size > maxShotBytes) {
      complaints.push(`dossier cap: screenshots/${name} is ${pretty(size)} bytes (max ${pretty(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(PNG_MAGIC);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      complaints.push(
        `dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`,
      );
    }
  }
}

// ------------------------------------------------------------------ the refusal report

/**
 * Every refusal buildDossier would make of this hand-in, one line each:
 * a cap (`dossier cap:`) with the path over it and what was measured, or
 * another rule a file breaks (`dossier:`). buildDossier itself stops at
 * the first refusal; this lists them all so one run shows everything to fix.
 */
function gatherComplaints(handIn: string): string[] {
  const complaints: string[] = [];
  walkGameTree(join(handIn, 'game'), complaints);
  checkShots(handIn, complaints);
  return complaints;
}

/**
 * What this script prints when buildDossier refuses: every complaint,
 * then the library's own words.
 */
function refusalText(handIn: string, err: Error): string {
  let complaints: string[] = [];
  try {
    complaints = gatherComplaints(handIn);
  } catch {
    // A file that went away mid-walk: the library's own words below still name what it refused.
  }
  if (complaints.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${complaints.length === 1 ? '1 reason' : `${complaints.length} reasons`}):`,
    ...complaints.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

// ------------------------------------------------------------------ the run

function main(): void {
  mkdirSync(handInDir, { recursive: true });
  cpSync(join(entryDir, 'game'), join(handInDir, 'game'), { recursive: true });
  mkdirSync(join(handInDir, 'screenshots'), { recursive: true });
  if (existsSync(join(entryDir, 'screenshots'))) {
    cpSync(join(entryDir, 'screenshots'), join(handInDir, 'screenshots'), { recursive: true });
  }

  try {
    writeFileSync(join(handInDir, 'dossier.json'), buildDossier(handInDir, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // The library stops at its first refusal; print every one, each path
    // with the cap it is over, and exit 1. The grader keeps a run's
    // output from you, so a local run is where you read this before you submit.
    console.error(refusalText(handInDir, err));
    process.exitCode = 1;
  }
}

main();

