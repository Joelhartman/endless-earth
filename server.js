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
    await db.query(`create table if not exists plots (
      handle text primary key references claims(handle) on delete cascade, level int not null default 0, condition int not null default 100,
      res jsonb not null default '{}'::jsonb, last_day text, created_at timestamptz not null default now())`);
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
    await db.query('delete from claims where handle=$1 and created_at < $2', [handle, when.toISOString()]); // plot row goes with it (cascade)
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

// ---------------------------------------------------------------- plot economy (the server decides everything; the phone only asks)
const RES = ['food', 'wood', 'stone', 'water', 'oil', 'metal'];
const LEVELS = ['Frame', 'Cabin', 'House', 'Homestead', 'Estate'], MULT = [1, 1.5, 2, 3, 4];
const COST = [ // cost to go from level i to i+1
  {wood: 20, stone: 6},
  {wood: 45, stone: 25, water: 10},
  {wood: 70, stone: 50, food: 30, metal: 12},
  {wood: 110, stone: 90, food: 60, metal: 35, oil: 20},
];
const UPKEEP = [{}, {food: 1, water: 1}, {food: 2, water: 2}, {food: 3, water: 3, wood: 1}, {food: 4, water: 4, wood: 2, oil: 1}];
const BUFFER_DAYS = 2;
let RICH = null, ROWS = null, rowsAt = 0;
function richness(){
  if (RICH) return RICH; RICH = new Map();
  try { const src = fs.readFileSync(path.join(ROOT, 'src', 'world-data.js'), 'utf8'); const W = JSON.parse(src.slice(src.indexOf('=') + 1, src.lastIndexOf(';')));
    for (const p of W.P) { const k = (p.c + '|' + p.n).toLowerCase(); if (!RICH.has(k)) RICH.set(k, p.r); } } catch (e) { console.error('world data:', e.message); }
  return RICH;
}
function mapRow(handle){
  if (!ROWS || Date.now() - rowsAt > 30000) { rowsAt = Date.now(); ROWS = new Map(); try { for (const r of JSON.parse(fs.readFileSync(path.join(ROOT, 'map.json'), 'utf8'))) ROWS.set(String(r[0]).toLowerCase(), r); } catch (e) {} }
  return ROWS.get(handle);
}
function easternDay(d){ return new Intl.DateTimeFormat('en-CA', {timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'}).format(d || new Date()); }
const dayNum = s => Math.round(Date.parse(s + 'T12:00:00Z') / 86400000);
function rates(r, level, condition){ const out = {}; RES.forEach((k, i) => out[k] = Math.max(1, Math.round((1 + (r[i] || 0)) * 2 * MULT[level] * Math.max(0.3, condition / 100)))); return out; }
async function getPlot(handle){
  let q = await db.query('select level, condition, res, last_day from plots where handle=$1', [handle]);
  if (!q.rows.length) { const lvl = Math.max(0, Math.min(4, +((mapRow(handle) || [])[3]) || 0)); await db.query("insert into plots (handle, level) values ($1,$2) on conflict do nothing", [handle, lvl]); q = await db.query('select level, condition, res, last_day from plots where handle=$1', [handle]); }
  return q.rows[0];
}
function plotState(handle, p){
  const row = mapRow(handle) || [], r = richness().get(String((row[1] || '') + '|' + (row[2] || '')).toLowerCase()) || [1, 1, 1, 1, 1, 1];
  const today = easternDay(), gap = p.last_day ? dayNum(today) - dayNum(p.last_day) : 1;
  const days = Math.max(0, Math.min(BUFFER_DAYS, gap)), missed = Math.max(0, gap - BUFFER_DAYS);
  const rate = rates(r, p.level, p.condition), pending = {}; RES.forEach(k => pending[k] = rate[k] * days);
  const res = Object.assign(Object.fromEntries(RES.map(k => [k, 0])), p.res || {});
  const next = p.level < 4 ? COST[p.level] : null, upkeep = UPKEEP[p.level];
  return {handle, level: p.level, levelName: LEVELS[p.level], condition: p.condition, res, rate, pending, canCollect: days > 0, days, missed,
    upkeep, next: next ? {to: LEVELS[p.level + 1], cost: next, afford: RES.every(k => res[k] >= (next[k] || 0))} : null, today};
}
async function collect(handle){
  const p = await getPlot(handle), st = plotState(handle, p);
  if (!st.canCollect) return {error: 'Already collected today. Come back tomorrow.', state: st};
  const res = Object.assign({}, st.res); RES.forEach(k => res[k] += st.pending[k]);
  let paid = true; for (const [k, v] of Object.entries(st.upkeep)) { if (res[k] >= v * st.days) res[k] -= v * st.days; else { paid = false; res[k] = 0; } }
  let cond = p.condition - st.missed * 10; cond = paid ? Math.min(100, cond + 10) : cond - 10; cond = Math.max(30, Math.min(100, cond));
  // only write if nobody collected in between (same last_day): stops double taps from two phones
  const u = await db.query('update plots set res=$2, condition=$3, last_day=$4 where handle=$1 and last_day is not distinct from $5 returning handle', [handle, JSON.stringify(res), cond, st.today, p.last_day]);
  if (!u.rows.length) return {error: 'Already collected today. Come back tomorrow.', state: plotState(handle, await getPlot(handle))};
  return {collected: st.pending, paidUpkeep: paid, state: plotState(handle, await getPlot(handle))};
}
async function upgrade(handle){
  const p = await getPlot(handle), st = plotState(handle, p);
  if (!st.next) return {error: 'Your Estate is already the top level.', state: st};
  if (!st.next.afford) return {error: 'Not enough resources yet.', state: st};
  const res = Object.assign({}, st.res); for (const [k, v] of Object.entries(st.next.cost)) res[k] -= v;
  const u = await db.query('update plots set res=$2, level=level+1 where handle=$1 and level=$3 returning level', [handle, JSON.stringify(res), p.level]);
  if (!u.rows.length) return {error: 'Something changed. Try again.', state: plotState(handle, await getPlot(handle))};
  return {upgraded: LEVELS[u.rows[0].level], state: plotState(handle, await getPlot(handle))};
}

// ---------------------------------------------------------------- API
async function api(req, res, route){
  if (!db) return send(res, 503, {error: 'Claiming is not switched on yet.'});
  if (route === 'claimed' && req.method === 'GET') {
    const r = await db.query('select c.handle, p.level from claims c left join plots p on p.handle=c.handle');
    return send(res, 200, {claimed: r.rows.map(x => x.handle), levels: Object.fromEntries(r.rows.filter(x => x.level != null).map(x => [x.handle, x.level]))});
  }
  if (route === 'me' && req.method === 'GET') {
    const h = await sessionHandle(req); return h ? send(res, 200, {handle: h}) : send(res, 401, {error: 'Not logged in.'});
  }
  if (route === 'plot' && req.method === 'GET') {
    const h = await sessionHandle(req); if (!h) return send(res, 401, {error: 'Log in first.'});
    return send(res, 200, {state: plotState(h, await getPlot(h))});
  }
  if ((route === 'collect' || route === 'upgrade') && req.method === 'POST') {
    if (limited(req)) return send(res, 429, {error: 'Too many tries. Wait a minute and try again.'});
    const h = await sessionHandle(req); if (!h) return send(res, 401, {error: 'Log in first.'});
    const out = route === 'collect' ? await collect(h) : await upgrade(h);
    return send(res, out.error ? 409 : 200, out);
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
module.exports = {start, server, initDb, applyResets, api, _test: {easternDay, rates, COST, UPKEEP}, db: () => db};
