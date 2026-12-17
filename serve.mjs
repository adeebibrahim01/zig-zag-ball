// Tiny static server for dist/ with a strict Content-Security-Policy,
// close to what YouTube Playables applies, so violations show up locally.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve('dist');
const port = Number(process.env.PORT) || 8080;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const csp = [
  "default-src 'none'",
  "script-src 'self' blob: https://www.youtube.com/game_api/v1 https://www.youtube.com/game_api/v0",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' blob: data:",
  "font-src 'self' https://fonts.gstatic.com",
  "worker-src 'self' blob:",
].join('; ');

const shots = process.argv.includes('--shots');

createServer(async (req, res) => {
  // Dev only (--shots): lets the test build save thumbnail images into thumbnails/.
  const shot = shots && req.method === 'POST' && /^\/_shot\/([a-z0-9-]+)\.png$/.exec(req.url || '');
  if (shot) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    await mkdir('thumbnails', { recursive: true });
    await writeFile(join('thumbnails', shot[1] + '.png'), Buffer.concat(chunks));
    res.writeHead(200).end('ok');
    return;
  }
  let path = decodeURIComponent((req.url || '/').split('?')[0]);
  if (path.endsWith('/')) path += 'index.html';
  // The local SDK harness lives outside dist/ and is never shipped.
  const inTest = path.startsWith('/_test/');
  const base = inTest ? resolve('test') : root;
  if (inTest) path = path.slice(6);
  const file = normalize(join(base, path));
  if (!file.startsWith(base)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      ...(inTest ? {} : { 'Content-Security-Policy': csp }),
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch (e) {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log('Serving dist/ at http://localhost:' + port));
