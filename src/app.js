/* endless.earth - Stage 1 test world. Flat map of the 30 launch countries, their states/provinces,
   sample players on 5-acre plots, and a generated landscape when you zoom in. three.js r147, no build step. */
(function () {
'use strict';
const W = window.WORLD, D2R = Math.PI / 180;
const $ = s => document.querySelector(s);

// ---------------------------------------------------------------- helpers
function hstr(s){let h=1779033703^s.length;for(let i=0;i<s.length;i++){h=Math.imul(h^s.charCodeAt(i),3432918353);h=h<<13|h>>>19}return h>>>0}
function rng(seed){let a=typeof seed==='string'?hstr(seed):seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function h2(x,y){let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263);h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return(h>>>0)/4294967296}
function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=h2(xi,yi),b=h2(xi+1,yi),c=h2(xi,yi+1),d=h2(xi+1,yi+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
function fbm(x,y){return vnoise(x,y)*0.55+vnoise(x*2.1+17,y*2.1+9)*0.3+vnoise(x*4.3+3,y*4.3+41)*0.15}
const clamp=(v,a,b)=>v<a?a:v>b?b:v, smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const invMerc = y => Math.atan(Math.sinh(y*D2R))/D2R;
const fmt = n => n.toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------------------------------------------------------------- world data
const BIOME = {
  tundra:{name:'Tundra',col:'#c3cec9'}, boreal:{name:'Northern forest',col:'#3c6b4b'}, temperate:{name:'Green woodland',col:'#5f9d4a'},
  plains:{name:'Open plains',col:'#b4bb58'}, mediterranean:{name:'Sunny hills',col:'#a99f5b'}, desert:{name:'Desert',col:'#dcb575'},
  savanna:{name:'Savanna',col:'#c4a150'}, tropical:{name:'Rainforest',col:'#2c874a'}, mountain:{name:'Mountains',col:'#8b8473'},
};
const RES = [
  {k:'food', n:'Food', i:'🌾', c:'#f0c63c'}, {k:'wood', n:'Wood', i:'🪵', c:'#b9783d'}, {k:'stone', n:'Stone', i:'🪨', c:'#b8b8c4'},
  {k:'water', n:'Water', i:'💧', c:'#45a8f0'}, {k:'oil', n:'Oil', i:'🛢️', c:'#c86bf0'}, {k:'metal', n:'Metal', i:'⛏️', c:'#f07b4a'},
];
const LEVELS = ['Frame','Cabin','House','Homestead','Estate'];
const toF = r => { const a = new Float64Array(r.length); for (let k = 0; k < r.length; k++) a[k] = r[k] / 100; return a; };
function bboxOf(polys){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of polys){const r=p[0];for(let k=0;k<r.length;k+=2){const x=r[k],y=r[k+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}return[x0,y0,x1,y1]}
const PROV = W.P.map((p, i) => { const polys = p.g.map(poly => poly.map(toF)); return {i, c:p.c, n:p.n, b:p.b, r:p.r, lx:p.lx/100, ly:p.ly/100, lat:p.lat, area:p.a, polys, bb:bboxOf(polys), players:[], setl:[]}; });
const BASE = W.BASE.map(b => { const polys = b.g.map(poly => poly.map(toF)); return {n:b.n, polys, bb:bboxOf(polys)}; });
const CTRY = W.C;
const PROVKEY = new Map(); for (const p of PROV) { const k = (p.c + '|' + p.n).toLowerCase(); if (!PROVKEY.has(k)) PROVKEY.set(k, p); }

function inRing(x,y,r){let c=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const yi=r[i+1],yj=r[j+1];if((yi>y)!==(yj>y)&&x<(r[j]-r[i])*(y-yi)/(yj-yi)+r[i])c=!c}return c}
function inPolys(polys,x,y){for(const p of polys){if(inRing(x,y,p[0])){let hole=false;for(let k=1;k<p.length;k++)if(inRing(x,y,p[k])){hole=true;break}if(!hole)return true}}return false}
function makeIndex(list){const g=new Map();list.forEach((o,i)=>{const[x0,y0,x1,y1]=o.bb;for(let a=Math.floor(x0/4);a<=Math.floor(x1/4);a++)for(let b=Math.floor(y0/4);b<=Math.floor(y1/4);b++){const k=a*1000+b;let l=g.get(k);if(!l)g.set(k,l=[]);l.push(i)}});return g}
const PIDX = makeIndex(PROV), BIDX = makeIndex(BASE);
function lookup(idx,list,x,y){const l=idx.get(Math.floor(x/4)*1000+Math.floor(y/4));if(!l)return null;for(const i of l){const o=list[i],b=o.bb;if(x<b[0]||x>b[2]||y<b[1]||y>b[3])continue;if(inPolys(o.polys,x,y))return o}return null}
const provinceAt = (x,y) => lookup(PIDX, PROV, x, y), baseAt = (x,y) => lookup(BIDX, BASE, x, y);

// ---------------------------------------------------------------- players: sample rows or map.json
// row format (same as the future daily map.json): [handle, countryCode, stateOrProvince, level 0-4, founder 0/1, day joined, community]
const SAMPLE_COUNTS = {US:380,IN:220,BR:160,PH:140,MX:120,ID:110,GB:100,CA:90,NG:80,PK:70,AU:60,DE:50,FR:50,TR:50,ZA:40,ES:40,IT:40,CO:40,AR:35,EG:35,JP:35,KR:30,SA:30,KE:30,PL:25,NL:25,SE:20,IE:20,AE:20,NZ:20};
const ADJ = 'blue sunny wild quiet lucky brave tiny grand swift misty golden rusty happy silver dusty sleepy crispy cosmic salty mellow amber frosty mossy rocky breezy'.split(' ');
const NOUN = 'fox maple river otter pine comet hawk badger tiger koala llama falcon cactus mango pebble wren bison gecko lotus orca heron moose panda kiwi lynx'.split(' ');
const PRE = 'Cedar Maple Stone River Sun Red Iron Salt Willow Copper Pine Amber Mesa Harbor Clay Bright Frost Golden Fern Ash Oak Silver Hawk Cobalt Juniper Sage Birch Coral Thistle Ember'.split(' ');
const SUF = 'Hollow Ridge Falls Crossing Haven Field Creek Point Landing Bend Grove Rock Springs Vale Flats Meadow Bluff Harbor Run Gap'.split(' ');
function makeSample(){
  const R = rng('flat-earth-sample-v1'), rows = [], used = new Set(), names = new Set();
  for (const [c, n] of Object.entries(SAMPLE_COUNTS)) {
    const ps = PROV.filter(p => p.c === c); if (!ps.length) continue;
    const w = ps.map(p => Math.sqrt(Math.max(p.area, 50)) + 20), tot = w.reduce((a,b)=>a+b,0);
    const per = new Map();
    for (let k = 0; k < n; k++) {
      let t = R()*tot, pi = 0; while (t > w[pi] && pi < w.length-1) { t -= w[pi]; pi++; }
      let h; do { const s = R(); h = ADJ[R()*ADJ.length|0] + (s<.4?'_':s<.6?'.':'') + NOUN[R()*NOUN.length|0] + (R()<.75?(R()*99|0):''); } while (used.has(h)); used.add(h);
      const u = R(), lvl = u<.48?0:u<.73?1:u<.88?2:u<.96?3:4;
      const row = [h, c, ps[pi].n, lvl, 0, 1 + (R()*60|0), ''];
      rows.push(row); if (!per.has(pi)) per.set(pi, []); per.get(pi).push(row);
    }
    for (const list of per.values()) { // group into communities; about a quarter stay homesteaders on the frontier
      list.sort((a,b)=>a[5]-b[5]);
      const settlers = list.filter(() => R() > .27);
      for (let s = 0; s < settlers.length; s += 28) {
        const grp = settlers.slice(s, s + 28); if (grp.length < 6) break;
        let nm; do { nm = PRE[R()*PRE.length|0] + ' ' + SUF[R()*SUF.length|0]; } while (names.has(nm)); names.add(nm);
        grp.forEach(r => r[6] = nm);
        const f = grp.reduce((a,b) => b[3] > a[3] ? b : a); f[4] = 1; if (f[3] < 3) f[3] = 3;
      }
    }
  }
  return rows;
}

const SETL = [], PLAYERS = [], UNMATCHED = []; let IS_SAMPLE = true;
function layout(rows){
  const byProv = new Map();
  for (const r of rows) {
    const p = PROVKEY.get((r[1] + '|' + r[2]).toLowerCase());
    if (!p) { UNMATCHED.push(r); continue; }
    if (!byProv.has(p)) byProv.set(p, new Map());
    const g = byProv.get(p), k = r[6] || ''; if (!g.has(k)) g.set(k, []); g.get(k).push(r);
  }
  for (const [p, groups] of byProv) {
    const R = rng('setl:' + p.c + p.n), centers = [];
    const span = Math.max(p.bb[2]-p.bb[0], p.bb[3]-p.bb[1]);
    const pick = () => {
      if (!centers.length && inPolys(p.polys, p.lx, p.ly)) return [p.lx, p.ly];
      let best = null, bd = -1;
      for (let t = 0; t < 80; t++) {
        const x = p.bb[0] + R()*(p.bb[2]-p.bb[0]), y = p.bb[1] + R()*(p.bb[3]-p.bb[1]);
        if (!inPolys(p.polys, x, y)) continue;
        let md = 1e9; for (const c of centers) md = Math.min(md, Math.hypot(c[0]-x, c[1]-y));
        if (md > span*0.22) return [x, y];
        if (md > bd) { bd = md; best = [x, y]; }
      }
      return best || [p.lx + (R()-.5)*span*.05, p.ly + (R()-.5)*span*.05];
    };
    const keys = [...groups.keys()].sort((a,b) => (a===''?1:0) - (b===''?1:0));
    for (const k of keys) {
      const list = groups.get(k).sort((a,b) => (b[4]-a[4]) || (a[5]-b[5]));
      const chunk = k ? list.length : 40;
      for (let s = 0; s < list.length; s += chunk) {
        const grp = list.slice(s, s + chunk), c = pick(); centers.push(c);
        const lat = invMerc(c[1]), cs = Math.cos(lat*D2R), P = 142.3/111320/cs, Rd = 16/111320/cs;
        const st = {id: SETL.length, prov: p, name: k, comm: !!k, cx: c[0], cy: c[1], lat, P, Rd, r: P, plots: [], roads: [],
                    col: '#' + (0x1000000 + (hstr(k||p.n) & 0xffffff | 0x404040)).toString(16).slice(1)};
        if (st.comm) {
          const K = Math.ceil(Math.sqrt(grp.length)) + 3, cells = [];
          for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) {
            if (i === 0 && j === 0) continue; // town square
            const x = i*P + Math.floor(i/3)*Rd, y = j*P + Math.floor(j/2)*Rd; cells.push([x*x+y*y, i, j, x, y]);
          }
          cells.sort((a,b) => a[0]-b[0]);
          const blocks = new Set(['0,0']);
          grp.forEach((r, n) => { const cl = cells[n]; addPlayer(r, p, st, c[0]+cl[3], c[1]+cl[4]); blocks.add(Math.floor(cl[1]/3) + ',' + Math.floor(cl[2]/2)); });
          const edges = new Set();
          for (const b of blocks) {
            const [bi, bj] = b.split(',').map(Number);
            const x0 = c[0] + 3*bi*P + bi*Rd - P/2, y0 = c[1] + 2*bj*P + bj*Rd - P/2, x1 = x0 + 3*P, y1 = y0 + 2*P;
            const add = (key, rect) => { if (!edges.has(key)) { edges.add(key); st.roads.push(rect); } };
            add('v'+bi+','+bj, [x0-Rd, y0-Rd, x0, y1+Rd]); add('v'+(bi+1)+','+bj, [x1, y0-Rd, x1+Rd, y1+Rd]);
            add('h'+bi+','+bj, [x0-Rd, y0-Rd, x1+Rd, y0]); add('h'+bi+','+(bj+1), [x0-Rd, y1, x1+Rd, y1+Rd]);
          }
        } else { // frontier homesteads: spread out, no roads
          const Rr = rng('front:' + p.n + s), sp = P*3.2, K = Math.ceil(Math.sqrt(grp.length)) + 2, cells = [];
          for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) { const x = i*sp + (Rr()-.5)*P*1.2, y = j*sp + (Rr()-.5)*P*1.2; cells.push([x*x+y*y + Rr()*sp*sp, x, y]); }
          cells.sort((a,b) => a[0]-b[0]);
          grp.forEach((r, n) => addPlayer(r, p, st, c[0]+cells[n][1], c[1]+cells[n][2]));
        }
        for (const pl of st.plots) st.r = Math.max(st.r, Math.hypot(pl.x-st.cx, pl.y-st.cy) + P*1.2);
        if (st.comm) st.founder = st.plots.find(pl => pl.founder) || st.plots[0];
        SETL.push(st); p.setl.push(st);
      }
    }
  }
}
function addPlayer(r, p, st, x, y){
  const pl = {h: String(r[0]), c: p.c, prov: p, lvl: clamp(r[3]|0, 0, 4), founder: !!r[4], day: r[5]|0, comm: r[6] || '', s: st, x, y};
  st.plots.push(pl); p.players.push(pl); PLAYERS.push(pl);
}

// ---------------------------------------------------------------- three.js setup
const canvas = $('#c');
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'}); }
catch (e) { $('#fatal').hidden = false; return; }
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
const OCEAN = new THREE.Color('#173553'), SKY = new THREE.Color('#a9d3ea');
scene.background = OCEAN.clone();
scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x4a5a40, 0.62));
const sun = new THREE.DirectionalLight(0xfff1d6, 0.5); sun.position.set(-0.5, 1, 0.35); scene.add(sun); scene.add(sun.target);
let pixelOn = true;
function resize(){ renderer.setPixelRatio(pixelOn ? 0.5 : Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false);
  canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px'; cam.aspect = innerWidth / innerHeight; applyCamera(); }

// flat map layers (drawn without depth, in order)
const flat = new THREE.Group(); scene.add(flat);
const basicMat = o => new THREE.MeshBasicMaterial(Object.assign({depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false}, o));
const ocean = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), basicMat({color: OCEAN})); ocean.rotation.x = -Math.PI/2; ocean.renderOrder = -10; scene.add(ocean);

