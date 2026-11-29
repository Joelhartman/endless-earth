// Builds world-data.js for the flat.earth Stage 1 test world.
const fs = require('fs');
const rd = f => JSON.parse(fs.readFileSync(f));
const prov = rd('data/prov2.json'), base = rd('data/base.json'), ctry = rd('data/ctry.json');

const DROP = new Set(['Macquarie Island','Lord Howe Island','Ashmore and Cartier Islands','Jervis Bay Territory','Chatham Islands Territory','Neutral Zone']);
const RENAME = {'PK|Sind':'Sindh','PK|Baluchistan':'Balochistan','PK|K.P.':'Khyber Pakhtunkhwa','PK|F.A.T.A.':'Khyber Pakhtunkhwa',
  'PK|Northern Areas':'Gilgit-Baltistan','PK|F.C.T.':'Islamabad','PH|Dinagat Islands (Region XIII)':'Caraga (Region XIII)',
  'ES|Andalucía':'Andalusia','ES|Cataluña':'Catalonia','ES|Valenciana':'Valencia','ES|Islas Baleares':'Balearic Islands','ES|Canary Is.':'Canary Islands',
  'ES|País Vasco':'Basque Country','ES|Foral de Navarra':'Navarre','ES|Castilla y León':'Castile and León','ES|Castilla-La Mancha':'Castile-La Mancha',
  'AE|Dubay':'Dubai','AE|Ras Al Khaymah':'Ras Al Khaimah','AE|Fujayrah':'Fujairah','AE|Umm Al Qaywayn':'Umm Al Quwain',
  'EG|Al Qahirah':'Cairo','EG|Al Iskandariyah':'Alexandria','EG|Al Jizah':'Giza','EG|As Suways':'Suez','EG|Aswan':'Aswan','EG|Al Bahr al Ahmar':'Red Sea','EG|Janub Sina\'':'South Sinai','EG|Shamal Sina\'':'North Sinai','EG|Matruh':'Matrouh','EG|Al Wadi at Jadid':'New Valley','EG|Al Minya':'Minya','EG|Asyut':'Asyut','EG|Suhaj':'Sohag','EG|Qina':'Qena','EG|Al Fayyum':'Faiyum','EG|Bani Suwayf':'Beni Suef','EG|Ad Daqahliyah':'Dakahlia','EG|Ash Sharqiyah':'Sharqia','EG|Al Isma`iliyah':'Ismailia','EG|Kafr ash Shaykh':'Kafr El Sheikh','EG|Al Buhayrah':'Beheira','EG|Al Minufiyah':'Monufia','EG|Al Qalyubiyah':'Qalyubia','EG|Al Gharbiyah':'Gharbia','EG|Bur Sa`id':'Port Said','IE|Fingal':'Dublin','IE|South Dublin':'Dublin','IE|Dún Laoghaire–Rathdown':'Dublin','IE|Laoighis':'Laois','IE|North Tipperary':'Tipperary','IE|South Tipperary':'Tipperary','EG|Dumyat':'Damietta',
  'SA|Ar Riyad':'Riyadh','SA|Al Madinah':'Madinah','SA|Ash Sharqiyah':'Eastern Province','SA|`Asir':'Asir','SA|Al Quassim':'Al Qassim','SA|Al Hudud ash Shamaliyah':'Northern Borders','SA|Jizan':'Jazan','SA|Ha\'il':'Hail'};
const CNAME = {US:'United States',GB:'United Kingdom',KR:'South Korea',AE:'UAE'};

const merc = lat => { lat = Math.max(-72, Math.min(82, lat)); return Math.log(Math.tan(Math.PI/4 + lat*Math.PI/360)) * 180/Math.PI; };
const q = v => Math.round(v*100);
function rings(geom){ if(!geom) return [];
  const out = [];
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const p of polys) { // outer ring + holes kept as [outer, ...holes]
    const pr = p.map(r => { const a = []; for (const [x,y] of r) { a.push(q(x), q(merc(y))); } return a; }).filter(r => r.length >= 8);
    if (pr.length) out.push(pr);
  }
  return out;
}

