import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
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

const DOSSIER_GATE_MAX_BYTES = 1_572_864; // 1.5 MiB competition dossier cap
const OUTPUT_MAX_ENTRIES = 1_000;
const OUTPUT_MAX_BYTES = 67_108_864; // 64 MiB platform /output cap
const SCREENSHOT_MIN_COUNT = 3;
const SCREENSHOT_MAX_LONG_SIDE = 1_280;
const SCREENSHOT_MIN_SHORT_SIDE = 480;
const SCREENSHOT_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

interface CopySummary {
  files: number;
  directories: number;
  bytes: number;
}

interface CopyOptions {
  allowDirectories: boolean;
  skipDotfiles: boolean;
  maxEntries?: number;
  maxBytes?: number;
  maxPathBytes?: number;
}

interface ImageMeta {
  name: string;
  format: 'png' | 'jpeg';
  width: number;
  height: number;
  bytes: number;
}

/** Deterministic UTF-16 code-unit comparator (locale-independent). */
function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isSameOrInside(candidate: string, parent: string): boolean {
  return candidate === parent || candidate.startsWith(`${parent}${sep}`);
}

/**
 * Parses PNG or JPEG dimensions from raw bytes to validate competition screenshot rules
 * without any external dependencies.
 */
function parseImageDimensions(
  bytes: Uint8Array,
  label: string,
): { format: 'png' | 'jpeg'; width: number; height: number } {
  // PNG: 8-byte signature + length(4) + "IHDR"(4) + width(4) + height(4)
  if (
    bytes.byteLength >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ihdr =
      bytes[12] === 0x49 &&
      bytes[13] === 0x48 &&
      bytes[14] === 0x44 &&
      bytes[15] === 0x52;
    if (!ihdr) {
      throw new Error(`${label}: malformed PNG header (missing IHDR chunk)`);
    }
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width <= 0 || height <= 0) {
      throw new Error(`${label}: invalid PNG dimensions (${width}x${height})`);
    }
    return { format: 'png', width, height };
  }

  // JPEG: starts with SOI (0xFF 0xD8) and contains a Start-of-Frame marker
  if (bytes.byteLength >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 2;
    while (offset + 1 < bytes.byteLength) {
      if (bytes[offset] !== 0xff) {
        throw new Error(`${label}: corrupt JPEG marker stream at byte ${offset}`);
      }
      while (offset < bytes.byteLength && bytes[offset] === 0xff) {
        offset += 1;
      }
      if (offset >= bytes.byteLength) break;
      const marker = bytes[offset]!;
      offset += 1;

      // Standalone markers without a length field
      if (marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        if (marker === 0xd9) break;
        continue;
      }
      if (offset + 2 > bytes.byteLength) {
        throw new Error(`${label}: truncated JPEG segment length`);
      }
      const segmentLength = view.getUint16(offset, false);
      if (segmentLength < 2 || offset + segmentLength > bytes.byteLength) {
        throw new Error(`${label}: invalid JPEG segment length (${segmentLength})`);
      }

      const isSof =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isSof) {
        if (segmentLength < 7) {
          throw new Error(`${label}: truncated JPEG SOF frame`);
        }
        const height = view.getUint16(offset + 3, false);
        const width = view.getUint16(offset + 5, false);
        if (width <= 0 || height <= 0) {
          throw new Error(`${label}: invalid JPEG dimensions (${width}x${height})`);
        }
        return { format: 'jpeg', width, height };
      }

      offset += segmentLength;
    }
    throw new Error(`${label}: JPEG missing Start-of-Frame dimensions`);
  }

  throw new Error(`${label}: unsupported image format (expected PNG or JPEG)`);
}

/**
 * Validates packaged screenshots against the competition gate rules:
 * 3-4 files, strict safe names, <= 256 KiB each, valid PNG/JPEG, long side <= 1280, short side >= 480.
 */