function triangulate(polys, pos, col, color){
  for (const p of polys) {
    const ring = r => { const a = []; for (let k = 0; k < r.length; k += 2) a.push(new THREE.Vector2(r[k], r[k+1])); return a; };
    const contour = ring(p[0]), holes = p.slice(1).map(ring);
    const faces = THREE.ShapeUtils.triangulateShape(contour, holes), all = contour.concat(...holes);
    for (const f of faces) for (const vi of f) { const v = all[vi]; pos.push(v.x, 0, -v.y); col.push(color.r, color.g, color.b); }
  }
}
// base (not open yet) countries
{ const pos = [], col = [], c = new THREE.Color('#33465a'); for (const b of BASE) triangulate(b.polys, pos, col, c);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, basicMat({vertexColors: true})); m.renderOrder = -8; flat.add(m); }
// launch provinces
const provGeo = new THREE.BufferGeometry();
{ const pos = [], col = [];
  for (const p of PROV) { p.v0 = pos.length/3; triangulate(p.polys, pos, col, new THREE.Color(BIOME[p.b].col)); p.v1 = pos.length/3; }
  provGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); provGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(provGeo, basicMat({vertexColors: true})); m.renderOrder = -6; flat.add(m); }
// borders: shared edges inside a country = province lines, everything else = country/coast lines
{ const edges = new Map();
  W.P.forEach((p, pi) => { for (const poly of p.g) for (const r of poly) for (let k = 0; k + 3 < r.length; k += 2) {
    const a = r[k] + ',' + r[k+1], b = r[k+2] + ',' + r[k+3]; if (a === b) continue;
    const key = a < b ? a + '|' + b : b + '|' + a, e = edges.get(key);
    if (!e) edges.set(key, {c: p.c, n: 1, diff: false, x0: r[k], y0: r[k+1], x1: r[k+2], y1: r[k+3]}); else { e.n++; if (e.c !== p.c) e.diff = true; }
  } });
  const pl = [], cl = [];
  for (const e of edges.values()) (e.n === 1 || e.diff ? cl : pl).push(e.x0/100, 0, -e.y0/100, e.x1/100, 0, -e.y1/100);
  const mk = (arr, color, op, ro) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color, transparent: true, opacity: op, depthTest: false, depthWrite: false, fog: false})); l.renderOrder = ro; flat.add(l); return l; };
  mk(pl, '#0d1a12', 0.32, -5); mk(cl, '#fff3d0', 0.9, -4);
  const bl = []; for (const b of BASE) for (const poly of b.polys) for (const r of poly) for (let k = 0; k + 3 < r.length; k += 2) bl.push(r[k], 0, -r[k+1], r[k+2], 0, -r[k+3]);
  mk(bl, '#5d7389', 0.6, -7);
  const gr = []; for (let lo = -180; lo <= 180; lo += 15) gr.push(lo, 0, 100, lo, 0, -130);
  for (let la = -60; la <= 75; la += 15) { const y = Math.log(Math.tan(Math.PI/4 + la*D2R/2))/D2R; gr.push(-180, 0, -y, 180, 0, -y); }
  mk(gr, '#ffffff', 0.06, -9);
}
// selection outline
let selLine = null;
function outline(p){
  if (selLine) { flat.remove(selLine); selLine.geometry.dispose(); selLine = null; } if (!p) return;
  const a = []; for (const poly of p.polys) for (const r of poly) for (let k = 0; k + 3 < r.length; k += 2) a.push(r[k], 0, -r[k+1], r[k+2], 0, -r[k+3]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  selLine = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color: '#ffe14d', depthTest: false, depthWrite: false, fog: false})); selLine.renderOrder = -3; flat.add(selLine);
}
// layer colouring (biome or one resource)
let layer = 'map';
function recolor(){
  const col = provGeo.attributes.color, c = new THREE.Color(), lo = new THREE.Color('#26303c');
  for (const p of PROV) {
    if (layer === 'map') c.set(BIOME[p.b].col);
    else { const ri = RES.findIndex(r => r.k === layer); c.copy(lo).lerp(new THREE.Color(RES[ri].c), p.r[ri] / 5); }
    for (let v = p.v0; v < p.v1; v++) col.setXYZ(v, c.r, c.g, c.b);
  }
  col.needsUpdate = true; dirty = true;
}

