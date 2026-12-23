import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const text = (message: string, status: number) => new Response(message, { status });

/** Serves the built client. Unknown paths without a file extension get index.html. */
export async function serveStatic(
  request: Request,
  pathname: string,
  distDir: string,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return text('Bad request', 400);
  }
  const root = resolve(distDir);
  const file = resolve(root, `.${path}`);
  if (
    path.includes('\0') ||
    path.includes('\\') ||
    path.split('/').some((part) => part.startsWith('.')) ||
    (file !== root && !file.startsWith(root + sep))
  ) {
    return text('Not found', 404);
  }
  const found = await fileResponse(request, file, path);
  if (found) return found;
  if (extname(path)) return text('Not found', 404);
  return (
    (await fileResponse(request, resolve(root, 'index.html'), '/index.html')) ??
    text('The client has not been built yet. Run: bun run build', 404)
  );
}

async function fileResponse(
  request: Request,
  file: string,
  path: string,
): Promise<Response | undefined> {
  const info = await stat(file).catch(() => undefined);
  if (!info?.isFile()) return;
  const etag = `W/"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
  const headers = new Headers({
    ETag: etag,
    // Vite puts a content hash in the names under /assets/. Everything else is revalidated.
    'Cache-Control': path.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  });
  if (request.headers.get('if-none-match') === etag)
    return new Response(null, { status: 304, headers });
  const body = Bun.file(file);
  headers.set(
    'Content-Type',
    path.endsWith('.webmanifest') ? 'application/manifest+json' : body.type,
  );
  if (path.endsWith('.pdf')) headers.set('Content-Disposition', 'inline');
  return new Response(body, { headers });
}
