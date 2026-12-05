import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const COMPETITION_CAPS: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

function compareCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function copyTreeDeterministic(srcDir: string, dstDir: string, label: string): void {
  const srcStat = lstatSync(srcDir);
  if (!srcStat.isDirectory()) {
    throw new Error(`${label}: expected a directory at ${srcDir}`);
  }
  mkdirSync(dstDir, { recursive: true });

  const entries = readdirSync(srcDir, { withFileTypes: true })
    .map((entry) => entry.name)
    .sort(compareCodeUnit);

  for (const name of entries) {
    const srcPath = join(srcDir, name);
    const dstPath = join(dstDir, name);
    const stat = lstatSync(srcPath);

    if (stat.isDirectory()) {
      copyTreeDeterministic(srcPath, dstPath, `${label}/${name}`);
    } else if (stat.isFile()) {
      copyFileSync(srcPath, dstPath);
    } else {
      throw new Error(`${label}/${name}: unsupported non-regular entry (symlink or special file)`);
    }
  }
}

function copyScreenshotsDeterministic(srcDir: string, dstDir: string): void {
  const srcStat = lstatSync(srcDir);
  if (!srcStat.isDirectory()) {
    throw new Error(`screenshots: expected a directory at ${srcDir}`);
  }
  mkdirSync(dstDir, { recursive: true });

  const names = readdirSync(srcDir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort(compareCodeUnit);

  for (const name of names) {
    const srcPath = join(srcDir, name);
    const stat = lstatSync(srcPath);
    if (!stat.isFile()) {
      throw new Error(`screenshots/${name}: expected a regular image file`);
    }
    copyFileSync(srcPath, join(dstDir, name));
  }
}

function resolveOutputDir(): string {
  const raw = process.env.MAKEFUN_OUTPUT_DIR;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return resolve(raw.trim());
  }
  return '/output';
}

function run(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outputDir = resolveOutputDir();
  const srcGameDir = join(repoRoot, 'game');
  const srcShotsDir = join(repoRoot, 'screenshots');

  const outGameDir = join(outputDir, 'game');
  const outShotsDir = join(outputDir, 'screenshots');
  const outDossierPath = join(outputDir, 'dossier.json');

  mkdirSync(outputDir, { recursive: true });
  rmSync(outGameDir, { recursive: true, force: true });
  rmSync(outShotsDir, { recursive: true, force: true });
  rmSync(outDossierPath, { force: true });

  copyTreeDeterministic(srcGameDir, outGameDir, 'game');
  copyScreenshotsDeterministic(srcShotsDir, outShotsDir);

  const dossierBytes = buildDossier(outputDir, COMPETITION_CAPS);
  writeFileSync(outDossierPath, dossierBytes);
}

try {
  run();
} catch (err) {
  if (err instanceof DossierError) {
    const detail = err.limit ? ` [limit: ${err.limit}]` : '';
    process.stderr.write(`DossierError${detail}: ${err.message}\n`);
  } else {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Package failed: ${message}\n`);
  }
  process.exit(1);
}