// player points (world + region zoom)
let points;
function recolorPoints(){ if (!points) return; const col = points.geometry.attributes.color, c = new THREE.Color(); PLAYERS.forEach((p, i) => { c.set(LVLCOL[p.lvl]); col.setXYZ(i, c.r, c.g, c.b); }); col.needsUpdate = true; dirty = true; }
const LVLCOL = ['#ffe6a1', '#ffc94d', '#ff9b45', '#ff6363', '#ffffff'];
function buildPoints(){
  const pos = new Float32Array(PLAYERS.length*3), col = new Float32Array(PLAYERS.length*3), c = new THREE.Color();
  PLAYERS.forEach((p, i) => { pos[i*3] = p.x; pos[i*3+2] = -p.y; c.set(LVLCOL[p.lvl]); col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  points = new THREE.Points(g, new THREE.PointsMaterial({size: 4, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false, fog: false}));
  points.renderOrder = -2; points.frustumCulled = false; scene.add(points);
}

// ---------------------------------------------------------------- local 3D models (plot units: 1 = one 5-acre plot side, about 142 m)
const M = 1/142.3; // metres -> plot units
function geo(parts){ // parts: [geometry, color, matrix?] -> one non-indexed geometry with vertex colours
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [g0, color, mat] of parts) {
    const g = (g0.index ? g0.toNonIndexed() : g0.clone()); if (mat) g.applyMatrix4(mat); g.computeVertexNormals();
    c.set(color); const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    for (let i = 0; i < p.length/3; i++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const T = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0, ry||0, rz||0)), new THREE.Vector3(1,1,1));
const box = (w, h, d, x, y, z, color, rx, ry, rz) => [new THREE.BoxGeometry(w, h, d), color, T(x, y + h/2, z, rx, ry, rz)];
function prism(w, h, d, x, y, z, color){ // gable roof along x
  const s = new THREE.Shape(); s.moveTo(-d/2, 0); s.lineTo(d/2, 0); s.lineTo(0, h); s.lineTo(-d/2, 0);
  const g = new THREE.ExtrudeGeometry(s, {depth: w, bevelEnabled: false}); g.translate(0, 0, -w/2); g.rotateY(Math.PI/2);
  return [g, color, T(x, y, z)];
}
const cyl = (r, h, x, y, z, color, seg) => [new THREE.CylinderGeometry(r, r, h, seg || 7), color, T(x, y + h/2, z)];
function house(w, h, d, x, z, wall, roof, floors){
  const parts = [box(w, h, d, x, 0, z, wall), prism(w*1.08, h*0.75, d*1.15, x, h, z, roof),
    box(w*0.16, h*0.55, 0.002, x, 0, z + d/2 + 0.001, '#3b2a1e'), box(w*0.06, h*0.5, w*0.06, x + w*0.3, h*0.7, z - d*0.15, '#8d8a86')];
  for (let f = 0; f < (floors||1); f++) for (const sx of [-0.32, 0.32]) parts.push(box(w*0.14, h*0.16/(floors||1), 0.002, x + sx*w, h*(0.35 + f*0.45)/(floors||1)*(floors>1?1.6:1), z + d/2 + 0.001, '#2c3e50'));
  return parts;
}
const HX = -0.16, HZ = -0.2, wood = '#c99b62';
function frameParts(){
  const w = 0.12, d = 0.09, h = 0.06, p = 0.006, parts = [box(w, 0.006, d, HX, 0, HZ, '#d8b27a')];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(p, h, p, HX + sx*(w/2-p/2), 0.006, HZ + sz*(d/2-p/2), wood));
  for (const sz of [-1, 1]) parts.push(box(w, p, p, HX, h, HZ + sz*(d/2-p/2), wood));
  for (const sx of [-1, 1]) parts.push(box(p, p, d, HX + sx*(w/2-p/2), h, HZ, wood));
  parts.push(box(w, p, p, HX, h + 0.04, HZ, wood));
  const ang = Math.atan2(0.04, d/2), len = Math.hypot(0.04, d/2);
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) parts.push([new THREE.BoxGeometry(p, p, len), wood, T(HX + sx*(w/2-p/2), h + 0.02, HZ + sz*d/4, sz*ang, 0, 0)]);
  for (let k = 0; k < 4; k++) parts.push(box(0.07, 0.005, 0.012, 0.02, k*0.005, HZ + 0.02 + k%2*0.004, k%2 ? '#b08050' : '#c89a62'));
  parts.push(box(0.004, 0.03, 0.004, 0.08, 0, HZ - 0.06, '#7a5a3a'), box(0.03, 0.018, 0.003, 0.08, 0.025, HZ - 0.06, '#f4e7c5'));
  return parts;
}
function barn(x, z){ return [box(0.085, 0.055, 0.065, x, 0, z, '#b13a2e'), prism(0.09, 0.04, 0.075, x, 0.055, z, '#55565c'), box(0.03, 0.035, 0.002, x, 0, z + 0.0335, '#f1e6d6')]; }
function silo(x, z){ return [cyl(0.018, 0.1, x, 0, z, '#c9cdd1', 9), [new THREE.SphereGeometry(0.018, 9, 5, 0, Math.PI*2, 0, Math.PI/2), '#9aa4ad', T(x, 0.1, z)]]; }
const HOUSES = [
  geo(frameParts()),
  geo([...house(0.1, 0.045, 0.075, HX, HZ, '#93603a', '#4c3628'), box(0.03, 0.004, 0.02, HX, 0, HZ + 0.05, '#a7a196')]),
  geo([...house(0.12, 0.055, 0.09, HX, HZ, '#f4efe4', '#a3463a'), box(0.05, 0.004, 0.03, HX, 0, HZ + 0.06, '#a7a196')]),
  geo([...house(0.12, 0.055, 0.09, HX, HZ, '#f4efe4', '#a3463a'), ...barn(0.12, -0.24), ...silo(0.2, -0.27)]),
  geo([...house(0.17, 0.1, 0.11, HX, HZ, '#f4efe4', '#3f4b5e', 2), box(0.17, 0.004, 0.035, HX, 0, HZ + 0.075, '#b9b2a4'),
       ...barn(0.14, -0.24), ...silo(0.22, -0.28), ...silo(0.26, -0.24), box(0.07, 0.03, 0.045, 0.1, 0, 0.32, '#cfeaf7'),
       [new THREE.CylinderGeometry(0.06, 0.06, 0.003, 12), '#4b9fd6', T(-0.28, 0.0015, 0.28)]]),
];
function fenceGeo(){ const t = 0.003, h = 1.2*M, parts = [];
  for (const s of [-1, 1]) { parts.push(box(1, h, t, 0, 0, s*0.5, '#e9dfc9')); parts.push(box(t, h, 1, s*0.5, 0, 0, '#e9dfc9')); }
  return geo(parts); }
const FENCE = fenceGeo();
function cropGeo(rows){ const parts = []; for (let k = 0; k < rows; k++) parts.push(box(0.8, 0.7*M, 0.03, 0.02, 0, 0.06 + k*0.05, '#ffffff')); return geo(parts); }
const CROPS = [null, cropGeo(4), cropGeo(8), cropGeo(8), cropGeo(8)];
const SITE = geo([box(0.6, 0.004, 0.6, 0, 0, 0, '#c9bfa9'), ...frameParts().map(p => { p = p.slice(); p[2] = new THREE.Matrix4().makeScale(1.6, 1.6, 1.6).multiply(new THREE.Matrix4().makeTranslation(-HX, 0, -HZ)).multiply(p[2]); return p; }),
  cyl(0.004, 0.16, 0.22, 0, 0.22, '#dddddd'), box(0.06, 0.035, 0.003, 0.25, 0.12, 0.22, '#ffffff'),
  box(0.05, 0.04, 0.004, -0.2, 0, 0.22, '#7a5a3a'), box(0.046, 0.03, 0.002, -0.2, 0.008, 0.2235, '#efe3c0')]);
