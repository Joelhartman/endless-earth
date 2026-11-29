// endless.earth server: serves the map and handles claiming plots.
// Claim = handle + 4-digit house code. First claim wins; disputes are fixed with resets.json.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const ROOT = __dirname, PORT = +process.env.PORT || 3000;
const MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000, SESSION_DAYS = 365;

// ---------------------------------------------------------------- database (Postgres on Railway; in-memory PGlite for local tests)
let db = null, dbError = null;
async function initDb(){
  try {
    if (process.env.DATABASE_URL) {
      const {Pool} = require('pg');
      const pool = new Pool({connectionString: process.env.DATABASE_URL, max: 5, ssl: /sslmode=require/.test(process.env.DATABASE_URL) ? {rejectUnauthorized: false} : false});
      db = {query: (q, p) => pool.query(q, p)};
    } else if (process.env.EE_TEST_DB) {
      const {PGlite} = require('@electric-sql/pglite');
      const pg = new PGlite(); db = {query: (q, p) => pg.query(q, p)};
    } else { dbError = 'no database'; return; }
    await db.query(`create table if not exists claims (
      handle text primary key, code_hash text not null, salt text not null,
      created_at timestamptz not null default now(), fails int not null default 0, locked_until timestamptz)`);
    await db.query(`create table if not exists sessions (
      token_hash text primary key, handle text not null references claims(handle) on delete cascade,
      created_at timestamptz not null default now())`);
    await db.query(`create table if not exists resets_done (handle text not null, reset_at timestamptz not null, primary key (handle, reset_at))`);
  } catch (e) { dbError = String(e.message || e); db = null; console.error('db init failed:', dbError); }
}

// ---------------------------------------------------------------- players on the map (map.json), resets
let players = new Set(), playersAt = 0;
function loadPlayers(){
  if (Date.now() - playersAt < 30000) return players;
  playersAt = Date.now();
  try { const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'map.json'), 'utf8')); players = new Set(rows.map(r => String(r[0]).toLowerCase())); } catch (e) { players = new Set(); }
  return players;
}
async function applyResets(){ // {"handle": "ISO time"}: a claim on that name made before that time is cleared once
  if (!db) return;
  let resets = {};
  try { resets = JSON.parse(fs.readFileSync(path.join(ROOT, 'resets.json'), 'utf8')); } catch (e) { return; }
  for (const [h, at] of Object.entries(resets)) {
    const handle = cleanHandle(h), when = new Date(at); if (!handle || isNaN(when)) continue;
    const done = await db.query('select 1 from resets_done where handle=$1 and reset_at=$2', [handle, when.toISOString()]);
    if (done.rows.length) continue;
    await db.query('delete from claims where handle=$1 and created_at < $2', [handle, when.toISOString()]);
    await db.query('insert into resets_done (handle, reset_at) values ($1,$2) on conflict do nothing', [handle, when.toISOString()]);
    console.log('reset applied for', handle);
  }
}

// ---------------------------------------------------------------- helpers
const cleanHandle = h => String(h || '').trim().replace(/^@+/, '').toLowerCase().slice(0, 60);
const validCode = c => /^\d{4}$/.test(String(c || ''));
const hashCode = (code, salt) => crypto.scryptSync(String(code), salt, 32).toString('hex');
const sameHash = (a, b) => { const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex'); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
async function newSession(handle){ const token = crypto.randomBytes(32).toString('hex'); await db.query('insert into sessions (token_hash, handle) values ($1,$2)', [sha(token), handle]); return token; }
async function sessionHandle(req){
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || ''); if (!m) return null;
  const r = await db.query(`select handle from sessions where token_hash=$1 and created_at > now() - interval '${SESSION_DAYS} days'`, [sha(m[1])]);
  return r.rows[0] ? r.rows[0].handle : null;
}
const hits = new Map(); // simple per-IP limit: 30 API writes a minute
function limited(req){
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < 60000); h.push(now); hits.set(ip, h); return h.length > 30;
}
function send(res, code, obj){ res.writeHead(code, {'content-type': 'application/json', 'cache-control': 'no-store'}); res.end(JSON.stringify(obj)); }
function body(req){ return new Promise(ok => { let s = ''; req.on('data', d => { s += d; if (s.length > 4096) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { ok({}); } }); }); }

