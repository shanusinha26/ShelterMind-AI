import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPlan, ValidationError } from './planner.js';
import { openStore } from './store.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = new Map([['/', ['index.html', 'text/html; charset=utf-8']], ['/app.js', ['app.js', 'text/javascript; charset=utf-8']], ['/styles.css', ['styles.css', 'text/css; charset=utf-8']]]);

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
async function readJson(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw new ValidationError('Content-Type must be application/json.');
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 32 * 1024) throw new ValidationError('Request exceeds 32 KB.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ValidationError('Invalid JSON body.'); }
}

export function createApp(store) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'");
    let path;
    try { path = new URL(req.url, 'http://localhost').pathname; }
    catch { return send(res, 400, { error: 'Invalid request URL.' }); }
    try {
      if (req.method === 'GET' && path === '/api/health') return send(res, 200, { status: 'ok', mode: 'rules-preview' });
      if (req.method === 'GET' && path === '/api/plans') return send(res, 200, { plans: store.list() });
      if (req.method === 'POST' && path === '/api/plans') {
        const input = await readJson(req);
        const plan = store.save(createPlan(input));
        return send(res, 201, { plan });
      }
      if (req.method === 'GET' && path.startsWith('/api/plans/')) {
        const id = path.slice('/api/plans/'.length);
        const plan = store.get(id);
        return plan ? send(res, 200, { plan }) : send(res, 404, { error: 'Plan not found.' });
      }
      if (req.method === 'GET' && assets.has(path)) {
        const [file, mime] = assets.get(path);
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
        return res.end(readFileSync(resolve(root, 'public', file)));
      }
      return send(res, 404, { error: 'Not found.' });
    } catch (error) {
      if (error instanceof ValidationError) return send(res, 400, { error: error.message });
      console.error('Request failed:', error.message);
      return send(res, 500, { error: 'Unable to complete request.' });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const store = openStore(process.env.DB_FILE || resolve(root, 'data', 'plans.sqlite'));
  const app = createApp(store);
  const port = Number(process.env.PORT || 5000);
  app.listen(port, '127.0.0.1', () => console.log(`ShelterMind: http://127.0.0.1:${port}`));
  const shutdown = () => app.close(() => { store.close(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