function validateScreenshots(shotsDir: string): ImageMeta[] {
  const names = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort(compareCodeUnits);

  const maxShots = COMPETITION_CAPS.screenshots?.max ?? 4;
  const maxShotBytes = COMPETITION_CAPS.screenshots?.max_bytes ?? 262_144;

  if (names.length < SCREENSHOT_MIN_COUNT || names.length > maxShots) {
    throw new Error(
      `screenshots/: expected ${SCREENSHOT_MIN_COUNT}-${maxShots} images, found ${names.length}`,
    );
  }

  const results: ImageMeta[] = [];
  for (const name of names) {
    const label = `screenshots/${name}`;
    if (!SCREENSHOT_NAME_RE.test(name)) {
      throw new Error(
        `${label}: invalid screenshot filename (use 1-128 chars of A-Z a-z 0-9 . _ -, not starting with . or -)`,
      );
    }
    const bytes = readFileSync(join(shotsDir, name));
    if (bytes.byteLength > maxShotBytes) {
      throw new Error(
        `${label}: ${bytes.byteLength} bytes exceeds ${maxShotBytes}-byte (256 KiB) cap`,
      );
    }
    const { format, width, height } = parseImageDimensions(bytes, label);
    const longSide = Math.max(width, height);
    const shortSide = Math.min(width, height);
    if (longSide > SCREENSHOT_MAX_LONG_SIDE || shortSide < SCREENSHOT_MIN_SHORT_SIDE) {
      throw new Error(
        `${label}: ${width}x${height} violates bounds (long side <= ${SCREENSHOT_MAX_LONG_SIDE}, short side >= ${SCREENSHOT_MIN_SHORT_SIDE})`,
      );
    }
    results.push({ name, format, width, height, bytes: bytes.byteLength });
  }

  return results;
}

/**
 * Recursively copies a directory of plain files and directories in deterministic
 * UTF-16 code-unit order. Rejects symbolic links and any non-regular entries.
 */
function copyRegularTree(
  srcDir: string,
  dstDir: string,
  label: string,
  options: CopyOptions,
): CopySummary {
  let rootStat;
  try {
    rootStat = lstatSync(srcDir);
  } catch (err) {
    throw new Error(`${label}: missing source directory (${(err as Error).message})`);
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error(`${label}: source root must be a plain directory, not a symlink or file`);
  }

  mkdirSync(dstDir, { recursive: true });
  const summary: CopySummary = { files: 0, directories: 0, bytes: 0 };

  const walk = (relPath: string): void => {
    const currentSrc = relPath === '' ? srcDir : join(srcDir, relPath);
    const currentDst = relPath === '' ? dstDir : join(dstDir, relPath);
    const names = readdirSync(currentSrc).sort(compareCodeUnits);

    for (const name of names) {
      if (options.skipDotfiles && name.startsWith('.')) {
        continue;
      }
      const nextRel = relPath === '' ? name : `${relPath}/${name}`;
      if (
        options.maxPathBytes !== undefined &&
        Buffer.byteLength(nextRel, 'utf8') > options.maxPathBytes
      ) {
        throw new Error(
          `${label}/${nextRel}: path exceeds ${options.maxPathBytes} UTF-8 bytes`,
        );
      }

      const entrySrc = join(currentSrc, name);
      const entryDst = join(currentDst, name);
      const st = lstatSync(entrySrc);

      if (st.isSymbolicLink()) {
        throw new Error(`${label}/${nextRel}: symbolic links are not permitted`);
      }
      if (st.isDirectory()) {
        if (!options.allowDirectories) {
          throw new Error(`${label}/${nextRel}: nested directories are not permitted here`);
        }
        mkdirSync(entryDst, { recursive: true });
        summary.directories += 1;
        if (
          options.maxEntries !== undefined &&
          summary.files + summary.directories > options.maxEntries
        ) {
          throw new Error(
            `${label}/: exceeds ${options.maxEntries} file/directory entries limit`,
          );
        }
        walk(nextRel);
        continue;
      }
      if (!st.isFile()) {
        throw new Error(`${label}/${nextRel}: non-regular file type is not permitted`);
      }

      const payload = readFileSync(entrySrc);
      summary.files += 1;
      summary.bytes += payload.byteLength;
      if (
        options.maxEntries !== undefined &&
        summary.files + summary.directories > options.maxEntries
      ) {
        throw new Error(
          `${label}/: exceeds ${options.maxEntries} file/directory entries limit`,
        );
      }
      if (options.maxBytes !== undefined && summary.bytes > options.maxBytes) {
        throw new Error(
          `${label}/: ${summary.bytes} bytes exceeds ${options.maxBytes}-byte limit`,
        );
      }
      writeFileSync(entryDst, payload);
    }
  };

  walk('');
  return summary;
}