// ---------- biomes
const B = {
  US: {d:'temperate', plains:'North Dakota,South Dakota,Nebraska,Kansas,Oklahoma,Texas,Iowa', desert:'Arizona,Nevada,New Mexico,Utah',
       mountain:'Colorado,Wyoming,Montana,Idaho', mediterranean:'California', boreal:'Alaska', tropical:'Hawaii,Florida'},
  CA: {d:'boreal', tundra:'Nunavut,Northwest Territories,Yukon', plains:'Saskatchewan,Manitoba,Alberta', temperate:'Ontario,Nova Scotia,New Brunswick,Prince Edward Island', mountain:'British Columbia'},
  MX: {d:'temperate', desert:'Baja California,Baja California Sur,Sonora,Chihuahua,Coahuila,Durango,Zacatecas,Nuevo León',
       tropical:'Chiapas,Tabasco,Campeche,Yucatán,Quintana Roo,Veracruz,Oaxaca,Guerrero', mountain:'México,Distrito Federal,Puebla,Hidalgo,Tlaxcala,Morelos'},
  BR: {d:'tropical', savanna:'Goiás,Mato Grosso do Sul,Tocantins,Distrito Federal,Minas Gerais,Bahia,Piauí,Ceará,Rio Grande do Norte,Paraíba,Pernambuco,Sergipe,Alagoas', temperate:'Rio Grande do Sul,Santa Catarina,Paraná'},
  AR: {d:'plains', mountain:'Mendoza,San Juan,Catamarca,La Rioja,Salta,Jujuy', boreal:'Tierra del Fuego', tropical:'Misiones', desert:'Santa Cruz,Chubut'},
  CO: {d:'tropical', mountain:'Cundinamarca,Boyacá,Caldas,Risaralda,Quindío,Tolima,Huila,Santander,Nariño,Cauca,Bogota,Antioquia', savanna:'Meta,Casanare,Arauca,Vichada', desert:'La Guajira'},
  GB: {d:'temperate', mountain:'Scotland'}, IE: {d:'temperate'}, NL: {d:'temperate'}, DE: {d:'temperate', mountain:'Bayern'}, PL: {d:'temperate'},
  FR: {d:'temperate', mediterranean:"Provence-Alpes-Côte-d'Azur,Occitanie,Corse", mountain:'Auvergne-Rhône-Alpes'},
  ES: {d:'mediterranean', temperate:'Galicia,Asturias,Cantabria,Basque Country,Navarre', desert:'Canary Islands'},
  IT: {d:'mediterranean', mountain:"Valle d'Aosta,Trentino-Alto Adige", temperate:'Piemonte,Lombardia,Veneto,Friuli-Venezia Giulia,Emilia-Romagna'},
  SE: {d:'temperate', boreal:'Norrbotten,Västerbotten,Jämtland,Västernorrland,Dalarna,Gävleborg'},
  TR: {d:'plains'}, NG: {d:'savanna'}, ZA: {d:'savanna', desert:'Northern Cape', mediterranean:'Western Cape', temperate:'KwaZulu-Natal,Eastern Cape'},
  KE: {d:'savanna', desert:'North-Eastern', tropical:'Coast', mountain:'Central'},
  EG: {d:'desert'}, SA: {d:'desert', mountain:'Asir'}, AE: {d:'desert'},
  IN: {d:'savanna', plains:'Uttar Pradesh,Bihar,Punjab,Haryana,West Bengal,Chandigarh,NCT of Delhi', desert:'Rajasthan,Gujarat',
       tropical:'Kerala,Goa,Karnataka,Tamil Nadu,Assam,Meghalaya,Arunachal Pradesh,Nagaland,Manipur,Mizoram,Tripura,Andaman and Nicobar,Puducherry,Lakshadweep',
       mountain:'Jammu and Kashmir,Ladakh,Himachal Pradesh,Uttarakhand,Sikkim'},
  PK: {d:'desert', plains:'Punjab', mountain:'Khyber Pakhtunkhwa,Gilgit-Baltistan,Azad Kashmir', temperate:'Islamabad'},
  PH: {d:'tropical'}, ID: {d:'tropical'}, JP: {d:'temperate', boreal:'Hokkaido', tropical:'Okinawa'}, KR: {d:'temperate'},
  AU: {d:'desert', savanna:'Queensland', temperate:'Victoria,Tasmania,New South Wales,Australian Capital Territory'},
  NZ: {d:'temperate', mountain:'Canterbury,West Coast,Otago,Southland'},
};
function biomeOf(c, n, lon, lat){
  const t = B[c];
  for (const [k, v] of Object.entries(t)) if (k !== 'd' && v.split(',').includes(n)) return k;
  if (c === 'TR') { if (lon > 38.5) return 'mountain'; if (lat < 37.5 || lat > 40.8 || lon < 28.5) return 'mediterranean'; return 'plains'; }
  if (c === 'NG') { if (lat > 11) return 'plains'; if (lat < 7.5) return 'tropical'; return 'savanna'; }
  return t.d;
}
//            food wood stone water oil metal
const RES = {
  tundra:       [1,1,3,3,2,4], boreal:   [1,5,3,5,2,4], temperate: [4,4,2,4,1,2], plains:  [5,1,2,3,2,1],
  mediterranean:[3,2,3,2,1,2], desert:   [1,0,4,1,3,3], savanna:   [3,2,2,2,1,3], tropical:[4,5,1,5,1,2], mountain:[1,3,5,4,0,5],
};
const OIL = 'Texas,Alberta,North Dakota,Oklahoma,Alaska,Rivers,Bayelsa,Delta,Akwa Ibom,Tabasco,Campeche,Rio de Janeiro,Scotland,Riau,Meta,Casanare,Neuquén,Eastern Province,Abu Dhabi,Matrouh,Sind,Sindh,Assam,Western Australia';
const METAL = 'Western Australia,Minas Gerais,Pará,Gauteng,North West,Limpopo,Ontario,Québec,Nevada,Arizona,Jharkhand,Odisha,Chhattisgarh,Papua,Northern Cape,Sonora,Zacatecas,Queensland,Baluchistan,Balochistan';
function h32(s){let h=2166136261;for(const ch of s){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}

const P = [];
for (const f of prov.features) {
  const pp = f.properties; if (!pp.prov || DROP.has(pp.prov)) continue;
  const c = pp.iso_a2; const n = RENAME[c+'|'+pp.prov] || pp.prov;
  const biome = biomeOf(c, n, pp.ix, pp.iy);
  const r = RES[biome].slice();
  const h = h32(c+n);
  r[0] = Math.max(0, Math.min(5, r[0] + ((h&3)===0?1:(h&3)===1?-1:0)));
  r[3] = Math.max(0, Math.min(5, r[3] + (((h>>2)&3)===0?1:0)));
  if (OIL.split(',').includes(n) || ['SA','AE'].includes(c)) r[4] = 5;
  if (METAL.split(',').includes(n)) r[5] = 5;
  const rg = rings(f.geometry); if (!rg.length) continue;
  P.push({c, n, b: biome, r, lx: q(pp.ix), ly: q(merc(pp.iy)), lat: Math.round(pp.iy*10)/10, a: Math.round(pp.ar), g: rg});
}
const BASE = base.features.map(f => ({n: f.properties.nm, g: rings(f.geometry)})).filter(x => x.g.length);
const C = {};
for (const f of ctry.features) { const c = f.properties.iso_a2; C[c] = {n: CNAME[c] || f.properties.admin, lx: q(f.properties.ix), ly: q(merc(f.properties.iy))}; }
// nudge labels for countries whose inner point lands oddly
if (C.US) { C.US.lx = q(-98); C.US.ly = q(merc(39)); }
if (C.CA) { C.CA.lx = q(-100); C.CA.ly = q(merc(56)); }
if (C.NZ) { C.NZ.lx = q(172.5); C.NZ.ly = q(merc(-41.5)); }

const js = 'window.WORLD=' + JSON.stringify({P, BASE, C}) + ';';
fs.writeFileSync('world-data.js', js);
const bc = {}; for (const p of P) bc[p.b] = (bc[p.b]||0)+1;
console.log('provinces', P.length, 'base', BASE.length, 'countries', Object.keys(C).length, 'bytes', js.length, bc);
