// Builds the website and serves it to this computer only, with folders and a page for what is missing, as GitHub Pages does.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { ROOT } from './deck.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

/** `name`: test files run side by side, so each builds its own. */
export async function serveWebsite(name) {
  const folder = `${ROOT}build/${name}/`;
  execFileSync('python3', [ROOT + 'tools/site.py', folder], { stdio: ['ignore', 'ignore', 'inherit'] });
  const server = createServer((request, answer) => {
    let file = normalize(join(folder, decodeURIComponent(new URL(request.url, 'http://x').pathname)));
    if (file.startsWith(folder) && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!file.startsWith(folder) || !existsSync(file)) { answer.writeHead(404, { 'content-type': TYPES['.html'] }).end(readFileSync(folder + '404.html')); return; }
    answer.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { folder, address: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
