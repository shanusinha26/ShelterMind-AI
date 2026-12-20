import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ValidationError } from './planner.js';
import { openStore } from './store.js';
import {createPlanningService} from './agent.js';
import {createGeminiClient,DEFAULT_MODEL} from './gemini.js';
import {createWeatherLookup} from './weather.js';
import {withScenarioReview} from './scenarios.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = new Map([['/', ['index.html', 'text/html; charset=utf-8']], ['/app.js', ['app.js', 'text/javascript; charset=utf-8']], ['/transport.js',['transport.js','text/javascript; charset=utf-8']], ['/visualization.js',['visualization.js','text/javascript; charset=utf-8']], ['/styles.css', ['styles.css', 'text/css; charset=utf-8']]]);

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

export function createApp(store,planning=createPlanningService()) {
  let externalBusy=false;
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'");
    const host=String(req.headers.host||'');
    if(!/^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(host))return send(res,403,{error:'Only localhost and 127.0.0.1 are accepted.'});
    let path;
    try { path = new URL(req.url, 'http://localhost').pathname; }
    catch { return send(res, 400, { error: 'Invalid request URL.' }); }
    try {
      if (req.method === 'GET' && path === '/api/health') return send(res, 200, { status: 'ok', mode: 'rules-preview', agentAvailable:planning.agentAvailable });
      if (req.method === 'GET' && path === '/api/plans') return send(res, 200, { plans: store.list() });
      if (req.method === 'POST' && path === '/api/plans') {
        if(req.headers.origin&&req.headers.origin!==`http://${host}`)return send(res,403,{error:'Only the local workspace may create plans.'});
        const input = await readJson(req);
        // Prevent concurrent outbound agent/weather jobs on this local prototype.
        const outbound=input?.mode==='agent'||input?.weather?.enabled===true;
        if(outbound&&externalBusy)return send(res,429,{error:'Another external planning job is running. Try again shortly.'});
        if(outbound)externalBusy=true;
        try{
          const plan=store.save(await planning.plan(input));
          return send(res,201,{plan});
        }finally{if(outbound)externalBusy=false;}
      }
      if (req.method === 'GET' && path.startsWith('/api/plans/')) {
        const id = path.slice('/api/plans/'.length);
        const plan = store.get(id);
        return plan ? send(res, 200, { plan:withScenarioReview(plan) }) : send(res, 404, { error: 'Plan not found.' });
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
  const envPath=resolve(root,'.env');
  if(existsSync(envPath))process.loadEnvFile(envPath);
  const store = openStore(process.env.DB_FILE || resolve(root, 'data', 'plans.sqlite'));
  const gemini=createGeminiClient({apiKey:process.env.GEMINI_API_KEY,model:process.env.GEMINI_MODEL||DEFAULT_MODEL});
  const planning=createPlanningService({gemini,weatherLookup:createWeatherLookup()});
  const app = createApp(store,planning);
  const port = Number(process.env.PORT || 5000);
  app.listen(port, '127.0.0.1', () => console.log(`ShelterMind: http://127.0.0.1:${port} | Gemini ${gemini?'configured':'not configured'}`));
  const shutdown = () => app.close(() => { store.close(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
