// Plot economy: collect once a day, 2-day buffer, upkeep, condition, upgrades.
process.env.EE_TEST_DB = '1'; process.env.PORT = '3912';
const fs = require('fs'), path = require('path'), assert = require('assert');
const mapPath = path.join(__dirname, '..', 'map.json'), saved = fs.readFileSync(mapPath, 'utf8');
fs.writeFileSync(mapPath, JSON.stringify([['bluefox','US','Texas',0,0,1,''],['sandy','SA','Riyadh',0,0,1,'']]));
const S = require('../server.js'), base = 'http://127.0.0.1:3912';
const call = (r, t, b) => fetch(base + '/api/' + r, {method: b ? 'POST' : 'GET', headers: Object.assign({'content-type': 'application/json'}, t ? {authorization: 'Bearer ' + t} : {}), body: b ? JSON.stringify(b) : undefined}).then(async x => ({s: x.status, j: await x.json()}));
const dayAgo = n => S._test.easternDay(new Date(Date.now() - n * 86400000));
(async () => {
  await S.start(); await new Promise(r => setTimeout(r, 300)); let r;
  try {
    const t = (await call('claim', null, {handle: 'bluefox', code: '4821'})).j.token;
    r = await call('plot', t); assert.equal(r.s, 200); const st = r.j.state;
    assert.equal(st.level, 0); assert.equal(st.canCollect, true); assert.ok(st.rate.food > st.rate.wood, 'Texas richer in food than wood');
    r = await call('plot'); assert.equal(r.s, 401, 'needs login');
    r = await call('collect', t, {}); assert.equal(r.s, 200); assert.deepEqual(r.j.collected, st.pending);
    r = await call('collect', t, {}); assert.equal(r.s, 409, 'only once a day');
    const db = S.db();
    // 5 days away: only 2 days paid out, condition drops (3 missed days)
    await db.query('update plots set last_day=$2 where handle=$1', ['bluefox', dayAgo(5)]);
    r = await call('plot', t); assert.equal(r.j.state.days, 2); assert.equal(r.j.state.missed, 3);
    const before = r.j.state.res.food; r = await call('collect', t, {}); assert.equal(r.j.state.res.food, before + r.j.collected.food);
    assert.ok(r.j.state.condition < 100, 'missed days wear the plot: ' + r.j.state.condition);
    // can't upgrade without resources, then can once rich enough
    await db.query("update plots set res='{\"wood\":5,\"stone\":1}' where handle=$1", ['bluefox']);
    r = await call('upgrade', t, {}); assert.equal(r.s, 409);
    await db.query("update plots set res='{\"wood\":25,\"stone\":10,\"food\":5,\"water\":5}' where handle=$1", ['bluefox']);
    r = await call('upgrade', t, {}); assert.equal(r.s, 200); assert.equal(r.j.upgraded, 'Cabin'); assert.equal(r.j.state.res.wood, 5); assert.equal(r.j.state.res.stone, 4);
    r = await call('claimed'); assert.equal(r.j.levels.bluefox, 1, 'map sees the new level');
    // upkeep: cabin needs 1 food + 1 water a day; with none left condition drops instead of going negative
    await db.query("update plots set res='{}', condition=100, last_day=$2 where handle=$1", ['bluefox', dayAgo(1)]);
    r = await call('collect', t, {}); assert.equal(r.j.paidUpkeep, true, 'fresh production covers upkeep');
    for (const k of Object.keys(r.j.state.res)) assert.ok(r.j.state.res[k] >= 0, 'never negative');
    // double collect race from two phones
    await db.query('update plots set last_day=$2 where handle=$1', ['bluefox', dayAgo(1)]);
    const [a, b] = await Promise.all([call('collect', t, {}), call('collect', t, {})]);
    assert.equal([a.s, b.s].filter(x => x === 200).length, 1, 'only one of two simultaneous collects pays');
    // desert player gets at least a trickle of wood
    const t2 = (await call('claim', null, {handle: 'sandy', code: '1111'})).j.token;
    r = await call('plot', t2); assert.ok(r.j.state.rate.wood >= 1 && r.j.state.rate.oil > r.j.state.rate.wood, JSON.stringify(r.j.state.rate));
    console.log('ECONOMY PASS', JSON.stringify(r.j.state.rate));
  } catch (e) { console.error('FAIL', e.stack, r && JSON.stringify(r.j)); process.exitCode = 1; }
  finally { fs.writeFileSync(mapPath, saved); S.server.close(); process.exit(); }
})();
