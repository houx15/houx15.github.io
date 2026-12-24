// Read-only Cloudflare Worker serving public picture sizes from R2.
// - GET and HEAD only; no write or delete path exists.
// - Serves only content-hashed WebP objects under /w/<hash>-<size>.webp.
// - Everything else returns 404 (or 405 for disallowed methods).

const PUBLIC_OBJECT_PATH_RE = /^\/w\/([a-f0-9]{16,64}-\d+\.webp)$/;
const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

function buildHeaders(key, obj) {
  const headers = new Headers();
  headers.set('Content-Type', 'image/webp');
  headers.set('Cache-Control', IMMUTABLE_CACHE_CONTROL);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Access-Control-Allow-Origin', '*');
  const etag = obj?.httpEtag || `"${key}"`;
  headers.set('ETag', etag);
  if (typeof obj?.size === 'number' && Number.isFinite(obj.size)) {
    headers.set('Content-Length', String(obj.size));
  }
  return headers;
}

export default {
  async fetch(request, env) {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: {
          Allow: 'GET, HEAD',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    let pathname = '';
    try {
      pathname = new URL(request.url).pathname;
    } catch {
      return new Response('Not Found', { status: 404 });
    }

    const match = PUBLIC_OBJECT_PATH_RE.exec(pathname);
    if (!match || !env?.PUBLIC_PICTURES) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'X-Content-Type-Options': 'nosniff' },
      });
    }

    const key = `w/${match[1]}`;

    if (method === 'HEAD') {
      const headObj = typeof env.PUBLIC_PICTURES.head === 'function'
        ? await env.PUBLIC_PICTURES.head(key)
        : await env.PUBLIC_PICTURES.get(key);
      if (!headObj) {
        return new Response(null, {
          status: 404,
          headers: { 'X-Content-Type-Options': 'nosniff' },
        });
      }
      return new Response(null, {
        status: 200,
        headers: buildHeaders(key, headObj),
      });
    }

    const obj = await env.PUBLIC_PICTURES.get(key);
    if (!obj) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'X-Content-Type-Options': 'nosniff' },
      });
    }

    const headers = buildHeaders(key, obj);
    const ifNoneMatch = request.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch === headers.get('ETag')) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(obj.body, {
      status: 200,
      headers,
    });
  },
};
