import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

function parsePortNumber(raw: string, source: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid port from ${source}: "${raw}"`);
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value) || value < 0 || value > 65535) {
    throw new Error(`Port out of range (0-65535) from ${source}: ${raw}`);
  }
  return value;
}

function resolvePort(argv: readonly string[], env: NodeJS.ProcessEnv): number {
  let cliPort: number | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;

    if (token === '--help' || token === '-h') {
      process.stdout.write(
        'Usage: node serve.ts [--port N | --port=N | -p N | -p=N | N]\n',
      );
      process.exit(0);
    }

    if (token === '--port' || token === '-p') {
      const next = argv[i + 1];
      if (next === undefined) {
        throw new Error(`Missing value after ${token}`);
      }
      cliPort = parsePortNumber(next, token);
      i += 1;
      continue;
    }

    if (token.startsWith('--port=')) {
      cliPort = parsePortNumber(token.slice('--port='.length), '--port');
      continue;
    }

    if (token.startsWith('-p=')) {
      cliPort = parsePortNumber(token.slice('-p='.length), '-p');
      continue;
    }

    if (!token.startsWith('-') && cliPort === null) {
      cliPort = parsePortNumber(token, 'positional argument');
      continue;
    }

    throw new Error(`Unrecognized argument: ${token}`);
  }

  if (cliPort !== null) {
    return cliPort;
  }

  if (env.PORT && env.PORT.trim().length > 0) {
    return parsePortNumber(env.PORT, 'PORT');
  }

  return DEFAULT_PORT;
}

function isWithinRoot(candidatePath: string, rootPath: string): boolean {
  return candidatePath === rootPath || candidatePath.startsWith(`${rootPath}${sep}`);
}

function sendPlain(
  res: ServerResponse,
  statusCode: number,
  body: string,
  method: string,
  extraHeaders?: Record<string, string>,
): void {
  const payload = Buffer.from(body, 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': String(payload.byteLength),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extraHeaders,
  });
  if (method === 'HEAD') {
    res.end();
  } else {
    res.end(payload);
  }
}

function resolveStaticFile(
  rawUrl: string,
  gameRootReal: string,
): { status: 200; filePath: string } | { status: 400 | 403 | 404; message: string } {
  // Inspect the raw request-target path before WHATWG URL normalization collapses "..".
  const rawPathPart = rawUrl.split(/[?#]/, 1)[0] ?? '/';
  if (!rawPathPart.startsWith('/') || rawPathPart.startsWith('//')) {
    return { status: 400, message: 'Bad Request' };
  }
  let rawDecoded: string;
  try {
    rawDecoded = decodeURIComponent(rawPathPart);
  } catch {
    return { status: 400, message: 'Bad Request' };
  }

  if (rawDecoded.includes('\0')) {
    return { status: 400, message: 'Bad Request' };
  }

  // Reject Windows separators and any parent-directory traversal segments early.
  if (rawDecoded.includes('\\') || rawDecoded.split('/').includes('..')) {
    return { status: 403, message: 'Forbidden' };
  }

  let pathname: string;
  try {
    const parsed = new URL(rawUrl, `http://${HOST}`);
    if (parsed.origin !== `http://${HOST}`) {
      return { status: 400, message: 'Bad Request' };
    }
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return { status: 400, message: 'Bad Request' };
  }

  if (pathname.includes('\0')) {
    return { status: 400, message: 'Bad Request' };
  }

  if (pathname.includes('\\')) {
    return { status: 403, message: 'Forbidden' };
  }

  const rawSegments = pathname.split('/');
  const cleanSegments: string[] = [];
  for (const seg of rawSegments) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      return { status: 403, message: 'Forbidden' };
    }
    cleanSegments.push(seg);
  }

  const relativePath =
    cleanSegments.length === 0 || pathname.endsWith('/')
      ? join(...cleanSegments, 'index.html')
      : join(...cleanSegments);

  let candidate = resolve(gameRootReal, relativePath);
  if (!isWithinRoot(candidate, gameRootReal)) {
    return { status: 403, message: 'Forbidden' };
  }

  let st;
  try {
    st = statSync(candidate);
  } catch {
    return { status: 404, message: 'Not Found' };
  }

  if (st.isDirectory()) {
    candidate = join(candidate, 'index.html');
    try {
      st = statSync(candidate);
    } catch {
      return { status: 404, message: 'Not Found' };
    }
  }

  if (!st.isFile()) {
    return { status: 404, message: 'Not Found' };
  }

  let realTarget: string;
  try {
    realTarget = realpathSync(candidate);
  } catch {
    return { status: 404, message: 'Not Found' };
  }

  if (!isWithinRoot(realTarget, gameRootReal)) {
    return { status: 403, message: 'Forbidden' };
  }

  return { status: 200, filePath: realTarget };
}

function startServer(): void {
  const port = resolvePort(process.argv.slice(2), process.env);
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  let gameRootReal: string;
  try {
    gameRootReal = realpathSync(join(repoRoot, 'game'));
    if (!statSync(gameRootReal).isDirectory()) {
      throw new Error('game/ is not a directory');
    }
  } catch (err) {
    throw new Error(
      `Unable to serve static game directory: ${(err as Error).message}`,
    );
  }

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      sendPlain(res, 405, 'Method Not Allowed', method, { Allow: 'GET, HEAD' });
      return;
    }

    const resolved = resolveStaticFile(req.url ?? '/', gameRootReal);
    if (resolved.status !== 200) {
      sendPlain(res, resolved.status, resolved.message, method);
      return;
    }

    let content: Buffer;
    try {
      content = readFileSync(resolved.filePath);
    } catch {
      sendPlain(res, 500, 'Internal Server Error', method);
      return;
    }

    const mime =
      MIME_BY_EXT[extname(resolved.filePath).toLowerCase()] ??
      'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': String(content.byteLength),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });

    if (method === 'HEAD') {
      res.end();
    } else {
      res.end(content);
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      process.stderr.write(`Port ${port} is already in use on ${HOST}\n`);
    } else {
      process.stderr.write(`Server error: ${err.message}\n`);
    }
    process.exit(1);
  });

  server.listen(port, HOST, () => {
    const addr = server.address();
    const activePort = typeof addr === 'object' && addr !== null ? addr.port : port;
    process.stdout.write(`Stardust Voyage static server listening at http://${HOST}:${activePort}/\n`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.stdout.write(`Received ${signal}, shutting down...\n`);
    server.closeIdleConnections?.();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => {
      server.closeAllConnections?.();
      process.exit(0);
    }, 1500).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

try {
  startServer();
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
}