const FLAG = geo([cyl(0.003, 0.11, 0.0, 0, 0, '#dddddd'), box(0.045, 0.026, 0.003, 0.023, 0.08, 0, '#ffffff')]);
// trees (metres)
const TREES = {
  round:  [[new THREE.CylinderGeometry(0.5, 0.7, 4, 5), '#6b4a2e', T(0, 2, 0)], [new THREE.IcosahedronGeometry(3.4, 0), '#ffffff', T(0, 6.2, 0)]],
  pine:   [[new THREE.CylinderGeometry(0.4, 0.6, 3, 5), '#5e4128', T(0, 1.5, 0)], [new THREE.ConeGeometry(3, 9, 6), '#ffffff', T(0, 7, 0)]],
  palm:   [[new THREE.CylinderGeometry(0.3, 0.5, 9, 5), '#8a6a43', T(0, 4.5, 0)], [new THREE.ConeGeometry(4.2, 2.2, 6), '#ffffff', T(0, 9.4, 0, Math.PI, 0, 0)]],
  acacia: [[new THREE.CylinderGeometry(0.35, 0.55, 5, 5), '#6e5232', T(0, 2.5, 0)], [new THREE.CylinderGeometry(4.8, 3.8, 1.4, 7), '#ffffff', T(0, 5.6, 0)]],
  cactus: [[new THREE.CylinderGeometry(0.55, 0.65, 5, 6), '#ffffff', T(0, 2.5, 0)], [new THREE.CylinderGeometry(0.35, 0.35, 2.2, 5), '#ffffff', T(1.1, 3, 0, 0, 0, 0.3)]],
  rock:   [[new THREE.DodecahedronGeometry(2.2, 0), '#ffffff', new THREE.Matrix4().makeScale(1, 0.6, 1)]],
  bush:   [[new THREE.IcosahedronGeometry(1.9, 0), '#ffffff', T(0, 1.2, 0)]],
};
const TREEGEO = {}; for (const [k, parts] of Object.entries(TREES)) TREEGEO[k] = geo(parts);
const FLORA = { // [type, weight] list, density per 35 m cell, crown colour
  tropical: [[['palm', .3], ['round', .7]], .55, '#2f8a3e'], boreal: [[['pine', 1]], .5, '#33704a'], temperate: [[['round', .7], ['pine', .3]], .3, '#4a8a38'],
  mountain: [[['pine', .6], ['rock', .4]], .25, '#2f5a3c'], savanna: [[['acacia', .7], ['bush', .3]], .07, '#6f8a35'],
  mediterranean: [[['bush', .6], ['round', .2], ['rock', .2]], .14, '#6f8740'], plains: [[['bush', .5], ['round', .3], ['rock', .2]], .03, '#6b8f3a'],
  desert: [[['cactus', .5], ['rock', .5]], .025, '#5c8a45'], tundra: [[['rock', .8], ['bush', .2]], .03, '#7d8f73'], locked: [[['round', .5], ['pine', .5]], .15, '#58705a'],
};
const CROPCOL = {plains:'#d7b443', tropical:'#3fa24a', desert:'#b9a35d', savanna:'#c8a548', mediterranean:'#9aa64a', temperate:'#8fbf4a', boreal:'#7aa05a', mountain:'#93a85a', tundra:'#a5b08a'};
const AMP = {mountain: 320, boreal: 45, temperate: 35, tropical: 45, savanna: 18, mediterranean: 60, plains: 10, desert: 25, tundra: 15, locked: 40};

const lam = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
const lamTile = new THREE.MeshLambertMaterial({flatShading: true});
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const local = new THREE.Group(); local.visible = false; scene.add(local);
let localKey = '', localTiles = null, localTs = 1, localPlayers = [], localSetl = [];

function inst(geom, mat, mats, cols){
  const m = new THREE.InstancedMesh(geom, mat, Math.max(1, mats.length)); m.count = mats.length;
  const white = new THREE.Color(1, 1, 1); if (mat.vertexColors || cols) m.setColorAt(0, white); // every mesh on a shared material must carry instance colours, even an empty one
  for (let i = 0; i < mats.length; i++) { m.setMatrixAt(i, mats[i]); if (mat.vertexColors || cols) m.setColorAt(i, cols ? cols[i] : white); }
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.frustumCulled = false; local.add(m); return m;
}
function buildLocal(force){
  const lvl = Math.round(Math.log2(S.d * 9 / 40)), ts = Math.pow(2, lvl), R = ts * 40;
  const trees = S.d < 0.011;
  const ax = Math.round(S.tx / (R/4)) * (R/4), ay = Math.round(S.ty / (R/4)) * (R/4);
  const key = lvl + ':' + ax.toFixed(6) + ':' + ay.toFixed(6) + ':' + trees;
  if (key === localKey && !force) return; localKey = key;
  for (const ch of [...local.children]) { local.remove(ch); if (ch.isInstancedMesh) ch.dispose(); }
  local.position.set(ax, 0, -ay);
  const lat = invMerc(ay), mpu = 1/(111320*Math.cos(lat*D2R)); // map units per metre
  const near = localSetl = SETL.filter(s => Math.abs(s.cx-ax) < R + s.r*2 && Math.abs(s.cy-ay) < R + s.r*2);
  const height = (x, y, b) => {
    if (b === 'water') return -3*mpu;
    let m = 1; for (const s of near) { const dd = Math.hypot(x-s.cx, y-s.cy); if (dd < s.r*2.2) m = Math.min(m, smooth(s.r*1.15, s.r*2.2, dd)); }
    if (m <= 0) return 0.3*mpu;
    const n = fbm(x/0.035, y/0.035), amp = AMP[b] || 20;
    const hm = b === 'mountain' ? Math.pow(n, 2.2)*amp*1.8 : Math.max(0, n - 0.3)*amp;
    return (0.3 + hm*m)*mpu;
  };
  // terrain tiles
  const tiles = new Map(), mats = [], cols = [], c = new THREE.Color();
  const g0x = Math.floor((ax-R)/ts), g1x = Math.floor((ax+R)/ts), g0y = Math.floor((ay-R)/ts), g1y = Math.floor((ay+R)/ts);
  for (let gx = g0x; gx <= g1x; gx++) for (let gy = g0y; gy <= g1y; gy++) {
    const x = (gx+.5)*ts, y = (gy+.5)*ts; if ((x-ax)*(x-ax) + (y-ay)*(y-ay) > R*R) continue;
    const p = provinceAt(x, y); let b, col;
    if (p) { b = p.b; col = BIOME[b].col; } else if (baseAt(x, y)) { b = 'locked'; col = '#6f7d6a'; } else { b = 'water'; col = '#2a6f9e'; }
    const top = height(x, y, b), hn = h2(gx, gy);
    c.set(col);
    if (b === 'water') c.offsetHSL(0, 0, (hn - .5)*0.04);
    else { c.offsetHSL(0, 0, (hn - .5)*0.07 + clamp(top/mpu/1500, 0, .06) - 0.04);
      if (b === 'mountain') { const hm = top/mpu; c.set(hm > 360 ? '#eef2f3' : hm > 170 ? '#8e8878' : hm > 70 ? '#6f7a5a' : '#5d7d48'); c.offsetHSL(0, 0, (hn - .5)*0.06); }
      else if (b === 'tundra' && hn > .7) c.set('#e3e8e6'); }
    tiles.set(gx*1e6 + gy, {b, top, p});
    const bot = -ts*0.6;
    mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x-ax, (top+bot)/2, -(y-ay)), new THREE.Quaternion(), new THREE.Vector3(ts*1.002, top-bot, ts*1.002)));
    cols.push(c.clone());
  }
  inst(unitBox, lamTile, mats, cols);
  localTiles = tiles; localTs = ts;
  const tileTop = (x, y) => { const t = tiles.get(Math.floor(x/ts)*1e6 + Math.floor(y/ts)); return t ? t.top : 0; };
  // roads + plots + buildings
  const pm = (x, y, P, yb, sy) => new THREE.Matrix4().compose(new THREE.Vector3(x-ax, yb, -(y-ay)), new THREE.Quaternion(), new THREE.Vector3(P, sy || P, P));
  const roadM = [], plotM = [], plotC = [], fenceM = [], fenceC = [], houseM = [[], [], [], [], []], houseC = [[], [], [], [], []], cropM = [[], [], [], [], []], cropC = [[], [], [], [], []], siteM = [], flagM = [], flagC = [];
  const TINT = ['#ffffff', '#fff0dc', '#e6f2ff', '#effde6', '#ffecf2', '#fff8d8'].map(s => new THREE.Color(s));
  localPlayers = [];
  for (const s of near) {
    const P = s.P;
    for (const r of s.roads) { const x = (r[0]+r[2])/2, y = (r[1]+r[3])/2, yb = tileTop(x, y);
      roadM.push(new THREE.Matrix4().compose(new THREE.Vector3(x-ax, yb + 0.15*mpu, -(y-ay)), new THREE.Quaternion(), new THREE.Vector3(r[2]-r[0], 0.3*mpu, r[3]-r[1]))); }
    if (s.comm) { const yb = tileTop(s.cx, s.cy); siteM.push(pm(s.cx, s.cy, P, yb)); flagM.push(pm(s.cx + P*0.22, s.cy - P*0.22, P*1.3, yb)); flagC.push(new THREE.Color(s.col)); }
    for (const pl of s.plots) {
      const yb = tileTop(pl.x, pl.y); pl.yb = yb; localPlayers.push(pl);
      const gc = new THREE.Color(pl.lvl === 0 ? '#9d7b52' : '#7fae57'); if (pl.prov.b === 'desert' && pl.lvl) gc.set('#cdb27a'); gc.offsetHSL(0, 0, (h2(pl.x*1e5|0, pl.y*1e5|0) - .5)*0.05);
      plotM.push(new THREE.Matrix4().compose(new THREE.Vector3(pl.x-ax, yb + 0.2*mpu, -(pl.y-ay)), new THREE.Quaternion(), new THREE.Vector3(P*0.985, 0.4*mpu, P*0.985))); plotC.push(gc);
      fenceM.push(pm(pl.x, pl.y, P*0.985, yb + 0.4*mpu)); { const h = pl.h.toLowerCase(); fenceC.push(new THREE.Color(ACC.me === h ? '#ffd15c' : ACC.claimed.has(h) ? '#f3e2a6' : '#ffffff')); }
      houseM[pl.lvl].push(pm(pl.x, pl.y, P, yb + 0.4*mpu)); houseC[pl.lvl].push(TINT[hstr(pl.h) % TINT.length]);
      if (pl.lvl) { cropM[pl.lvl].push(pm(pl.x, pl.y, P, yb + 0.4*mpu)); cropC[pl.lvl].push(new THREE.Color(CROPCOL[pl.prov.b] || '#8fbf4a')); }
      if (pl.founder) { flagM.push(pm(pl.x + P*0.05, pl.y - P*0.12, P*1.2, yb + 0.4*mpu)); flagC.push(new THREE.Color(s.col)); }
    }
  }
  inst(unitBox, new THREE.MeshLambertMaterial({color: '#8c8576'}), roadM);
  inst(unitBox, lamTile, plotM, plotC);
  inst(FENCE, lam, fenceM, fenceC);
  for (let l = 0; l < 5; l++) { inst(HOUSES[l], lam, houseM[l], houseC[l]); if (CROPS[l]) inst(CROPS[l], lam, cropM[l], cropC[l]); }
  inst(SITE, lam, siteM); inst(FLAG, lam, flagM, flagC);
  // vegetation, only when close
  if (trees) {
    const G = 28*mpu, TR = Math.min(R, 0.034), byType = {}, cMap = {};
    const ph = new Map(); for (const pl of localPlayers) { const k = Math.floor(pl.x/pl.s.P)*1e6 + Math.floor(pl.y/pl.s.P); ph.set(k, 1); }
    for (let gx = Math.floor((ax-TR)/G); gx <= Math.floor((ax+TR)/G); gx++) for (let gy = Math.floor((ay-TR)/G); gy <= Math.floor((ay+TR)/G); gy++) {
      const x0 = gx*G, y0 = gy*G; if ((x0-ax)*(x0-ax) + (y0-ay)*(y0-ay) > TR*TR) continue;
      const t = tiles.get(Math.floor(x0/ts)*1e6 + Math.floor(y0/ts)); if (!t || t.b === 'water') continue;
      const F = FLORA[t.b]; if (!F) continue;
      const u = h2(gx + 7919, gy - 104729); if (u > F[1]) continue;
      if (t.b === 'mountain' && t.top/mpu > 300) continue;
      const x = x0 + h2(gx, gy+3)*G, y = y0 + h2(gx+5, gy)*G;
      let skip = false; for (const s of near) { const dd = Math.hypot(x-s.cx, y-s.cy); if (s.comm ? dd < s.r : dd < s.r) {
        if (s.comm) { skip = true; break; }
        const P = s.P; for (let a = -1; a <= 1 && !skip; a++) for (let b2 = -1; b2 <= 1; b2++) if (ph.has((Math.floor(x/P)+a)*1e6 + Math.floor(y/P)+b2)) { skip = true; break; } } }
      if (skip) continue;
      let w = h2(gx-11, gy+13), type = F[0][0][0]; for (const [ty, wt] of F[0]) { if (w < wt) { type = ty; break; } w -= wt; }
      const sz = (1.1 + h2(gx+1, gy+1)*1.0) * mpu;
      (byType[type] = byType[type] || []).push(new THREE.Matrix4().compose(new THREE.Vector3(x-ax, t.top, -(y-ay)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), u*40), new THREE.Vector3(sz, sz, sz)));
      const cc = new THREE.Color(type === 'rock' ? '#9b9890' : F[2]); cc.offsetHSL(0, 0, (h2(gx+2, gy-2)-.5)*0.1); (cMap[type] = cMap[type] || []).push(cc);
    }
    for (const ty in byType) inst(TREEGEO[ty], lam, byType[ty], cMap[ty]);
  }
  scene.fog.color.copy(SKY);
}

