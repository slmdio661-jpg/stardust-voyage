import { createReadStream, lstatSync, realpathSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

function parsePortValue(raw: string, source: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid port from ${source}: "${raw}" (must be an integer 1..65535)`);
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value) || value < 1 || value > 65535) {
    throw new Error(`Port out of range from ${source}: ${value} (must be 1..65535)`);
  }
  return value;
}

function parseCliPort(argv: readonly string[], envPort: string | undefined): number {
  let explicitPort: number | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--port' || arg === '-p') {
      const next = argv[i + 1];
      if (next === undefined) {
        throw new Error(`Missing value after ${arg}`);
      }
      explicitPort = parsePortValue(next, arg);
      i++;
      continue;
    }
    if (arg.startsWith('--port=')) {
      explicitPort = parsePortValue(arg.slice('--port='.length), '--port');
      continue;
    }
    if (arg.startsWith('-p=')) {
      explicitPort = parsePortValue(arg.slice('-p='.length), '-p');
      continue;
    }
    if (!arg.startsWith('-') && /^\d+$/.test(arg)) {
      explicitPort = parsePortValue(arg, 'positional argument');
    }
  }

  if (explicitPort !== null) {
    return explicitPort;
  }
  if (typeof envPort === 'string' && envPort.trim().length > 0) {
    return parsePortValue(envPort, 'PORT');
  }
  return DEFAULT_PORT;
}

function isInsideRoot(rootDir: string, candidatePath: string): boolean {
  const rel = relative(rootDir, candidatePath);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function sendPlain(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function handleRequest(gameRoot: string, req: IncomingMessage, res: ServerResponse): void {
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, {
      Allow: 'GET, HEAD',
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end('Method Not Allowed\n');
    return;
  }

  let pathname: string;
  try {
    const rawUrl = req.url ?? '/';
    const rawPathOnly = rawUrl.split(/[?#]/, 1)[0] ?? '/';
    const decodedRaw = decodeURIComponent(rawPathOnly);
    if (decodedRaw.includes('\0') || decodedRaw.includes('\\')) {
      sendPlain(res, 403, 'Forbidden\n');
      return;
    }
    if (decodedRaw.split('/').some((seg) => seg === '..')) {
      sendPlain(res, 403, 'Forbidden\n');
      return;
    }
    const parsedUrl = new URL(rawUrl, `http://${DEFAULT_HOST}`);
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    sendPlain(res, 400, 'Bad Request\n');
    return;
  }

  const normalizedRel = pathname.replace(/^\/+/, '');
  const targetRel = normalizedRel === '' || pathname.endsWith('/')
    ? join(normalizedRel, 'index.html')
    : normalizedRel;

  const resolvedPath = resolve(gameRoot, targetRel);
  if (!isInsideRoot(gameRoot, resolvedPath)) {
    sendPlain(res, 403, 'Forbidden\n');
    return;
  }

  let stat;
  try {
    stat = lstatSync(resolvedPath);
  } catch {
    sendPlain(res, 404, 'Not Found\n');
    return;
  }

  let filePath = resolvedPath;
  if (stat.isDirectory()) {
    filePath = join(resolvedPath, 'index.html');
    try {
      stat = lstatSync(filePath);
    } catch {
      sendPlain(res, 404, 'Not Found\n');
      return;
    }
  }

  if (!stat.isFile()) {
    sendPlain(res, 403, 'Forbidden\n');
    return;
  }

  let realFile: string;
  try {
    realFile = realpathSync(filePath);
  } catch {
    sendPlain(res, 404, 'Not Found\n');
    return;
  }
  if (!isInsideRoot(gameRoot, realFile)) {
    sendPlain(res, 403, 'Forbidden\n');
    return;
  }

  const ext = extname(realFile).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': String(stat.size),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });

  if (method === 'HEAD') {
    res.end();
    return;
  }

  const stream = createReadStream(realFile);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendPlain(res, 500, 'Internal Server Error\n');
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

function main(): void {
  const port = parseCliPort(process.argv.slice(2), process.env.PORT);
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const gameRoot = realpathSync(join(repoRoot, 'game'));

  const server = createServer((req, res) => {
    handleRequest(gameRoot, req, res);
  });

  server.listen(port, DEFAULT_HOST, () => {
    process.stdout.write(`Serving game/ at http://${DEFAULT_HOST}:${port}/\n`);
  });

  const shutdown = (): void => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

try {
  main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`serve.ts error: ${message}\n`);
  process.exit(1);
}
