/**
 * Suncrest Grand Prix — Original Static Kart Racer (Make.fun Contest Entry)
 *
 * Suncrest Grand Prix is a self-contained, zero-network, single-file HTML5
 * Canvas 2D arcade kart racing game built with inline CSS, JavaScript, and
 * procedural Web Audio synthesis. Set on the alpine-meadow Suncrest Circuit,
 * players race from a staggered 6-kart starting grid (1 player + 5 distinct AI
 * rivals: Nova #07, Vex #14, Moss #23, Plum #42, and Sol #88) across 3 laps.
 *
 * Core Gameplay & Visual Highlights:
 * - Smooth arc-length-parameterized closed circuit with checkered start/finish
 *   line, painted grid boxes, overhead countdown light gantry, red/white apex
 *   curbs, dashed road markings, turbo boost strips, grandstands, alpine lake,
 *   meadow wildflowers, layered 2.5D swaying trees, and persistent tire skids.
 * - Responsive keyboard + mouse controls: Arrow keys / WASD to drive, Shift to
 *   drift and charge 2-tier Mini-Turbo boosts, Space / E / F or Left-Click to
 *   fire items, plus clickable HUD controls (Difficulty, Mute, Pause, Restart).
 * - Four original Prism Crate pickups: Nitro Surge (speed + off-road boost),
 *   Aegis Bubble (protective ramming shield), Slick Berry (deployable spin-out
 *   hazard), and Pulse Dart (track-guided forward energy bolt).
 * - Broadcast-style HUD featuring live 1st-6th position badge, 3-lap counter,
 *   race & best-lap timers, race progress bar, active item slot, speedometer &
 *   drift charge gauge, live full-circuit minimap, 3-2-1-GO Turbo Launch
 *   countdown, and checkered-flag finish podium screen with instant restart.
 *
 * Packaging Script (Node 22, stdlib only):
 * Copies game/ and screenshots/ beside this script into MAKEFUN_OUTPUT_DIR (or
 * /output), enforces all contest byte/file caps, and writes dossier.json via
 * buildDossier from './vendor/makefun-game.ts'.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

interface CopiedFile {
  relPath: string;
  bytes: number;
}

const CAPS = {
  text_max_bytes: 163840,
  screenshots: {
    max: 4,
    max_bytes: 262144,
  },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

const SCREENSHOT_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const GAME_SRC_DIR = path.join(SCRIPT_DIR, 'game');
const SCREENSHOTS_SRC_DIR = path.join(SCRIPT_DIR, 'screenshots');
const OUTPUT_DIR = path.resolve(process.env.MAKEFUN_OUTPUT_DIR?.trim() || '/output');
const GAME_OUT_DIR = path.join(OUTPUT_DIR, 'game');
const SCREENSHOTS_OUT_DIR = path.join(OUTPUT_DIR, 'screenshots');
const DOSSIER_OUT_PATH = path.join(OUTPUT_DIR, 'dossier.json');

function toPosixRelative(baseDir: string, fullPath: string): string {
  return path.relative(baseDir, fullPath).split(path.sep).join('/');
}

function listFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function resetDir(srcDir: string, destDir: string): void {
  if (path.resolve(srcDir) !== path.resolve(destDir)) {
    fs.rmSync(destDir, { recursive: true, force: true });
  }
  fs.mkdirSync(destDir, { recursive: true });
}

function copyGameBundle(): { files: CopiedFile[]; totalBytes: number; maxPathBytes: number } {
  if (!fs.existsSync(GAME_SRC_DIR)) {
    throw new Error(`Missing game directory beside main.ts: ${GAME_SRC_DIR}`);
  }

  const srcFiles = listFilesRecursive(GAME_SRC_DIR);
  if (srcFiles.length > CAPS.game_max_files) {
    throw new Error(`game/ file count ${srcFiles.length} exceeds game_max_files cap (${CAPS.game_max_files})`);
  }

  let totalBytes = 0;
  let maxPathBytes = 0;
  const copied: CopiedFile[] = [];

  resetDir(GAME_SRC_DIR, GAME_OUT_DIR);

  for (const srcPath of srcFiles) {
    const relFromGame = toPosixRelative(GAME_SRC_DIR, srcPath);
    const relWithPrefix = `game/${relFromGame}`;
    const pathBytes = Buffer.byteLength(relWithPrefix, 'utf8');
    if (pathBytes > CAPS.game_path_max_bytes) {
      throw new Error(`Game path "${relWithPrefix}" (${pathBytes} bytes) exceeds game_path_max_bytes (${CAPS.game_path_max_bytes})`);
    }
    if (pathBytes > maxPathBytes) maxPathBytes = pathBytes;

    const stat = fs.statSync(srcPath);
    totalBytes += stat.size;
    if (totalBytes > CAPS.game_max_bytes) {
      throw new Error(`game/ total size ${totalBytes} bytes exceeds game_max_bytes cap (${CAPS.game_max_bytes})`);
    }

    const destPath = path.join(GAME_OUT_DIR, relFromGame);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    if (path.resolve(srcPath) !== path.resolve(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }

    copied.push({ relPath: relWithPrefix, bytes: stat.size });
  }

  return { files: copied, totalBytes, maxPathBytes };
}

function copyScreenshots(): CopiedFile[] {
  resetDir(SCREENSHOTS_SRC_DIR, SCREENSHOTS_OUT_DIR);
  if (!fs.existsSync(SCREENSHOTS_SRC_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(SCREENSHOTS_SRC_DIR, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const copied: CopiedFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!SCREENSHOT_EXTENSIONS.has(ext)) continue;
    if (copied.length >= CAPS.screenshots.max) break;

    const srcPath = path.join(SCREENSHOTS_SRC_DIR, entry.name);
    const stat = fs.statSync(srcPath);
    if (stat.size > CAPS.screenshots.max_bytes) {
      console.warn(
        `Skipping screenshot "${entry.name}" (${stat.size} bytes > ${CAPS.screenshots.max_bytes} byte cap)`
      );
      continue;
    }

    const destPath = path.join(SCREENSHOTS_OUT_DIR, entry.name);
    if (path.resolve(srcPath) !== path.resolve(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
    copied.push({ relPath: `screenshots/${entry.name}`, bytes: stat.size });
  }

  return copied;
}

function truncateUtf8(input: string, maxBytes: number): string {
  if (Buffer.byteLength(input, 'utf8') <= maxBytes) return input;
  let end = input.length;
  while (end > 0 && Buffer.byteLength(input.slice(0, end), 'utf8') > maxBytes) {
    end = Math.floor(end * 0.9);
  }
  return input.slice(0, end);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const gameBundle = copyGameBundle();
  const screenshots = copyScreenshots();

  const dossierText = truncateUtf8(
    [
      'Suncrest Grand Prix — Original Arcade Kart Racer',
      '',
      'Race across 3 high-speed laps of Suncrest Circuit against 5 distinct AI rivals',
      '(Nova #07, Vex #14, Moss #23, Plum #42, Sol #88) from a 6-kart staggered starting grid.',
      'Master Shift-key drifting to charge 2-tier Mini-Turbo bursts, hit glowing track turbo',
      'strips, collect Prism Crates for 4 original items (Nitro Surge, Aegis Bubble, Slick Berry,',
      'Pulse Dart), and cross the checkered finish line first.',
      '',
      'Controls:',
      '- Arrow Keys / WASD: Accelerate, brake/reverse, and steer',
      '- Shift: Drift through corners to build Blue / Blaze Mini-Turbo boost',
      '- Space / E / F / Left-Click: Use held item (or click Item Slot)',
      '- R: Instant Restart | P / Esc: Pause | M: Toggle procedural SFX',
      '- Clickable HUD buttons: AI Difficulty (Normal/Pro), SFX, Pause, Restart, Race Again',
    ].join('\n'),
    CAPS.text_max_bytes
  );

  const dossierInput: Record<string, unknown> = {
    title: 'Suncrest Grand Prix',
    tagline: 'Original 6-kart alpine circuit racer with drift mini-turbos, turbo pads, and prismatic items.',
    summary:
      'Self-contained HTML5 Canvas kart racer featuring 6 karts on a staggered starting grid, 3-lap spline circuit, 4 original track items, drift mini-turbos, animated turbo strips, live minimap, procedural Web Audio SFX, and instant finish-podium restarts.',
    genre: 'Kart Racing',
    entrypoint: 'game/index.html',
    text: dossierText,
    controls: [
      'Arrow Keys / WASD: Drive & Steer',
      'Shift: Drift & Charge Mini-Turbo',
      'Space / E / F / Left-Click: Use Item',
      'R: Restart Race',
      'P / Escape: Pause / Resume',
      'M: Mute / Unmute SFX',
      'Mouse: Click Item Slot, Difficulty, SFX, Pause, Restart, and Race Again buttons',
    ],
    features: [
      'Single self-contained game/index.html with zero external requests',
      'Arc-length closed spline track with checkered start/finish line, painted grid boxes, and overhead countdown gantry',
      '6 karts (1 player + 5 named AI racers with overtaking, hazard dodging, and tactical item use)',
      '4 original Prism Crate pickups: Nitro Surge, Aegis Bubble, Slick Berry, and Pulse Dart',
      'Shift-drift 2-tier Mini-Turbo boost system with persistent asphalt skid marks and sparks',
      '4 glowing animated track Turbo Strips for high-speed passing lines',
      'Broadcast HUD with 1st-6th position badge, 3-lap counter, race & best-lap timer, progress bar, speedometer, drift gauge, and live minimap',
      '3-2-1-GO countdown with Turbo Launch start bonus and checkered-flag finish standings modal',
      'Polished scenery: textured meadow grass, wildflowers, alpine lake, red/white apex curbs, corner chevrons, grandstands, and layered 2.5D trees',
      'Procedural Web Audio synthesizer for engine purr, countdown, drift/boost, items, bumps, and victory fanfare',
    ],
    outputDir: OUTPUT_DIR,
    gameDir: GAME_OUT_DIR,
    screenshotsDir: SCREENSHOTS_OUT_DIR,
    screenshots: screenshots.map((s) => s.relPath),
    gameFiles: gameBundle.files.map((f) => f.relPath),
    stats: {
      text_bytes: Buffer.byteLength(dossierText, 'utf8'),
      screenshots_count: screenshots.length,
      game_files: gameBundle.files.length,
      game_bytes: gameBundle.totalBytes,
      game_max_path_bytes: gameBundle.maxPathBytes,
    },
    caps: CAPS,
  };

  const result = await (buildDossier as (input: Record<string, unknown>) => unknown)(dossierInput);
  const payload = result === undefined ? dossierInput : result;
  const serialized =
    typeof payload === 'string' ? payload : `${JSON.stringify(payload, null, 2)}\n`;

  if (Buffer.byteLength(serialized, 'utf8') > CAPS.text_max_bytes) {
    throw new Error(`dossier.json exceeds text_max_bytes cap (${CAPS.text_max_bytes})`);
  }

  fs.writeFileSync(DOSSIER_OUT_PATH, serialized, 'utf8');
}

await main();