// ---------------------------------------------------------------- camera + controls
const S = {tx: 10, ty: 22, d: 230, az: 0};
let dirty = true, anim = null;
const DMIN = 0.00045, DMAX = 260, NEAR_D = 0.045;
const tiltFor = d => smooth(0, 1, (Math.log(d) - Math.log(30)) / (Math.log(0.0025) - Math.log(30))) * 1.0;
scene.fog = new THREE.Fog(SKY, 1, 2);
function applyCamera(){
  S.d = clamp(S.d, DMIN, DMAX); S.tx = clamp(S.tx, -190, 190); S.ty = clamp(S.ty, -110, 150);
  const t = tiltFor(S.d), sa = Math.sin(S.az), ca = Math.cos(S.az);
  cam.position.set(S.tx + Math.sin(t)*sa*S.d, Math.cos(t)*S.d, -S.ty + Math.sin(t)*ca*S.d);
  cam.up.set(-sa, 0, -ca); cam.lookAt(S.tx, 0, -S.ty);
  cam.near = S.d*0.01; cam.far = S.d*90 + 5; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  sun.position.set(S.tx - 0.5, 1, -S.ty + 0.35); sun.target.position.set(S.tx, 0, -S.ty); sun.target.updateMatrixWorld();
  ocean.position.set(S.tx, -S.d*0.002, -S.ty);
  dirty = true;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function screenToMap(sx, sy){
  ndc.set(sx/innerWidth*2 - 1, -(sy/innerHeight)*2 + 1); ray.setFromCamera(ndc, cam);
  const o = ray.ray.origin, v = ray.ray.direction; if (v.y > -1e-6) return null;
  const t = -o.y / v.y; return {x: o.x + t*v.x, y: -(o.z + t*v.z)};
}
const v3 = new THREE.Vector3();
function mapToScreen(x, y, h){ v3.set(x, h || 0, -y).project(cam); if (v3.z > 1) return null; return [(v3.x+1)/2*innerWidth, (1-v3.y)/2*innerHeight]; }
function zoomAt(sx, sy, f){ const a = screenToMap(sx, sy); S.d *= f; applyCamera(); const b = screenToMap(sx, sy); if (a && b) { S.tx += a.x-b.x; S.ty += a.y-b.y; applyCamera(); } }

const ptrs = new Map(); let grab = null, pinch = null, tap = null, lastTap = null;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY}); anim = null; closeSearch();
  if (ptrs.size === 1) { grab = screenToMap(e.clientX, e.clientY); tap = {x: e.clientX, y: e.clientY, t: performance.now(), btn: e.button}; }
  else if (ptrs.size === 2) { tap = null; startPinch(); }
});
function startPinch(){ const [a, b] = [...ptrs.values()]; const mx = (a.x+b.x)/2, my = (a.y+b.y)/2;
  pinch = {dist: Math.hypot(a.x-b.x, a.y-b.y), ang: Math.atan2(b.y-a.y, b.x-a.x), d: S.d, az: S.az, grab: screenToMap(mx, my)}; }
canvas.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (tap && Math.hypot(e.clientX-tap.x, e.clientY-tap.y) > 8) tap = null;
  if (ptrs.size === 1 && grab) {
    if (e.buttons === 2 || e.ctrlKey) { S.az += e.movementX*0.006; applyCamera(); grab = screenToMap(e.clientX, e.clientY); return; }
    const p = screenToMap(e.clientX, e.clientY); if (p) { S.tx += grab.x - p.x; S.ty += grab.y - p.y; applyCamera(); }
  } else if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()]; const mx = (a.x+b.x)/2, my = (a.y+b.y)/2, dist = Math.hypot(a.x-b.x, a.y-b.y), ang = Math.atan2(b.y-a.y, b.x-a.x);
    S.d = pinch.d * pinch.dist / Math.max(dist, 1); S.az = pinch.az - (ang - pinch.ang); applyCamera();
    const p = screenToMap(mx, my); if (p && pinch.grab) { S.tx += pinch.grab.x - p.x; S.ty += pinch.grab.y - p.y; applyCamera(); }
  }
});
function endPtr(e){
  if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
  if (ptrs.size === 1) { pinch = null; const [a] = [...ptrs.values()]; grab = screenToMap(a.x, a.y); }
  if (ptrs.size === 0) {
    grab = null; pinch = null;
    if (tap && e.type === 'pointerup' && performance.now() - tap.t < 350 && tap.btn === 0) {
      const now = performance.now();
      if (lastTap && now - lastTap.t < 320 && Math.hypot(lastTap.x - tap.x, lastTap.y - tap.y) < 30) { clearTimeout(lastTap.timer); lastTap = null; flyZoom(tap.x, tap.y, 1/3); }
      else { const t = tap; lastTap = {x: t.x, y: t.y, t: now, timer: setTimeout(() => { lastTap = null; pick(t.x, t.y); }, 260)}; }
    }
    tap = null;
  }
}
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); anim = null; zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY*0.0016)); }, {passive: false});
function flyZoom(sx, sy, f){ const a = screenToMap(sx, sy); if (!a) return; const from = {...S}; const dist = S.d * f;
  anim = {t0: performance.now(), dur: 450, step: k => { const e = 1 - Math.pow(1-k, 3); S.d = Math.exp(Math.log(from.d) + (Math.log(dist) - Math.log(from.d))*e);
    S.tx = from.tx + (a.x - from.tx)*e*(1-f); S.ty = from.ty + (a.y - from.ty)*e*(1-f); }}; }
