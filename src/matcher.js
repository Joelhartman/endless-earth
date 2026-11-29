// flat.earth comment matcher: turns "Texas USA 🇺🇸" into {country: 'US', state: 'Texas'}.
// match(comment, spellings) -> {status, c, state, note}. status: 'Added' | 'Needs review' | 'Not a join comment'
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'world-data.js'), 'utf8');
const W = JSON.parse(src.slice(src.indexOf('=') + 1, src.lastIndexOf(';')));

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/ı/g, 'i').toLowerCase()
  .replace(/[’'`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const COUNTRY = {
  US: 'united states,united states of america,usa,u s a,america,merica', CA: 'canada,canadian', MX: 'mexico', BR: 'brazil,brasil', AR: 'argentina',
  CO: 'colombia', GB: 'uk,u k,united kingdom,great britain,britain', IE: 'ireland,eire,republic of ireland', FR: 'france', DE: 'germany,deutschland',
  ES: 'spain,espana', IT: 'italy,italia', NL: 'netherlands,the netherlands,holland,nederland', PL: 'poland,polska', SE: 'sweden,sverige',
  NG: 'nigeria,naija', ZA: 'south africa,rsa,mzansi', KE: 'kenya', EG: 'egypt,misr', TR: 'turkey,turkiye', SA: 'saudi arabia,saudi,ksa',
  AE: 'uae,united arab emirates,emirates', IN: 'india,bharat', PK: 'pakistan', PH: 'philippines,pilipinas,pinas,phillipines,philipines,phillippines',
  ID: 'indonesia', JP: 'japan,nippon', KR: 'south korea,korea,republic of korea', AU: 'australia,aussie,straya', NZ: 'new zealand,aotearoa,nz',
};
const UPPER_CODES = {US: 'US', PH: 'PH', NG: 'NG', ZA: 'SA_NO', MX: 'MX', CA: 'CAN', AU: 'AUS', IN: 'IND', DE: 'GER', BR: 'BRA', IT: 'ITA', ES: 'ESP', FR: 'FRA', PK: 'PAK', KE: 'KEN', JP: 'JPN', KR: 'KOR', TR: 'TUR', CO: 'COL', AR: 'ARG', NL: 'NED', SE: 'SWE', PL: 'POL', EG: 'EGY', IE: 'IRL', NZ: 'NZL', ID: 'INA', GB: 'GBR'};

// [country, state, comma-separated aliases]
const STATE_ALIASES = [
  ['US','New York','nyc,new york city,brooklyn,bronx,queens,manhattan'], ['US','California','los angeles,san francisco,san diego,bay area,socal,norcal,cali'],
  ['US','Illinois','chicago'], ['US','Texas','houston,dallas,austin,san antonio,el paso'], ['US','Florida','miami,orlando,tampa,jacksonville'],
  ['US','Georgia','atlanta'], ['US','Washington','seattle'], ['US','Massachusetts','boston'], ['US','Arizona','phoenix,tucson'], ['US','Nevada','las vegas,vegas'],
  ['US','Colorado','denver'], ['US','Pennsylvania','philadelphia,philly,pittsburgh'], ['US','Michigan','detroit'], ['US','Tennessee','nashville,memphis'],
  ['US','Louisiana','new orleans,nola'], ['US','Oregon','portland oregon'], ['US','Minnesota','minneapolis'], ['US','District of Columbia','dc,washington dc,d c'],
  ['CA','Ontario','toronto,ottawa'], ['CA','British Columbia','vancouver'], ['CA','Québec','quebec,montreal'], ['CA','Alberta','calgary,edmonton'], ['CA','Manitoba','winnipeg'],
  ['GB','England','london,manchester,birmingham,liverpool,leeds,bristol,newcastle,sheffield'], ['GB','Scotland','glasgow,edinburgh'], ['GB','Wales','cardiff'], ['GB','Northern Ireland','belfast,ni'],
  ['IN','Maharashtra','mumbai,bombay,pune'], ['IN','Karnataka','bangalore,bengaluru'], ['IN','Tamil Nadu','chennai'], ['IN','Telangana','hyderabad india'],
  ['IN','West Bengal','kolkata,calcutta'], ['IN','Delhi','new delhi,ncr delhi'], ['IN','Uttar Pradesh','lucknow'], ['IN','Gujarat','ahmedabad'],
  ['PK','Sindh','karachi,sind'], ['PK','Punjab','lahore,faisalabad,rawalpindi'], ['PK','Khyber Pakhtunkhwa','kpk,kp,peshawar'], ['PK','Balochistan','quetta,baluchistan'], ['PK','Islamabad','islamabad'],
  ['PH','National Capital Region','manila,metro manila,ncr,quezon city,makati,taguig,pasig'], ['PH','Central Visayas (Region VII)','cebu,bohol'], ['PH','Davao (Region XI)','davao'],
  ['PH','CALABARZON (Region IV-A)','calabarzon,cavite,laguna,batangas,rizal'], ['PH','Central Luzon (Region III)','pampanga,bulacan'], ['PH','Western Visayas (Region VI)','iloilo'],
  ['NG','Lagos','lagos'], ['NG','Federal Capital Territory','abuja,fct'], ['NG','Rivers','port harcourt'], ['KE','Nairobi','nairobi'], ['KE','Coast','mombasa'],
  ['ZA','Gauteng','johannesburg,joburg,jozi,pretoria,soweto'], ['ZA','Western Cape','cape town'], ['ZA','KwaZulu-Natal','durban,kzn'],
  ['EG','Cairo','cairo'], ['TR','Istanbul','istanbul'], ['SA','Makkah','mecca,jeddah'], ['SA','Riyadh','riyadh'], ['SA','Eastern Province','dammam,khobar'],
  ['ID','Jakarta Raya','jakarta'], ['ID','Jawa Barat','west java,bandung'], ['ID','Jawa Timur','east java,surabaya'], ['ID','Jawa Tengah','central java,semarang'],
  ['JP','Ōsaka','osaka'], ['JP','Kyōto','kyoto'], ['JP','Hokkaidō','hokkaido,sapporo'], ['KR','Seoul','seoul'], ['KR','Busan','busan,pusan'],
  ['AU','New South Wales','sydney,nsw'], ['AU','Victoria','melbourne,vic'], ['AU','Queensland','brisbane,qld,gold coast'], ['AU','Western Australia','perth'],
  ['AU','South Australia','adelaide'], ['AU','Australian Capital Territory','canberra,act'], ['AU','Tasmania','hobart,tassie'],
  ['NZ','Auckland','auckland'], ['NZ','Wellington','wellington'], ['NZ','Canterbury','christchurch'],
  ['BR','São Paulo','sao paulo,sampa'], ['BR','Rio de Janeiro','rio'], ['BR','Minas Gerais','belo horizonte'], ['BR','Distrito Federal','brasilia'],
  ['AR','Buenos Aires','buenos aires,baires'], ['CO','Bogota','bogota'], ['CO','Antioquia','medellin'], ['CO','Valle del Cauca','cali colombia'],
  ['MX','Distrito Federal','cdmx,mexico city,ciudad de mexico,df'], ['MX','México','edomex,estado de mexico,state of mexico'], ['MX','Jalisco','guadalajara'], ['MX','Nuevo León','monterrey'],
  ['DE','Bayern','bavaria,munich,munchen'], ['DE','Nordrhein-Westfalen','nrw,north rhine westphalia,cologne,koln,dusseldorf,dortmund'], ['DE','Hessen','hesse,frankfurt'],
  ['DE','Sachsen','saxony,dresden,leipzig'], ['DE','Niedersachsen','lower saxony,hanover,hannover'], ['DE','Baden-Württemberg','stuttgart'], ['DE','Thüringen','thuringia'],
  ['FR',"Île-de-France",'paris,ile de france'], ['FR','Auvergne-Rhône-Alpes','lyon'], ['FR',"Provence-Alpes-Côte-d'Azur",'marseille,nice,paca,provence'],
  ['FR','Bretagne','brittany'], ['FR','Normandie','normandy'], ['FR','Corse','corsica'], ['FR','Occitanie','toulouse,montpellier'], ['FR','Nouvelle-Aquitaine','bordeaux'],
  ['IT','Lazio','rome,roma'], ['IT','Lombardia','milan,milano,lombardy'], ['IT','Toscana','tuscany,florence,firenze'], ['IT','Campania','naples,napoli'],
  ['IT','Sardegna','sardinia'], ['IT','Veneto','venice,venezia'], ['IT','Piemonte','piedmont,turin,torino'], ['IT','Sicily','sicilia,palermo'], ['IT','Apulia','puglia'],
  ['NL','Noord-Holland','north holland,amsterdam,haarlem'], ['NL','Zuid-Holland','south holland,rotterdam,the hague,den haag'], ['NL','Noord-Brabant','north brabant,eindhoven'],
  ['PL','Masovian','warsaw,warszawa,mazowieckie'], ['PL','Lesser Poland','krakow,malopolskie'], ['PL','Silesian','katowice,slaskie,silesia'],
  ['SE','Skåne','skane,malmo'], ['SE','Västra Götaland','gothenburg,goteborg'], ['ES','Madrid','madrid'], ['ES','Catalonia','catalunya,cataluna,barcelona'],
  ['ES','Andalusia','andalucia,seville,sevilla,malaga'], ['ES','Valencia','valencian community'], ['ES','Basque Country','pais vasco,euskadi,bilbao'],
  ['IE','Dublin','dublin'], ['AE','Dubai','dubai,dubay'], ['AE','Abu Dhabi','abu dhabi'],
];
const US_CODES = 'AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming,DC District of Columbia';
const CA_CODES = 'ON Ontario,BC British Columbia,QC Québec,AB Alberta,MB Manitoba,SK Saskatchewan,NS Nova Scotia,NB New Brunswick,NL Newfoundland and Labrador,PE Prince Edward Island,PEI Prince Edward Island,YT Yukon,NT Northwest Territories,NU Nunavut';
const AU_CODES = 'NSW New South Wales,VIC Victoria,QLD Queensland,WA Western Australia,SA South Australia,TAS Tasmania,ACT Australian Capital Territory,NT Northern Territory';
// names too common as ordinary words to trust without a country
const RISKY = new Set('western eastern central coast delta niger rivers plateau north west free state meta van batman mus ordu edo imo oyo mie nara saga victoria sucre bolivar cesar magdalena cordoba santa cruz la rioja amazonas distrito federal punjab san juan santa fe san luis mexico jambi bali papua limburg utrecht'.split(' ').concat(['north west','free state','santa cruz','la rioja','distrito federal','san juan','santa fe','san luis','new valley','red sea','west coast','bay of plenty','north east']));

// ---- index
const STATES = []; // {c, n, key}
const seen = new Set();
for (const p of W.P) { const k = p.c + '|' + p.n; if (seen.has(k)) continue; seen.add(k);
  const base = norm(p.n.replace(/\(.*?\)/g, ''));
  const keys = new Set([base, base.replace(/ (district|province|region|county|state)$/, '')]);
  for (const k2 of keys) if (k2) STATES.push({c: p.c, n: p.n, key: k2, alias: false}); }
const validState = new Set(STATES.map(s => s.c + '|' + s.n));
for (const [c, n, al] of STATE_ALIASES) { if (!validState.has(c + '|' + n)) continue; for (const a of al.split(',')) STATES.push({c, n, key: norm(a), alias: true}); }
const CODES = []; // uppercase codes, only trusted when written in capitals
for (const [list, c] of [[US_CODES, 'US'], [CA_CODES, 'CA'], [AU_CODES, 'AU']]) for (const e of list.split(',')) { const i = e.indexOf(' '); const n = e.slice(i+1); if (validState.has(c + '|' + n)) CODES.push({code: e.slice(0, i), c, n}); }
const CKEYS = []; for (const [c, al] of Object.entries(COUNTRY)) for (const a of al.split(',')) CKEYS.push({c, key: norm(a)});
const CNAME = {}; for (const c in W.C) { CNAME[c] = W.C[c].n; CKEYS.push({c, key: norm(W.C[c].n)}); }

function findPhrases(text, list){ // whole-word phrase hits
  const out = [], t = ' ' + text + ' ';
  for (const e of list) { if (!e.key) continue; const i = t.indexOf(' ' + e.key + ' '); if (i >= 0) out.push({...e, at: i, len: e.key.length}); }
  return out;
}
function lev(a, b){ if (Math.abs(a.length - b.length) > 2) return 9; const d = []; for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + 1); }
  return d[a.length][b.length]; }
