// Hand-in packager for Stardust Voyage (Node 22 standard library + vendor/makefun-game.ts).
// Copies game/ and screenshots/ to the output directory and writes canonical dossier.json.

import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

/** Recursively copy plain files and directories in deterministic code-unit order. */
function copyTreeDeterministic(srcDir: string, dstDir: string): void {
  if (!existsSync(srcDir) || !lstatSync(srcDir).isDirectory()) {
    throw new Error(`Missing required source directory: ${srcDir}`);
  }
  mkdirSync(dstDir, { recursive: true });
  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );

  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    const st = lstatSync(srcPath);
    if (st.isDirectory()) {
      copyTreeDeterministic(srcPath, dstPath);
    } else if (st.isFile()) {
      copyFileSync(srcPath, dstPath);
    } else {
      throw new Error(`Unsupported special file or symlink in tree: ${srcPath}`);
    }
  }
}

function main(): void {
  const outGame = join(OUTPUT_DIR, 'game');
  const outShots = join(OUTPUT_DIR, 'screenshots');
  const outDossier = join(OUTPUT_DIR, 'dossier.json');

  mkdirSync(OUTPUT_DIR, { recursive: true });
  rmSync(outGame, { recursive: true, force: true });
  rmSync(outShots, { recursive: true, force: true });
  rmSync(outDossier, { force: true });

  copyTreeDeterministic(join(REPO_ROOT, 'game'), outGame);
  copyTreeDeterministic(join(REPO_ROOT, 'screenshots'), outShots);

  const dossierBytes = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  writeFileSync(outDossier, dossierBytes);
  console.log(`Wrote ${outDossier} (${dossierBytes.byteLength} bytes)`);
}

try {
  main();
} catch (err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`main.ts failed: ${msg}`);
  process.exit(1);
}