function flyTo(x, y, d, done){
  const from = {...S}, dist = Math.hypot(x - from.tx, y - from.ty), l0 = Math.log(from.d), l1 = Math.log(d), lm = Math.max(l0, l1, Math.log(Math.min(dist*1.4, DMAX)));
  const dur = 900 + clamp(Math.log(dist/Math.max(d, 1e-4) + 1)*260, 0, 1800);
  anim = {t0: performance.now(), dur, done, step: k => { const e = k < .5 ? 4*k*k*k : 1 - Math.pow(-2*k+2, 3)/2;
    const m = (l0 + l1)/2 + (lm - (l0+l1)/2)*1.0, ld = (1-e)*(1-e)*l0 + 2*(1-e)*e*m + e*e*l1; S.d = Math.exp(Math.min(ld, Math.max(l0, l1, lm)));
    const pe = smooth(0.1, 0.9, k); S.tx = from.tx + (x - from.tx)*pe; S.ty = from.ty + (y - from.ty)*pe; }};
}
$('#zin').onclick = () => flyZoom(innerWidth/2, innerHeight/2, 1/2.5);
$('#zout').onclick = () => flyZoom(innerWidth/2, innerHeight/2, 2.5);
$('#north').onclick = () => { const a0 = S.az; anim = {t0: performance.now(), dur: 400, step: k => { S.az = a0*(1 - smooth(0, 1, k)); }}; };
$('#home').onclick = () => { closeSheet(); outline(null); flyTo(10, 22, 230); };
$('#pix').onclick = () => { pixelOn = !pixelOn; $('#pix').classList.toggle('on', pixelOn); resize(); };

// ---------------------------------------------------------------- picking + cards
function pick(sx, sy){
  const m = screenToMap(sx, sy); if (!m) return;
  if (S.d < NEAR_D) {
    for (const pl of localPlayers) { const h = pl.s.P/2; if (Math.abs(m.x - pl.x) < h && Math.abs(m.y - pl.y) < h) return showPlayer(pl); }
    for (const s of localSetl) if (s.comm && Math.abs(m.x - s.cx) < s.P/2 && Math.abs(m.y - s.cy) < s.P/2) return showSetl(s);
  } else {
    let best = null, bd = 16*16;
    for (const pl of PLAYERS) { const sp = mapToScreen(pl.x, pl.y); if (!sp) continue; const dd = (sp[0]-sx)**2 + (sp[1]-sy)**2; if (dd < bd) { bd = dd; best = pl; } }
    if (best) {
      if (S.d > 1.5) return showSetl(best.s, true);
      return showPlayer(best);
    }
  }
  const p = provinceAt(m.x, m.y); if (p) return showProv(p);
  const b = baseAt(m.x, m.y); if (b) { closeSheet(); outline(null); toast(esc(b.n) + ' opens later. The lit-up countries are open now.'); return; }
  closeSheet(); outline(null);
}
const sheet = $('#sheet');
function openSheet(html){ sheet.innerHTML = '<button class="x" aria-label="Close">✕</button>' + html; sheet.hidden = false; sheet.querySelector('.x').onclick = () => { closeSheet(); outline(null); }; dirty = true; }
function closeSheet(){ sheet.hidden = true; }
function resBars(r, mult){ return '<div class="res">' + RES.map((x, i) => '<div class="rb"><span class="ri">' + x.i + '</span><span class="rn">' + x.n + '</span><span class="pips">' +
  [0,1,2,3,4].map(k => '<i style="' + (k < r[i] ? 'background:' + x.c : '') + '"></i>').join('') + '</span>' + (mult ? '<b>+' + Math.round(r[i]*mult) + '</b>' : '') + '</div>').join('') + '</div>'; }
const cname = c => (CTRY[c] && CTRY[c].n) || c;
function showProv(p){
  outline(p); const comms = p.setl.filter(s => s.comm);
  openSheet('<div class="kicker">' + esc(cname(p.c)) + '</div><h2>' + esc(p.n) + '</h2><div class="tags"><span class="tag" style="--t:' + BIOME[p.b].col + '">' + BIOME[p.b].name + '</span><span class="tag ghost">' + fmt(p.players.length) + ' sample players</span></div>' +
    '<h3>What the land is rich in</h3>' + resBars(p.r) +
    (comms.length ? '<h3>Communities</h3><div class="list">' + comms.map(s => '<button data-s="' + s.id + '"><span class="dot" style="background:' + s.col + '"></span>' + esc(s.name) + '<em>' + s.plots.length + ' plots</em></button>').join('') + '</div>' : '<p class="muted">No communities here yet. Homesteaders can found one once they have the resources and enough neighbours behind them.</p>') +
    '<button class="primary" data-go="1">Zoom in</button>');
  sheet.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const s = SETL[+b.dataset.s]; showSetl(s, true); });
  sheet.querySelector('[data-go]').onclick = () => { const w = Math.max(p.bb[2]-p.bb[0], p.bb[3]-p.bb[1]); flyTo(p.lx, p.ly, clamp(w*1.3, 0.3, 60)); };
}
function showSetl(s, fly){
  outline(s.prov);
  const lv = [0,0,0,0,0]; s.plots.forEach(p => lv[p.lvl]++);
  openSheet('<div class="kicker">' + esc(s.prov.n) + ' · ' + esc(cname(s.c || s.prov.c)) + '</div><h2>' + (s.comm ? esc(s.name) : 'Frontier homesteads') + '</h2>' +
    '<div class="tags">' + (s.comm ? '<span class="tag dark" style="--t:' + s.col + '">Community</span>' : '<span class="tag ghost">No community yet</span>') + '<span class="tag ghost">' + s.plots.length + ' plots · ' + fmt(s.plots.length*5) + ' acres</span></div>' +
    (s.comm && s.founder ? '<p class="muted">Founded by <b>@' + esc(s.founder.h) + '</b>. The square in the middle is where shared projects get built.</p>' : '<p class="muted">Players who haven\'t joined a community yet. Their plots are spread out, with no roads.</p>') +
    '<div class="lvls">' + LEVELS.map((n, i) => '<div><b>' + lv[i] + '</b><span>' + n + '</span></div>').join('') + '</div>' +
    '<button class="primary" data-go="1">Fly there</button>');
  sheet.querySelector('[data-go]').onclick = () => { closeSheet(); flyTo(s.cx, s.cy, clamp(s.r*3.2, 0.004, 0.04)); };
  if (fly) flyTo(s.cx, s.cy, clamp(s.r*3.2, 0.004, 0.04));
}
function showPlayer(pl){
  outline(pl.prov); const mult = 1 + pl.lvl*0.5;
  openSheet('<div class="kicker">' + (IS_SAMPLE ? 'Sample player' : 'Player') + '</div><h2>@' + esc(pl.h) + '</h2>' +
    '<div class="tags"><span class="tag" style="--t:' + LVLCOL[pl.lvl] + ';color:#1b1b1b">' + LEVELS[pl.lvl] + '</span>' + (pl.founder ? '<span class="tag dark" style="--t:' + pl.s.col + '">Founder</span>' : '') + '<span class="tag ghost">5 acres</span></div>' +
    '<div class="meta"><div><span>Community</span><b>' + (pl.comm ? esc(pl.comm) : 'Homesteader') + '</b></div><div><span>State / province</span><b>' + esc(pl.prov.n) + '</b></div>' +
    '<div><span>Country</span><b>' + esc(cname(pl.c)) + '</b></div><div><span>Joined</span><b>Day ' + pl.day + '</b></div></div>' +
    '<div class="prog">' + LEVELS.map((n, i) => '<span class="' + (i <= pl.lvl ? 'on' : '') + '">' + n + '</span>').join('') + '</div>' +
    (ACC.me === pl.h.toLowerCase() ? '<div id="land" class="land"><p class="muted">Loading your land…</p></div>' : '<h3>Daily output (preview)</h3>' + resBars(pl.prov.r, mult)) + claimBlock(pl));
  wireClaim(pl);
  if (ACC.me === pl.h.toLowerCase()) loadLand(pl);
}

// ---------------------------------------------------------------- your land: collect, upkeep, build (the server decides every number)
const RESK = {food: 0, wood: 1, stone: 2, water: 3, oil: 4, metal: 5};
const costLine = (cost, have) => Object.entries(cost).map(([k, v]) => '<span class="cost ' + (have && have[k] >= v ? 'ok' : 'no') + '">' + RES[RESK[k]].i + ' ' + v + ' ' + RES[RESK[k]].n.toLowerCase() + '</span>').join('');
async function loadLand(pl){ try { const j = await call('plot'); renderLand(pl, j.state); } catch (e) { const el = $('#land'); if (el) el.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; } }
function renderLand(pl, st){
  const el = $('#land'); if (!el) return;
  const cond = st.condition, condTxt = cond >= 90 ? 'Well kept' : cond >= 60 ? 'Worn' : 'Run down';
  el.innerHTML = '<h3>Your land</h3>' +
    '<div class="cond"><span>Condition</span><i><b style="width:' + cond + '%;background:' + (cond >= 90 ? '#7fd36b' : cond >= 60 ? '#ffd15c' : '#ff8d7a') + '"></b></i><em>' + condTxt + ' · ' + cond + '%</em></div>' +
    '<div class="inv">' + RES.map(r => '<div><span class="ri">' + r.i + '</span><b>' + fmt(st.res[r.k] || 0) + '</b><em>+' + st.rate[r.k] + '/day</em></div>').join('') + '</div>' +
    (st.canCollect ? '<button class="primary" id="collect">Collect ' + (st.days > 1 ? st.days + ' days of harvest' : "today's harvest") + '</button>' : '<button class="primary" disabled>Collected today. Next harvest tomorrow.</button>') +
    (st.missed ? '<p class="err">You were away ' + (st.missed + 2) + ' days. Land holds 2 days of harvest, so some was lost and your plot wore down.</p>' : '') +
    (Object.keys(st.upkeep).length ? '<p class="muted small">Upkeep, paid when you collect: ' + costLine(st.upkeep) + '. Keep it paid or your plot wears down and makes less.</p>' : '<p class="muted small">A frame has no upkeep yet. Bigger houses need food and water each day.</p>') +
    (st.next ? '<h3>Build next: ' + esc(st.next.to) + '</h3><div class="costs">' + costLine(st.next.cost, st.res) + '</div>' +
      '<button class="secondary" id="build"' + (st.next.afford ? '' : ' disabled') + '>' + (st.next.afford ? 'Build ' + esc(st.next.to) : 'Keep collecting to build') + '</button>'
      : '<h3>Estate</h3><p class="muted">Top level. Communities and shared projects come next.</p>');
  const c = $('#collect'), b = $('#build');
  if (c) c.onclick = async () => { c.disabled = true; try { const j = await call('collect', {}); const got = Object.entries(j.collected).filter(([, v]) => v).map(([k, v]) => '+' + v + ' ' + k).join(', ');
    toast('Harvest in: ' + esc(got) + (j.paidUpkeep ? '' : '. Not enough to pay upkeep, so your plot wore down.')); renderLand(pl, j.state); } catch (e) { toast(esc(e.message)); loadLand(pl); } };
  if (b) b.onclick = async () => { b.disabled = true; try { const j = await call('upgrade', {}); pl.lvl = j.state.level; ACC.levels[pl.h.toLowerCase()] = pl.lvl; recolorPoints(); localKey = ''; dirty = true;
    toast('You built a ' + esc(j.upgraded) + '!'); showPlayer(pl); } catch (e) { toast(esc(e.message)); loadLand(pl); } };
}