function fuzzy(text, list){
  const w = text.split(' '), out = [];
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i+n).join(' '); if (g.length < 5) continue;
    for (const e of list) { if (e.key.length < 5 || Math.abs(e.key.length - g.length) > 2) continue; const lim = e.key.length >= 9 ? 2 : 1; if (lev(g, e.key) <= lim) out.push({...e, len: e.key.length, fuzzy: true}); } }
  return out;
}
function flags(raw){ const out = [], cps = [...String(raw || '')];
  for (let i = 0; i + 1 < cps.length; i++) { const a = cps[i].codePointAt(0), b = cps[i+1].codePointAt(0);
    if (a >= 0x1F1E6 && a <= 0x1F1FF && b >= 0x1F1E6 && b <= 0x1F1FF) { const c = String.fromCharCode(a - 0x1F1E6 + 65, b - 0x1F1E6 + 65); out.push(c === 'UK' ? 'GB' : c); i++; } }
  return out; }

function match(raw, spellings){
  const text = norm(raw);
  if (spellings && spellings.has(text)) { const s = spellings.get(text); return {status: 'Added', c: s.c, state: s.n, note: 'Saved spelling'}; }
  const cs = new Set(flags(raw).filter(c => COUNTRY[c]));
  const sHitsRaw = findPhrases(text, STATES);
  // a country word inside a longer state name ("new mexico") is not a country; a state hit that is exactly the country word ("mexico") is the country
  const cHitsAll = findPhrases(text, CKEYS).filter(h => !sHitsRaw.some(o => o.len > h.len && h.at >= o.at && h.at + h.len <= o.at + o.len));
  for (const h of cHitsAll) cs.add(h.c);
  const caps = String(raw || '').match(/\b[A-Z]{2,4}\b/g) || [];
  for (const t of caps) for (const [c, code] of Object.entries(UPPER_CODES)) if (t === code) cs.add(c);
  let hits = sHitsRaw.filter(h => !cHitsAll.some(o => o.at === h.at && o.len === h.len));
  for (const t of caps) for (const k of CODES) if (k.code === t) hits.push({c: k.c, n: k.n, key: t, len: 2, code: true});
  if (!hits.length) { const ck = new Set(cHitsAll.map(h => h.key)); hits = fuzzy(text, STATES.filter(s => !s.alias)).filter(h => !ck.has(h.key)); }
  // "georgia" etc. inside a country name match (e.g. "new mexico" contains "mexico") - drop hits that sit inside a longer hit
  hits = hits.filter(h => !hits.some(o => o !== h && o.len > h.len && o.at !== undefined && h.at !== undefined && h.at >= o.at && h.at + h.len <= o.at + o.len));
  const cHits = findPhrases(text, CKEYS);
  // a country name that is also a state name ("Mexico" state, "Punjab") - country wins when a longer state matched elsewhere
  if (cs.size) {
    const inC = hits.filter(h => cs.has(h.c));
    const states = [...new Set(inC.map(h => h.c + '|' + h.n))].filter(k => !(k === 'MX|México' && cs.has('MX') && inC.length > 1));
    if (states.length === 1) { const [c, n] = states[0].split('|'); return {status: 'Added', c, state: n, note: inC[0].fuzzy ? 'Close spelling' : ''}; }
    if (states.length > 1) return {status: 'Needs review', c: cs.size === 1 ? [...cs][0] : '', state: '', note: 'More than one state: ' + states.map(s => s.split('|')[1]).join(', ')};
    const only = [...cs]; void cHits;
    return {status: 'Needs review', c: only.length === 1 ? only[0] : '', state: '', note: only.length === 1 ? 'Country only, no state' : 'More than one country'};
  }
  if (!hits.length) return {status: 'Not a join comment', c: '', state: '', note: ''};
  const states = [...new Set(hits.map(h => h.c + '|' + h.n))];
  if (states.length === 1) {
    const h = hits[0], [c, n] = states[0].split('|');
    const risky = hits.every(x => RISKY.has(x.key) || (x.key.length <= 3 && !x.code));
    if (!risky && !h.fuzzy) return {status: 'Added', c, state: n, note: 'Country guessed from state'};
    if (!h.fuzzy && text.split(' ').length > 2) return {status: 'Not a join comment', c: '', state: '', note: 'Mentions ' + n + ' but no country'};
    return {status: 'Needs review', c, state: n, note: h.fuzzy ? 'Close spelling, no country' : 'State name is also a common word, no country'};
  }
  return {status: 'Needs review', c: '', state: '', note: 'Could be: ' + states.slice(0, 4).map(s => { const [c, n] = s.split('|'); return n + ' (' + CNAME[c] + ')'; }).join(', ')};
}
module.exports = {match, norm, CNAME, validState};
