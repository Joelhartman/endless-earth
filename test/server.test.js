// Runs the claim server on an in-memory database and checks every route.
process.env.EE_TEST_DB = '1'; process.env.PORT = '3911';
const fs = require('fs'), path = require('path'), assert = require('assert');
const mapPath = path.join(__dirname, '..', 'map.json'), saved = fs.readFileSync(mapPath, 'utf8');
const resetsPath = path.join(__dirname, '..', 'resets.json'), savedResets = fs.readFileSync(resetsPath, 'utf8');
fs.writeFileSync(mapPath, JSON.stringify([['bluefox','US','Texas',0,0,1,''],['maria.k','MX','Jalisco',0,0,1,'']]));
const S = require('../server.js');
const base = 'http://127.0.0.1:3911';
const post = (r, b, t) => fetch(base + '/api/' + r, {method: 'POST', headers: Object.assign({'content-type': 'application/json'}, t ? {authorization: 'Bearer ' + t} : {}), body: JSON.stringify(b)}).then(async x => ({s: x.status, j: await x.json()}));
const get = (r, t) => fetch(base + '/api/' + r, {headers: t ? {authorization: 'Bearer ' + t} : {}}).then(async x => ({s: x.status, j: await x.json()}));
(async () => {
  await S.start(); await new Promise(r => setTimeout(r, 300));
  let r;
  try {
    r = await fetch(base + '/'); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /html/);
    r = await fetch(base + '/server.js'); assert.equal(r.status, 404, 'source must not be served');
    r = await post('claim', {handle: 'nobody', code: '1234'}); assert.equal(r.s, 404, 'not on map');
    r = await post('claim', {handle: 'bluefox', code: '12'}); assert.equal(r.s, 400, 'bad code');
    r = await post('claim', {handle: '@BlueFox', code: '4821'}); assert.equal(r.s, 200); assert.ok(r.j.token); assert.equal(r.j.claimed, true); const t1 = r.j.token;
    r = await get('me', t1); assert.equal(r.j.handle, 'bluefox');
    r = await post('claim', {handle: 'bluefox', code: '4821'}); assert.equal(r.s, 200); assert.equal(r.j.claimed, false, 'same owner claiming again just logs in');
    r = await post('claim', {handle: 'bluefox', code: '9999'}); assert.equal(r.s, 409, 'someone else cannot take it');
    r = await get('claimed'); assert.deepEqual(r.j.claimed, ['bluefox']);
    for (let i = 0; i < 3; i++) { r = await post('login', {handle: 'bluefox', code: '0000'}); }
    assert.equal(r.s, 401); assert.match(r.j.error, /tries left/);
    r = await post('login', {handle: 'bluefox', code: '0000'}); assert.equal(r.s, 401, 'fifth wrong try (with the 409 above) locks');
    r = await post('login', {handle: 'bluefox', code: '4821'}); assert.equal(r.s, 423, 'locked even with right code');
    r = await post('login', {handle: 'maria.k', code: '1111'}); assert.equal(r.s, 404, 'unclaimed login');
    r = await post('logout', {}, t1); assert.equal(r.s, 200);
    r = await get('me', t1); assert.equal(r.s, 401, 'token dead after logout');
    // dispute reset clears the claim once
    fs.writeFileSync(resetsPath, JSON.stringify({bluefox: new Date(Date.now() + 1000).toISOString()}));
    await S.applyResets(); r = await get('claimed'); assert.deepEqual(r.j.claimed, []);
    r = await post('claim', {handle: 'bluefox', code: '7777'}); assert.equal(r.s, 200, 'real owner claims fresh');
    await new Promise(x => setTimeout(x, 1200)); await S.applyResets(); r = await get('claimed'); assert.deepEqual(r.j.claimed, ['bluefox'], 'reset only runs once');
    // rate limit
    let lim = 0; for (let i = 0; i < 35; i++) { const x = await post('login', {handle: 'maria.k', code: '1111'}); if (x.s === 429) lim++; } assert.ok(lim > 0, 'rate limit');
    console.log('ALL PASS');
  } catch (e) { console.error('FAIL', e.message, r && JSON.stringify(r.j)); process.exitCode = 1; }
  finally { fs.writeFileSync(mapPath, saved); fs.writeFileSync(resetsPath, savedResets); S.server.close(); process.exit(); }
})();