// ---------------------------------------------------------------- claiming (handle + 4-digit house code, checked by the server)
const ACC = {on: false, claimed: new Set(), levels: {}, me: null, token: null};
try { const s = JSON.parse(localStorage.getItem('ee_session') || 'null'); if (s && s.handle && s.token) { ACC.me = s.handle; ACC.token = s.token; } } catch (e) {}
function saveSession(){ try { if (ACC.me) localStorage.setItem('ee_session', JSON.stringify({handle: ACC.me, token: ACC.token})); else localStorage.removeItem('ee_session'); } catch (e) {} }
async function call(route, data){
  const r = await fetch('/api/' + route, {method: data ? 'POST' : 'GET', headers: Object.assign({'content-type': 'application/json'}, ACC.token ? {authorization: 'Bearer ' + ACC.token} : {}), body: data ? JSON.stringify(data) : undefined});
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
  return j;
}
async function initAccounts(){
  try { const j = await call('claimed'); ACC.on = true; ACC.claimed = new Set(j.claimed); ACC.levels = j.levels || {};
    for (const pl of PLAYERS) { const l = ACC.levels[pl.h.toLowerCase()]; if (l != null) pl.lvl = l; } recolorPoints(); } catch (e) { ACC.on = false; }
  if (ACC.on && ACC.token) { try { const j = await call('me'); ACC.me = j.handle; } catch (e) { ACC.me = null; ACC.token = null; saveSession(); } }
  meButton(); localKey = ''; dirty = true;
}
function meButton(){ const b = $('#me'); b.hidden = !ACC.on; b.textContent = ACC.me ? '🏡 My plot' : 'Log in'; b.classList.toggle('in', !!ACC.me); b.setAttribute('aria-label', ACC.me ? 'My plot' : 'Log in'); }
function claimBlock(pl){
  const h = pl.h.toLowerCase();
  if (!ACC.on) return '<button class="primary" disabled>Claiming opens soon</button>';
  if (IS_SAMPLE) return '<button class="primary" disabled>Sample plot: real plots can be claimed</button>';
  if (ACC.me === h) return '<div class="mine">This is your plot.</div><button class="link" data-out="1">Log out</button>';
  if (ACC.claimed.has(h)) return '<div class="taken">Claimed by its owner.</div><button class="secondary" data-login="1">This is me: log in</button>';
  return '<button class="primary" data-claim="1">This is me: claim it</button>';
}
function wireClaim(pl){
  const c = sheet.querySelector('[data-claim]'), l = sheet.querySelector('[data-login]'), o = sheet.querySelector('[data-out]');
  if (c) c.onclick = () => claimForm(pl);
  if (l) l.onclick = () => loginForm(pl.h);
  if (o) o.onclick = logout;
}
const codeInput = (id, label) => '<label class="fl" for="' + id + '">' + label + '</label><input id="' + id + '" class="fi code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off">';
function claimForm(pl){
  openSheet('<div class="kicker">Claim your plot</div><h2>@' + esc(pl.h) + '</h2>' +
    '<p class="muted">5 acres in ' + esc(pl.prov.n) + ', ' + esc(cname(pl.c)) + '. Pick a 4-digit house code. You log in on any phone with your handle and this code. First claim wins, so only claim your own handle.</p>' +
    '<label class="fl" for="ch">Type your handle to confirm</label><input id="ch" class="fi" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="@' + esc(pl.h) + '">' +
    codeInput('c1', 'Make a 4-digit house code') + codeInput('c2', 'Type it again') +
    '<label class="ck"><input id="cok" type="checkbox"> I am @' + esc(pl.h) + ' on Instagram</label>' +
    '<div id="cerr" class="err" role="alert"></div><button class="primary" id="cgo">Claim my plot</button>');
  $('#cgo').onclick = async () => {
    const h = $('#ch').value.trim().replace(/^@+/, '').toLowerCase(), a = $('#c1').value, b = $('#c2').value, err = $('#cerr');
    if (h !== pl.h.toLowerCase()) return err.textContent = 'That doesn\'t match @' + pl.h + '. Type it exactly.';
    if (!/^\d{4}$/.test(a)) return err.textContent = 'Your house code is 4 numbers.';
    if (a !== b) return err.textContent = 'The two codes don\'t match.';
    if (!$('#cok').checked) return err.textContent = 'Tick the box to confirm this is your account.';
    $('#cgo').disabled = true; err.textContent = '';
    try { const j = await call('claim', {handle: h, code: a}); ACC.me = j.handle; ACC.token = j.token; ACC.claimed.add(j.handle); saveSession(); meButton(); localKey = ''; dirty = true; claimedSheet(pl, j.claimed); }
    catch (e) { err.textContent = e.message; $('#cgo').disabled = false; }
  };
}
function claimedSheet(pl, isNew){
  openSheet('<div class="kicker">' + (isNew ? 'Plot claimed' : 'Logged in') + '</div><h2>Welcome home, @' + esc(pl.h) + '</h2>' +
    '<p class="muted">' + (isNew ? 'Your 5 acres in ' + esc(pl.prov.n) + ' are yours. ' : '') + 'On any other phone, tap <b>Log in</b> and use @' + esc(pl.h) + ' and your house code. Never share the code: anyone with it can run your plot.</p>' +
    '<p class="muted">Open your plot each day to collect your harvest and build your house up.</p><button class="primary" id="go">Show my plot</button>');
  $('#go').onclick = () => { closeSheet(); flyTo(pl.x, pl.y, pl.s.P*1.7, () => showPlayer(pl)); };
}
function loginForm(prefill){
  openSheet('<div class="kicker">Log in</div><h2>Your plot, any phone</h2>' +
    '<label class="fl" for="lh">Your Instagram handle</label><input id="lh" class="fi" autocapitalize="off" autocomplete="username" spellcheck="false" placeholder="@yourhandle" value="' + (prefill ? '@' + esc(prefill) : '') + '">' +
    codeInput('lc', 'House code') + '<div id="lerr" class="err" role="alert"></div><button class="primary" id="lgo">Log in</button>' +
    '<p class="muted small">No plot yet? Comment your country + state on any @endless.earth post. New plots go on the map every morning.</p>');
  $('#lgo').onclick = async () => {
    const h = $('#lh').value.trim().replace(/^@+/, '').toLowerCase(), c = $('#lc').value, err = $('#lerr');
    if (!h) return err.textContent = 'Type your handle.';
    if (!/^\d{4}$/.test(c)) return err.textContent = 'Your house code is 4 numbers.';
    $('#lgo').disabled = true; err.textContent = '';
    try { const j = await call('login', {handle: h, code: c}); ACC.me = j.handle; ACC.token = j.token; saveSession(); meButton(); localKey = ''; dirty = true;
      const pl = PLAYERS.find(p => p.h.toLowerCase() === j.handle); if (pl) claimedSheet(pl, false); else closeSheet(); }
    catch (e) { err.textContent = e.message; $('#lgo').disabled = false; }
  };
}
async function logout(){ try { await call('logout', {}); } catch (e) {} ACC.me = null; ACC.token = null; saveSession(); meButton(); localKey = ''; dirty = true; closeSheet(); toast('Logged out.'); }
$('#me').onclick = () => {
  if (!ACC.me) return loginForm('');
  const pl = PLAYERS.find(p => p.h.toLowerCase() === ACC.me);
  if (!pl) return toast('Your plot is not on today\'s map. Check back tomorrow morning.');
  closeSheet(); flyTo(pl.x, pl.y, pl.s.P*1.7, () => showPlayer(pl));
};
function toast(html){ const t = $('#toast'); t.innerHTML = html; t.hidden = false; clearTimeout(toast.tm); toast.tm = setTimeout(() => t.hidden = true, 3200); }