// ---------------------------------------------------------------- API
async function api(req, res, route){
  if (!db) return send(res, 503, {error: 'Claiming is not switched on yet.'});
  if (route === 'claimed' && req.method === 'GET') {
    const r = await db.query('select handle from claims'); return send(res, 200, {claimed: r.rows.map(x => x.handle)});
  }
  if (route === 'me' && req.method === 'GET') {
    const h = await sessionHandle(req); return h ? send(res, 200, {handle: h}) : send(res, 401, {error: 'Not logged in.'});
  }
  if (req.method !== 'POST') return send(res, 404, {error: 'Not found.'});
  if (limited(req)) return send(res, 429, {error: 'Too many tries. Wait a minute and try again.'});
  const b = await body(req), handle = cleanHandle(b.handle);
  if (route === 'logout') { const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || ''); if (m) await db.query('delete from sessions where token_hash=$1', [sha(m[1])]); return send(res, 200, {ok: true}); }
  if (!handle) return send(res, 400, {error: 'Type your handle.'});
  if (!validCode(b.code)) return send(res, 400, {error: 'Your house code is 4 numbers.'});
  if (route === 'claim') {
    if (!loadPlayers().has(handle)) return send(res, 404, {error: 'That handle is not on the map yet. New plots are added every morning after you comment.'});
    const salt = crypto.randomBytes(16).toString('hex');
    const ins = await db.query('insert into claims (handle, code_hash, salt) values ($1,$2,$3) on conflict (handle) do nothing returning handle', [handle, hashCode(b.code, salt), salt]);
    if (ins.rows.length) return send(res, 200, {handle, token: await newSession(handle), claimed: true});
    return login(res, handle, b.code, true); // already claimed: same handle + right code just logs in
  }
  if (route === 'login') return login(res, handle, b.code, false);
  return send(res, 404, {error: 'Not found.'});
}
async function login(res, handle, code, fromClaim){
  const r = await db.query('select code_hash, salt, fails, locked_until from claims where handle=$1', [handle]);
  const c = r.rows[0];
  if (!c) return send(res, 404, {error: 'Nobody has claimed @' + handle + ' yet. Find your plot on the map and claim it.'});
  if (c.locked_until && new Date(c.locked_until) > new Date()) return send(res, 423, {error: 'Too many wrong codes. Try again in 15 minutes.'});
  if (!sameHash(hashCode(code, c.salt), c.code_hash)) {
    const fails = c.fails + 1, lock = fails >= MAX_FAILS;
    await db.query('update claims set fails=$2, locked_until=$3 where handle=$1', [handle, lock ? 0 : fails, lock ? new Date(Date.now() + LOCK_MS).toISOString() : null]);
    return send(res, fromClaim ? 409 : 401, {error: fromClaim ? '@' + handle + ' is already claimed. If this is your account, message @endless.earth on Instagram.' : (lock ? 'Too many wrong codes. Try again in 15 minutes.' : 'Wrong house code. ' + (MAX_FAILS - fails) + ' tries left.')});
  }
  await db.query('update claims set fails=0, locked_until=null where handle=$1', [handle]);
  return send(res, 200, {handle, token: await newSession(handle), claimed: false});
}

// ---------------------------------------------------------------- static files
const TYPES = {'.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'};
const PUBLIC = new Set(['index.html', 'map.json', 'favicon.ico']);
function serveStatic(req, res, p){
  const name = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
  if (!PUBLIC.has(name)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(ROOT, name), (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'cache-control': name === 'index.html' ? 'no-cache' : 'no-cache, max-age=0'});
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const p = (req.url || '/').split('?')[0];
  try {
    if (p.startsWith('/api/')) return await api(req, res, p.slice(5));
    if (p === '/health') return send(res, 200, {ok: true, db: !!db, error: db ? undefined : dbError});
    return serveStatic(req, res, p);
  } catch (e) { console.error(e); send(res, 500, {error: 'Something went wrong. Try again.'}); }
});

async function start(){
  await initDb(); await applyResets().catch(e => console.error('resets:', e.message));
  setInterval(() => applyResets().catch(() => {}), 60000);
  server.listen(PORT, '0.0.0.0', () => console.log('endless.earth on port ' + PORT + (db ? ' with database' : ' (no database: ' + dbError + ')')));
}
if (require.main === module) start();
module.exports = {start, server, initDb, applyResets, api};
