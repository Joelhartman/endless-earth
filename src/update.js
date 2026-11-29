// flat.earth daily update. Input: the sheet's tabs as row arrays (header row first). Output: what to write back.
// node update.js in.json out.json   (in.json: {comments, players, spellings, today})
'use strict';
const {match, norm, CNAME, validState} = require('./matcher.js');
const CODE = {}; for (const [c, n] of Object.entries(CNAME)) { CODE[norm(n)] = c; CODE[c.toLowerCase()] = c; }
Object.assign(CODE, {usa: 'US', 'united states of america': 'US', uk: 'GB', 'great britain': 'GB', uae: 'AE', ksa: 'SA', 'south korea': 'KR', korea: 'KR'});
const STATE_BY = {}; for (const k of validState) { const [c, n] = k.split('|'); STATE_BY[c + '|' + norm(n.replace(/\(.*?\)/g, ''))] = n; STATE_BY[c + '|' + norm(n)] = n; }
const cleanHandle = h => String(h || '').trim().replace(/^@+/, '').toLowerCase();
const platKey = p => { const s = norm(p); return s.includes('tik') ? 'tiktok' : s.includes('you') ? 'youtube' : s.includes('insta') || s === 'ig' ? 'instagram' : s; };

function run({comments, players, spellings, today}){
  const C = comments.slice(1), P = players.slice(1), S = spellings.slice(1);
  const spell = new Map(); for (const r of S) { const c = CODE[norm(r[1])], n = c && STATE_BY[c + '|' + norm(r[2])]; if (r[0] && n) spell.set(norm(r[0]), {c, n}); }
  const have = new Set(P.map(r => platKey(r[1]) + ':' + cleanHandle(r[0])));
  const days = P.map(r => +r[6] || 0); let launchDay = 1; void launchDay;
  const dayNo = P.length ? Math.max(...days, 1) : 1; // new players this run share the next day number
  const nextDay = P.length ? dayNo + 1 : 1;
  const updates = [], newPlayers = [], newSpell = [], counts = {read: 0, added: 0, dup: 0, review: 0, notJoin: 0, fixed: 0};
  C.forEach((r, i) => {
    const row = i + 2, [plat, post, user, text, , status, , , fixC, fixS] = r;
    if (!user && !text) return;
    const fixing = status === 'Needs review' && (fixC || fixS);
    if (status && !fixing) return;
    counts.read++;
    const key = platKey(plat) + ':' + cleanHandle(user);
    let res;
    if (fixing) {
      const c = CODE[norm(fixC)], n = c && STATE_BY[c + '|' + norm(fixS)];
      if (!c || !n) { updates.push({row, status: 'Needs review', country: '', state: '', notes: 'Fix not recognised: "' + (fixC||'') + ' / ' + (fixS||'') + '". Use the names on the map.'}); counts.review++; return; }
      res = {status: 'Added', c, state: n, note: 'Fixed by hand'}; counts.fixed++;
      if (text) newSpell.push([String(text).trim(), CNAME[c], n]); spell.set(norm(text), {c, n});
    } else res = match(text, spell);
    if (res.status === 'Added' && have.has(key)) { updates.push({row, status: 'Already has a plot', country: CNAME[res.c], state: res.state, notes: ''}); counts.dup++; return; }
    if (res.status === 'Added') {
      have.add(key); counts.added++;
      newPlayers.push([cleanHandle(user), plat || '', CNAME[res.c], res.state, 0, 'No', nextDay, '', today, post || '']);
      updates.push({row, status: 'Added', country: CNAME[res.c], state: res.state, notes: res.note || ''});
    } else if (res.status === 'Needs review') { counts.review++; updates.push({row, status: 'Needs review', country: res.c ? CNAME[res.c] : '', state: res.state || '', notes: res.note}); }
    else { counts.notJoin++; updates.push({row, status: 'Not a join comment', country: '', state: '', notes: res.note || ''}); }
  });
  // map.json from every player row (old + new)
  const all = P.concat(newPlayers), map = [];
  for (const r of all) { const c = CODE[norm(r[2])], n = c && STATE_BY[c + '|' + norm(r[3])]; if (!c || !n) continue;
    map.push([cleanHandle(r[0]), c, n, Math.max(0, Math.min(4, +r[4] || 0)), /^y/i.test(String(r[5])) ? 1 : 0, +r[6] || 1, String(r[7] || '')]); }
  const log = [today, counts.read, counts.added, counts.dup, counts.review, counts.notJoin, counts.fixed ? counts.fixed + ' fixed by hand' : ''];
  return {updates, newPlayers, newSpell, map, log, counts};
}
module.exports = {run};
if (require.main === module) {
  const fs = require('fs'); const out = run(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  fs.writeFileSync(process.argv[3], JSON.stringify(out)); console.log(JSON.stringify(out.counts));
}