// ---------------------------------------------------------------- search
const sIn = $('#q'), sRes = $('#results');
function closeSearch(){ sRes.hidden = true; }
sIn.addEventListener('input', () => {
  const q = sIn.value.trim().toLowerCase().replace(/^@/, ''); if (!q) { sRes.hidden = true; return; }
  const out = [];
  for (const pl of PLAYERS) { if (pl.h.toLowerCase().includes(q)) out.push(['p', pl, pl.h.toLowerCase().startsWith(q) ? 0 : 1]); if (out.length > 60) break; }
  for (const s of SETL) if (s.comm && s.name.toLowerCase().includes(q)) out.push(['s', s, 0.5]);
  for (const p of PROV) if (p.n.toLowerCase().includes(q)) out.push(['r', p, 0.6]);
  for (const c in CTRY) if (CTRY[c].n.toLowerCase().includes(q)) out.push(['c', c, 0.4]);
  out.sort((a, b) => a[2] - b[2]);
  sRes.innerHTML = out.slice(0, 8).map((o, i) => {
    if (o[0] === 'p') return '<button data-i="' + i + '"><b>@' + esc(o[1].h) + '</b><em>' + esc(o[1].prov.n) + ', ' + esc(cname(o[1].c)) + '</em></button>';
    if (o[0] === 's') return '<button data-i="' + i + '"><b>' + esc(o[1].name) + '</b><em>Community · ' + esc(o[1].prov.n) + '</em></button>';
    if (o[0] === 'r') return '<button data-i="' + i + '"><b>' + esc(o[1].n) + '</b><em>' + esc(cname(o[1].c)) + '</em></button>';
    return '<button data-i="' + i + '"><b>' + esc(CTRY[o[1]].n) + '</b><em>Country</em></button>';
  }).join('') || '<div class="none">No match yet. The map updates every other day after each video.</div>';
  sRes.hidden = false;
  sRes.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const o = out[+b.dataset.i]; sRes.hidden = true; sIn.blur();
    if (o[0] === 'p') { closeSheet(); const pl = o[1]; flyTo(pl.x, pl.y, pl.s.P*1.7, () => showPlayer(pl)); }
    else if (o[0] === 's') showSetl(o[1], true);
    else if (o[0] === 'r') { const p = o[1], w = Math.max(p.bb[2]-p.bb[0], p.bb[3]-p.bb[1]); showProv(p); flyTo(p.lx, p.ly, clamp(w*1.3, 0.3, 60)); }
    else { const C = CTRY[o[1]], ps = PROV.filter(p => p.c === o[1]); let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for (const p of ps) { x0=Math.min(x0,p.bb[0]); y0=Math.min(y0,p.bb[1]); x1=Math.max(x1,p.bb[2]); y1=Math.max(y1,p.bb[3]); }
      closeSheet(); outline(null); flyTo(C.lx/100, C.ly/100, clamp(Math.max(x1-x0, y1-y0)*0.9, 2, 120)); }
  });
});
sIn.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = sRes.querySelector('[data-i]'); if (b) b.click(); } });
$('#rand').onclick = () => { const pl = PLAYERS[Math.random()*PLAYERS.length|0]; closeSheet(); flyTo(pl.x, pl.y, pl.s.P*1.7, () => showPlayer(pl)); };

// ---------------------------------------------------------------- layer chips + help
$('#chips').innerHTML = '<button data-l="map" class="on">🗺️ Land</button>' + RES.map(r => '<button data-l="' + r.k + '">' + r.i + ' ' + r.n + '</button>').join('');
$('#chips').querySelectorAll('button').forEach(b => b.onclick = () => { layer = b.dataset.l; $('#chips').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); recolor();
  $('#legend').innerHTML = layer === 'map' ? '' : '<span>' + RES.find(r => r.k === layer).n + ':</span><i class="ramp" style="--c:' + RES.find(r => r.k === layer).c + '"></i><span>poor → rich</span>'; });
const help = $('#help');
$('#info').onclick = () => { help.hidden = false; };
help.addEventListener('click', e => { if (e.target === help || e.target.closest('.x')) help.hidden = true; });

// ---------------------------------------------------------------- labels
const labelBox = $('#labels'), pool = [];
function label(i){ if (!pool[i]) { const d = document.createElement('div'); d.className = 'lab'; labelBox.appendChild(d); pool[i] = d; } return pool[i]; }
function drawLabels(){
  const cand = [], d = S.d;
  const view = [screenToMap(0, 0), screenToMap(innerWidth, 0), screenToMap(0, innerHeight), screenToMap(innerWidth, innerHeight)].filter(Boolean);
  if (d > 6) for (const c in CTRY) cand.push({t: CTRY[c].n.toUpperCase(), x: CTRY[c].lx/100, y: CTRY[c].ly/100, cls: 'ctry', pr: 0});
  if (d < 40 && d > 0.5) for (const p of PROV) { const w = Math.max(p.bb[2]-p.bb[0], p.bb[3]-p.bb[1]); if (w < d*0.06) continue; cand.push({t: p.n, x: p.lx, y: p.ly, cls: 'prov', pr: 1 + 1/(w+1)}); }
  if (d < 2.5 && d > 0.002) for (const s of SETL) if (s.comm) { if (Math.abs(s.cx - S.tx) > d*3 || Math.abs(s.cy - S.ty) > d*3) continue; cand.push({t: s.name, x: s.cx, y: s.cy, cls: 'comm', pr: 0.5, c: s.col, hh: d < NEAR_D ? s.P*0.2 : 0}); }
  if (d < 0.0075) { const arr = localPlayers.slice().sort((a, b) => Math.hypot(a.x-S.tx, a.y-S.ty) - Math.hypot(b.x-S.tx, b.y-S.ty)).slice(0, 16);
    for (const pl of arr) cand.push({t: '@' + pl.h, x: pl.x, y: pl.y, cls: 'plr', pr: 0.2 + Math.hypot(pl.x-S.tx, pl.y-S.ty)/d, hh: (pl.yb || 0) + pl.s.P*0.12}); }
  cand.sort((a, b) => a.pr - b.pr);
  const placed = []; let n = 0;
  for (const c of cand) {
    const sp = mapToScreen(c.x, c.y, c.hh); if (!sp) continue;
    const fs = c.cls === 'ctry' ? 12 : c.cls === 'prov' ? 10.5 : 11, w = c.t.length*fs*0.62 + 12, h = fs + 8;
    const r = [sp[0] - w/2, sp[1] - h/2, sp[0] + w/2, sp[1] + h/2];
    if (r[2] < 0 || r[0] > innerWidth || r[3] < 60 || r[1] > innerHeight) continue;
    if (placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
    placed.push(r); const el = label(n++); el.className = 'lab ' + c.cls; el.textContent = c.t; el.style.transform = 'translate(' + (sp[0]|0) + 'px,' + (sp[1]|0) + 'px) translate(-50%,-50%)';
    el.style.setProperty('--c', c.c || 'transparent'); el.hidden = false; if (n >= 70) break;
  }
  for (let i = n; i < pool.length; i++) pool[i].hidden = true;
  void view;
}
const ZNAMES = [[60, 'World'], [6, 'Countries'], [0.5, 'States & provinces'], [0.045, 'Towns'], [0.006, 'Land'], [0, 'Your plot']];
function zoomName(d){ for (const [v, n] of ZNAMES) if (d > v) return n; return 'Your plot'; }

// ---------------------------------------------------------------- loop
let frame = 0;
function loop(now){
  requestAnimationFrame(loop);
  if (anim) { const k = clamp((now - anim.t0)/anim.dur, 0, 1); anim.step(k); applyCamera(); if (k >= 1) { const dn = anim.done; anim = null; if (dn) dn(); } }
  if (!dirty) return; dirty = false;
  const isNear = S.d < NEAR_D;
  flat.visible = !isNear; points.visible = !isNear; local.visible = isNear;
  if (isNear) { buildLocal(); scene.background = SKY; scene.fog.near = S.d*3.2; scene.fog.far = S.d*8.5; ocean.material.color.set('#2a6f9e'); }
  else { scene.background = OCEAN; scene.fog.near = 1e9; scene.fog.far = 2e9; ocean.material.color.copy(OCEAN); }
  points.material.size = S.d < 0.5 ? 6 : S.d < 5 ? 4 : 3;
  renderer.render(scene, cam);
  drawLabels(); frame++;
  $('#zname').textContent = zoomName(S.d);
  $('#north').style.transform = 'rotate(' + (S.az) + 'rad)';
}

// ---------------------------------------------------------------- start
async function start(){
  let rows = null;
  try { const r = await fetch('map.json', {cache: 'no-store'}); if (r.ok) { const j = await r.json(); if (Array.isArray(j) && j.length) rows = j; } } catch (e) {}
  const sample = !rows; IS_SAMPLE = sample; if (sample) rows = makeSample();
  layout(rows); buildPoints();
  $('#badge').innerHTML = sample ? 'Test world · <b>' + fmt(PLAYERS.length) + '</b> sample' : '<b>' + fmt(PLAYERS.length) + '</b> players';
  if (UNMATCHED.length) console.warn('Rows with no matching state/province:', UNMATCHED);
  addEventListener('resize', resize); resize();
  if (innerWidth < 700) { S.tx = 0; S.ty = 25; S.d = 260; }
  applyCamera(); requestAnimationFrame(loop); initAccounts();
  window.__fe = {rebuild(){ localKey = ''; recolorPoints(); dirty = true; }, ACC, local, S, PLAYERS, SETL, PROV, flyTo, showPlayer, applyCamera, get dirty(){return dirty}, set dirty(v){dirty=v}};
}
start();
})();