function resolveOutputDir(repoRoot: string): string {
  const configured = process.env.MAKEFUN_OUTPUT_DIR?.trim();
  const target = resolve(configured && configured.length > 0 ? configured : '/output');
  const resolvedRoot = resolve(repoRoot);
  if (target === resolvedRoot) {
    throw new Error('MAKEFUN_OUTPUT_DIR must not point to the repository root');
  }
  const protectedDirs = [join(resolvedRoot, 'game'), join(resolvedRoot, 'screenshots')];
  for (const dir of protectedDirs) {
    if (isSameOrInside(target, dir)) {
      throw new Error(`MAKEFUN_OUTPUT_DIR must not point inside ${dir}`);
    }
  }
  return target;
}

function packageEntry(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outputDir = resolveOutputDir(repoRoot);

  mkdirSync(outputDir, { recursive: true });

  const outGameDir = join(outputDir, 'game');
  const outShotsDir = join(outputDir, 'screenshots');
  const outDossierPath = join(outputDir, 'dossier.json');

  // Remove prior packaged outputs inside outputDir for strict idempotency.
  rmSync(outGameDir, { recursive: true, force: true });
  rmSync(outShotsDir, { recursive: true, force: true });
  rmSync(outDossierPath, { force: true });

  const gameStats = copyRegularTree(
    join(repoRoot, 'game'),
    outGameDir,
    'game',
    {
      allowDirectories: true,
      skipDotfiles: false,
      maxEntries: COMPETITION_CAPS.game_max_files,
      maxBytes: COMPETITION_CAPS.game_max_bytes,
      maxPathBytes: COMPETITION_CAPS.game_path_max_bytes,
    },
  );
  const shotsStats = copyRegularTree(
    join(repoRoot, 'screenshots'),
    outShotsDir,
    'screenshots',
    {
      allowDirectories: false,
      skipDotfiles: true,
      maxEntries: COMPETITION_CAPS.screenshots?.max,
    },
  );
  const validatedShots = validateScreenshots(outShotsDir);

  const dossierBytes = buildDossier(outputDir, COMPETITION_CAPS);
  if (dossierBytes.byteLength > DOSSIER_GATE_MAX_BYTES) {
    throw new Error(
      `dossier.json: ${dossierBytes.byteLength} bytes exceeds ${DOSSIER_GATE_MAX_BYTES}-byte (1.5 MiB) gate cap`,
    );
  }

  const totalOutputEntries =
    1 + gameStats.files + gameStats.directories + 1 + shotsStats.files + 1;
  const totalOutputBytes = gameStats.bytes + shotsStats.bytes + dossierBytes.byteLength;
  if (totalOutputEntries > OUTPUT_MAX_ENTRIES) {
    throw new Error(
      `output/: ${totalOutputEntries} entries exceeds ${OUTPUT_MAX_ENTRIES}-entry platform cap`,
    );
  }
  if (totalOutputBytes > OUTPUT_MAX_BYTES) {
    throw new Error(
      `output/: ${totalOutputBytes} bytes exceeds ${OUTPUT_MAX_BYTES}-byte (64 MiB) platform cap`,
    );
  }

  writeFileSync(outDossierPath, dossierBytes);

  const shotSummary = validatedShots
    .map((s) => `${s.name}(${s.width}x${s.height}, ${s.bytes}B)`)
    .join(', ');

  process.stdout.write(
    [
      `Packaged entry -> ${outputDir}`,
      `  game/: ${gameStats.files} files, ${gameStats.directories} dirs (${gameStats.bytes} bytes)`,
      `  screenshots/: ${shotsStats.files} images (${shotsStats.bytes} bytes) [${shotSummary}]`,
      `  dossier.json: ${dossierBytes.byteLength} bytes`,
    ].join('\n') + '\n',
  );
}

try {
  packageEntry();
} catch (err) {
  if (err instanceof DossierError) {
    const capInfo = err.limit ? ` [cap: ${err.limit}]` : '';
    process.stderr.write(`DossierError${capInfo}: ${err.message}\n`);
  } else if (err instanceof Error) {
    process.stderr.write(`PackageError: ${err.message}\n`);
  } else {
    process.stderr.write(`PackageError: ${String(err)}\n`);
  }
  process.exit(1);
}
