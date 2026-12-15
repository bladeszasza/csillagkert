// Szivárványösvény: a gyerek saját unikornisa egyedül fut egy végtelen, kanyargó, hullámzó ösvényen; a kamera mögüle követi.
// A táj a kert részeit járja végig (kert, tópart, tanya, és ha már vannak lakói: Ausztrália, Afrika), az út szélén a már
// megismert állatok szurkolnak. Három mozdulat: koppintás = ugrás, húzás oldalra = kitérés, húzás lefelé = lebukás.
// Az elején bevezető pálya tanítja a mozdulatokat (az akadály előtt lelassul az idő, és megvárja a mozdulatot), utána egy
// ideig nehezedik, aztán beáll egy szintre. 3 élet; csillagból 100 = plusz élet, az aranyalma is életet ad (legfeljebb 5).
// Ha elfogy az élet, nincs "vége a játéknak": Rozi elmondja, milyen messzire jutott (a rekordot a profil őrzi).
// Ha lejár a játékidő, egy célkapu jön, és ünnepléssel ér véget a futás. Minden díszlet darabonként összeolvasztott háló.
import * as THREE from '../../vendor/three.module.js';
import { icon } from '../icons.js';
import { mat as lookMat, addLights, createQuality } from '../three/look.js';
import { makeCharacter, animateRunner, animateCharacter, createCharacterBatch, CHARACTER_KINDS } from '../three/characters.js';
import { createTrail } from '../three/trail.js';
import { buildFloraGeo } from '../flora3d.js';
import { buildGardenFlower } from '../garden-flowers3d.js';
import { merge, part } from '../geo.js';
import { FRIENDS, friendById } from '../friends.js';
import { rng as makeRng } from '../content/rng.js';
import { calm } from '../motion.js';
import { say } from '../voice.js';
import { play, animalVoice } from '../sounds.js';
import { ding } from '../audio.js';

export const LANE = 1.6;                 // sávok távolsága (3 sáv: -1, 0, 1)
const CH = 40;                           // egy pályadarab hossza (méter)
const AHEAD = 3, BEHIND = 1;             // ennyi darab él előre és hátra
const GRAV = -22, JUMP = 9.2, DUCK_T = 0.8;      // lebegős ugrás: kb. 0,8 mp a levegőben (bő időzítési ablak)
export const LIVES = 3, LIVES_MAX = 5, STARS_FOR_LIFE = 100;
export const BIOME_LEN = 260;            // ennyi méterenként jön a következő kertrész
// nehézség a megtett táv szerint: az első 120 m könnyű, 1000 m-ig nehezedik, utána állandó
export const level = d => Math.max(0, Math.min(1, (d - 120) / 880));
export const speedAt = d => 7 + 4 * level(d);
export const gapAt = (d, r = 0.5) => 24 - 10 * level(d) + r * 6;

// Az ösvény vonala: kanyarog (x) és hullámzik (y); az elején egyenes
const ramp = s => Math.max(0, Math.min(1, s / 60));
const pathX = s => ramp(s) * (3.2 * Math.sin(s / 41) + 1.6 * Math.sin(s / 19 + 1.3));
const pathY = s => ramp(s) * (1.1 * Math.sin(s / 33) + 0.5 * Math.sin(s / 14 + 2));
// a pálya s pontja, oldalra off méterrel (jobbra pozitív); yaw: a haladás iránya
export function at(s, off = 0) {
  const d = pathX(s + 0.5) - pathX(s - 0.5), n = Math.hypot(1, d), nx = 1 / n, nz = d / n;
  return { x: pathX(s) + off * nx, y: pathY(s), z: -s + off * nz, yaw: -Math.atan(d) };
}

// A kertrészek: talaj, ösvény, ég, növények, apró díszek; area: a FRIENDS tábla kertrésze (kert = null)
export const BIOMES = {
  kert: { area: null, name: 'kert', ground: 0x9fdc6e, path: 0xf3ddb0, edge: 0xfff6e0, sky: 0xbfe9ff, trees: ['tree', 'cseresznye'], small: ['bush', 'tulipan', 'narcisz', 'pipacs', 'grass'], obst: [0x9a6b43, 0x5fae4a, 0xff8fc8] },
  to: { area: 'to', name: 'tópart', ground: 0x8fd69a, path: 0xe9dcb8, edge: 0xf6f0dc, sky: 0xc6ecff, trees: ['fuzfa', 'tree'], small: ['reeds', 'pond', 'bush', 'grass', 'ibolya'], obst: [0x8a6440, 0x9aa3b5, 0x4aa8ff] },
  tanya: { area: 'tanya', name: 'tanya', ground: 0xb6dc6a, path: 0xe3c391, edge: 0xf3e2bf, sky: 0xd4f0ff, trees: ['almafa', 'tree'], small: ['hay', 'bush', 'napraforgo', 'grass'], fence: true, obst: [0xf0c85a, 0xc0583a, 0xff5d5d] },
  ausztralia: { area: 'ausztralia', name: 'Ausztrália', ground: 0xe8c88e, path: 0xd98a5a, edge: 0xf0c49a, sky: 0xffe3c0, trees: ['eukaliptusz', 'palackfa'], small: ['rockR', 'dry', 'bushDry'], obst: [0xb5653a, 0xc8703f, 0xffb020] },
  afrika: { area: 'afrika', name: 'Afrika', ground: 0xdcc97a, path: 0xc9a66b, edge: 0xeadbb0, sky: 0xffeec8, trees: ['ernyoakac', 'majomkenyerfa', 'palma'], small: ['dry', 'termite', 'rockR'], obst: [0x8a5a32, 0xc9a06a, 0x4cc38a] },
};
const ORDER = ['kert', 'to', 'tanya', 'ausztralia', 'afrika'];
// Melyik kertrészek kerülnek a pályára: a kert mindig, a többi akkor, ha már lakik ott valaki a gyerek kertjében
export function biomesFor(friendIds = null) {
  if (!friendIds) return ORDER.slice();
  const have = new Set(friendIds.map(id => friendById(id)?.area || null));
  return ORDER.filter(b => b === 'kert' || have.has(BIOMES[b].area));
}
// Egy kertrész lakói a pályán: a gyerek kertjéből (ha nincs lista, mindenki), akinek van 3D-s alakja
export function animalsFor(biome, friendIds = null) {
  const area = BIOMES[biome].area;
  return FRIENDS.filter(f => (f.area || null) === area && CHARACTER_KINDS.includes(f.id) && (!friendIds || friendIds.includes(f.id))).map(f => f.id);
}

// ---------- hálók: színezett csúcsú alapformák, darabonként egy összeolvasztott hálóba ----------
const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const PROP = {
  tree: () => [part(cyl(0.18, 0.26, 1.6, 8), 0x8a5a32, [0, 0.8, 0]), part(sph(1.1), 0x5fbf5a, [0, 2.1, 0]), part(sph(0.8), 0x7fd36b, [0.5, 2.6, 0.2]), part(sph(0.7), 0x4fae4a, [-0.5, 2.4, -0.2])],
  bush: () => [part(sph(0.6), 0x5fbf5a, [0, 0.4, 0]), part(sph(0.45), 0x7fd36b, [0.45, 0.35, 0.1]), part(sph(0.42), 0x4fae4a, [-0.4, 0.32, -0.1]), part(sph(0.12, 6, 4), 0xff8fc8, [0.2, 0.85, 0.3]), part(sph(0.12, 6, 4), 0xffe14d, [-0.3, 0.7, 0.35])],
  bushDry: () => [part(sph(0.55), 0x9caa52, [0, 0.35, 0]), part(sph(0.4), 0xb8b862, [0.4, 0.3, 0.1])],
  grass: () => [0, 1, 2, 3, 4].map(i => part(new THREE.ConeGeometry(0.06, 0.5, 4), i % 2 ? 0x5fbf5a : 0x7fd36b, [Math.cos(i * 1.3) * 0.18, 0.25, Math.sin(i * 1.3) * 0.18], [Math.cos(i) * 0.25, 0, Math.sin(i) * 0.25])),
  dry: () => [0, 1, 2, 3, 4].map(i => part(new THREE.ConeGeometry(0.06, 0.6, 4), i % 2 ? 0xd9b45a : 0xc9a24a, [Math.cos(i * 1.3) * 0.2, 0.3, Math.sin(i * 1.3) * 0.2], [Math.cos(i) * 0.3, 0, Math.sin(i) * 0.3])),
  reeds: () => [0, 1, 2, 3].flatMap(i => [part(cyl(0.03, 0.04, 1.3, 5), 0x4fae4a, [i * 0.18 - 0.27, 0.65, (i % 2) * 0.15]), part(cyl(0.07, 0.07, 0.3, 6), 0x8a5a32, [i * 0.18 - 0.27, 1.25, (i % 2) * 0.15])]),
  pond: () => [part(new THREE.CircleGeometry(2.2, 20).rotateX(-Math.PI / 2), 0x6cc3f0, [0, 0.03, 0], [0, 0, 0], [1.3, 1, 0.8]), part(new THREE.CircleGeometry(0.35, 10).rotateX(-Math.PI / 2), 0x4fae4a, [0.8, 0.05, 0.3]), part(new THREE.CircleGeometry(0.3, 10).rotateX(-Math.PI / 2), 0x4fae4a, [-0.9, 0.05, -0.4]), part(sph(0.1, 6, 4), 0xff8fc8, [0.85, 0.1, 0.3])],
  hay: () => [part(cyl(0.6, 0.6, 1.1, 14), 0xf0c85a, [0, 0.6, 0], [0, 0, Math.PI / 2]), part(cyl(0.62, 0.62, 0.08, 14), 0xd9a83a, [0, 0.6, 0], [0, 0, Math.PI / 2])],
  rockR: () => [part(new THREE.DodecahedronGeometry(0.7), 0xc8703f, [0, 0.35, 0], [0.3, 0.5, 0], [1.2, 0.7, 1]), part(new THREE.DodecahedronGeometry(0.4), 0xb5653a, [0.7, 0.2, 0.2])],
  termite: () => [part(new THREE.ConeGeometry(0.7, 2.2, 8), 0xc9a06a, [0, 1.1, 0]), part(new THREE.ConeGeometry(0.35, 1.2, 7), 0xb88f5a, [0.5, 0.6, 0.2])],
  barn: () => [part(new THREE.BoxGeometry(4, 3, 3.4), 0xd9493a, [0, 1.5, 0]), part(new THREE.CylinderGeometry(0.01, 2.6, 1.8, 4, 1), 0x6b3a2a, [0, 3.9, 0], [0, Math.PI / 4, 0], [1.1, 1, 0.95]), part(new THREE.BoxGeometry(1.4, 1.8, 0.1), 0xffffff, [0, 0.9, 1.72])],
  fence: () => [part(new THREE.BoxGeometry(0.14, 0.9, 0.14), 0xffffff, [0, 0.45, -1.9]), part(new THREE.BoxGeometry(0.14, 0.9, 0.14), 0xffffff, [0, 0.45, 0]), part(new THREE.BoxGeometry(0.08, 0.12, 4), 0xf3e2bf, [0, 0.7, -0.95]), part(new THREE.BoxGeometry(0.08, 0.12, 4), 0xf3e2bf, [0, 0.38, -0.95])],
};
const FLOWERS = ['tulipan', 'narcisz', 'pipacs', 'napraforgo', 'ibolya'];
const baseCache = new Map();
// egy díszlet-elem alapformája (talp y = 0, nem indexelt, színezett csúcsokkal); a fák és virágok a kert saját modelljei
function propGeo(id) {
  if (baseCache.has(id)) return baseCache.get(id);
  let g = null;
  if (PROP[id]) g = merge(PROP[id]());
  else if (FLOWERS.includes(id)) g = buildGardenFlower(id);
  else g = buildFloraGeo(id) || merge(PROP.tree());
  if (g.index) g = g.toNonIndexed();
  baseCache.set(id, g); return g;
}
// darabok összeolvasztása: [geo, mátrix] párok → egy háló (a színeket megtartja)
const N3 = new THREE.Matrix3(), V = new THREE.Vector3();
function bake(items) {
  let n = 0; for (const [g] of items) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colA = new Float32Array(n * 3);
  let o = 0;
  for (const [g, m] of items) {
    const p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color; N3.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++, o += 3) {
      V.fromBufferAttribute(p, i).applyMatrix4(m); pos[o] = V.x; pos[o + 1] = V.y; pos[o + 2] = V.z;
      V.fromBufferAttribute(q, i).applyMatrix3(N3).normalize(); nor[o] = V.x; nor[o + 1] = V.y; nor[o + 2] = V.z;
      if (c) { colA[o] = c.getX(i); colA[o + 1] = c.getY(i); colA[o + 2] = c.getZ(i); } else colA[o] = colA[o + 1] = colA[o + 2] = 1;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  return out;
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
const place = (x, y, z, yaw, sc = 1) => M4.compose(P3.set(x, y, z), Q.setFromEuler(E.set(0, yaw, 0)), S3.set(sc, sc, sc)).clone();

// Akadályok: jump (alacsony, át kell ugrani), block (magas, ki kell térni), duck (ív a pálya fölött, le kell bukni)
function obstacleGeo(kind, biome, wide) {
  const [c1, c2, c3] = BIOMES[biome].obst;
  if (kind === 'jump') {
    const len = wide ? LANE * 3 + 0.6 : 1.3;
    if (biome === 'tanya') return merge([part(cyl(0.42, 0.42, len, 14), c1, [0, 0.42, 0], [0, 0, Math.PI / 2]), part(cyl(0.44, 0.44, 0.06, 14), 0xd9a83a, [len / 2 - 0.05, 0.42, 0], [0, 0, Math.PI / 2]), part(cyl(0.44, 0.44, 0.06, 14), 0xd9a83a, [0.05 - len / 2, 0.42, 0], [0, 0, Math.PI / 2])]);
    return merge([part(cyl(0.3, 0.3, len, 12), c1, [0, 0.3, 0], [0, 0, Math.PI / 2]), part(cyl(0.31, 0.31, 0.05, 12), 0xe8c79a, [len / 2, 0.3, 0], [0, 0, Math.PI / 2]), part(cyl(0.31, 0.31, 0.05, 12), 0xe8c79a, [-len / 2, 0.3, 0], [0, 0, Math.PI / 2]), part(sph(0.12, 6, 4), 0x5fbf5a, [0.2, 0.62, 0])]);
  }
  if (kind === 'block') {
    if (biome === 'kert' || biome === 'to') return merge([part(sph(0.75), c2, [0, 0.7, 0], [0, 0, 0], [1, 1.2, 1]), part(sph(0.5), c2, [0.3, 1.5, 0.1]), part(sph(0.13, 6, 4), 0xff8fc8, [-0.3, 1.2, 0.6]), part(sph(0.13, 6, 4), 0xffe14d, [0.35, 0.9, 0.6])]);
    if (biome === 'tanya') return merge([part(new THREE.BoxGeometry(1.2, 1.6, 0.9), c2, [0, 0.8, 0]), part(new THREE.BoxGeometry(1.25, 0.12, 0.95), 0xffffff, [0, 1.2, 0]), part(new THREE.BoxGeometry(1.25, 0.12, 0.95), 0xffffff, [0, 0.4, 0])]);
    if (biome === 'afrika') return merge([part(new THREE.ConeGeometry(0.75, 2.1, 9), c2, [0, 1.05, 0]), part(new THREE.ConeGeometry(0.4, 1.2, 7), 0xb88f5a, [0.45, 0.6, 0.2])]);
    return merge([part(new THREE.DodecahedronGeometry(0.85), c2, [0, 0.75, 0], [0.2, 0.4, 0], [1, 1.1, 0.9])]);
  }
  // ív: két oszlop a pálya két szélén, fölötte gerenda; alatta lebukva lehet átjutni
  const w = LANE * 3 + 1.0, bands = [0xff5d8f, 0xffb020, 0xffe14d, 0x4cc38a, 0x4aa8ff];
  return merge([
    part(cyl(0.16, 0.18, 2.4, 8), 0xffffff, [-w / 2, 1.2, 0]), part(cyl(0.16, 0.18, 2.4, 8), 0xffffff, [w / 2, 1.2, 0]),
    part(new THREE.BoxGeometry(w, 0.32, 0.3), c3, [0, 1.42, 0]),
    ...bands.map((c, i) => part(new THREE.BoxGeometry(w * 0.96, 0.06, 0.32), c, [0, 1.62 + i * 0.06, 0])),
    part(sph(0.22, 8, 6), 0xffe14d, [-w / 2, 2.45, 0]), part(sph(0.22, 8, 6), 0xffe14d, [w / 2, 2.45, 0]),
  ]);
}

export function run(container, ctx = {}) {
  container.innerHTML = `<div class="race runner"><canvas class="race-gl"></canvas>
    <div class="rn-hud"><span class="rn-lives"></span><span class="rn-dist"></span><span class="rn-stars">${icon('ui-star')}<b>0</b></span></div>
    <div class="rn-hint" hidden></div><div class="race-center"></div></div>`;
  const root = container.querySelector('.runner'), canvas = root.querySelector('.race-gl');
  const centerEl = root.querySelector('.race-center'), hintEl = root.querySelector('.rn-hint');
  const livesEl = root.querySelector('.rn-lives'), distEl = root.querySelector('.rn-dist'), starsEl = root.querySelector('.rn-stars b');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const quality = createQuality(renderer, { max: 2 });
  const scene = new THREE.Scene();
  const sky = new THREE.Color(BIOMES.kert.sky);
  scene.background = sky; scene.fog = new THREE.Fog(sky, 28, 105);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 220);
  const { sun } = addLights(scene, { ground: 0xcfe8b8, sunAt: [6, 12, 4] });
  const vmat = lookMat({ vertexColors: true });

  const friendIds = Array.isArray(ctx.friends) ? ctx.friends : null;
  const bios = biomesFor(friendIds);
  const biomeAt = s => bios[Math.floor(Math.max(0, s) / BIOME_LEN) % bios.length];
  const tmpC = new THREE.Color(), tmpD = new THREE.Color();
  // a két kertrész határán 30 méteren át olvad egymásba a szín
  function blendColor(s, key, out) {
    const i = Math.floor(Math.max(0, s) / BIOME_LEN), f = Math.max(0, s) / BIOME_LEN - i, a = bios[i % bios.length], b = bios[(i + 1) % bios.length];
    out.setHex(BIOMES[a][key]); const k = (f * BIOME_LEN - (BIOME_LEN - 30)) / 30;
    if (k > 0 && a !== b) out.lerp(tmpD.setHex(BIOMES[b][key]), Math.min(1, k));
    return out;
  }

  // ---------- pályadarabok: talaj + ösvény + díszlet, darabonként két háló ----------
  const chunks = new Map();
  const COLS = [[-48, 'ground', -1.2], [-10, 'ground', 0], [-3.4, 'edge', 0.02], [-3.0, 'path', 0.03], [3.0, 'path', 0.03], [3.4, 'edge', 0.02], [10, 'ground', 0], [48, 'ground', -1.2]];
  function buildChunk(i) {
    const s0 = i * CH, rows = CH / 2 + 1, nc = COLS.length, pos = [], colA = [], nor = [], idx = [];
    for (let r = 0; r < rows; r++) {
      const s = s0 + r * 2;
      for (const [off, key, dy] of COLS) {
        const p = at(s, off); pos.push(p.x, p.y + dy, p.z); nor.push(0, 1, 0);
        blendColor(s, key, tmpC); if (Math.abs(off) > 20) tmpC.multiplyScalar(0.93); colA.push(tmpC.r, tmpC.g, tmpC.b);
      }
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c, b = a + 1, d = a + nc, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3)); g.setIndex(idx);
    const ground = new THREE.Mesh(g, vmat); scene.add(ground);
    // díszlet: a darab saját magjából, így ugyanaz a darab mindig ugyanúgy néz ki
    const R = makeRng(seed * 31 + i * 7919), items = [];
    const B = BIOMES[biomeAt(s0 + CH / 2)];
    for (let k = 0; k < 4; k++) { const s = s0 + R() * CH, side = R() < 0.5 ? -1 : 1, off = side * (8 + R() * 16), p = at(s, off); items.push([propGeo(R.pick(B.trees)), place(p.x, p.y + (Math.abs(off) > 20 ? -0.6 : 0), p.z, R() * 6.28, 1 + R() * 0.4)]); }
    for (let k = 0; k < 12; k++) { const s = s0 + R() * CH, side = R() < 0.5 ? -1 : 1, off = side * (6.2 + R() * 12), p = at(s, off); items.push([propGeo(R.pick(B.small)), place(p.x, p.y, p.z, R() * 6.28, 0.8 + R() * 0.5)]); }
    if (B.fence) for (let s = s0; s < s0 + CH; s += 4) for (const side of [-1, 1]) { const p = at(s, side * 3.9); items.push([propGeo('fence'), place(p.x, p.y, p.z, p.yaw)]); }
    if (B.fence && R() < 0.35) { const s = s0 + R() * CH, side = R() < 0.5 ? -1 : 1, p = at(s, side * 17); items.push([propGeo('barn'), place(p.x, p.y, p.z, p.yaw + (side > 0 ? -1.2 : 1.2))]); }
    const props = new THREE.Mesh(bake(items), vmat); scene.add(props);
    chunks.set(i, { ground, props });
  }
  function dropChunk(i) { const c = chunks.get(i); if (!c) return; for (const m of [c.ground, c.props]) { scene.remove(m); m.geometry.dispose(); } chunks.delete(i); }

  // ---------- akadályok, csillagok, aranyalma ----------
  const obsGeo = new Map();
  const getObsGeo = (kind, biome, wide) => { const k = kind + biome + (wide ? 'w' : ''); if (!obsGeo.has(k)) obsGeo.set(k, obstacleGeo(kind, biome, wide)); return obsGeo.get(k); };
  const obstacles = [];
  function addObstacle(s, kind, lane, wide = false) {
    const biome = biomeAt(s), mesh = new THREE.Mesh(getObsGeo(kind, biome, wide || kind === 'duck'), vmat);
    const o = { s, kind, lane: kind === 'duck' || wide ? null : lane, mesh, hit: false, tip: 0, lesson: false };
    const p = at(s, o.lane == null ? 0 : o.lane * LANE); mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = p.yaw;
    scene.add(mesh); obstacles.push(o); return o;
  }
  const starGeo = new THREE.OctahedronGeometry(0.32, 0); starGeo.scale(1, 1.2, 0.45);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const starMesh = new THREE.InstancedMesh(starGeo, starMat, 120); starMesh.frustumCulled = false; starMesh.count = 0; scene.add(starMesh);
  const stars = [];                                       // { s, lane, y, taken }
  const apple = new THREE.Mesh(merge([part(sph(0.4, 14, 10), 0xffcf3f, [0, 0, 0]), part(cyl(0.04, 0.04, 0.25, 6), 0x6b4226, [0, 0.42, 0]), part(sph(0.16, 8, 6), 0x4cc38a, [0.15, 0.45, 0], [0, 0, 0.6], [1.4, 0.5, 0.8]), part(sph(0.1, 6, 4), 0xffffff, [-0.15, 0.15, 0.3])]), lookMat({ vertexColors: true, emissive: 0x664400 }));
  apple.visible = false; scene.add(apple);
  let appleAt = null;                                     // { s, lane, taken }
  const gate = new THREE.Mesh(merge([
    part(cyl(0.22, 0.22, 5, 10), 0xffd24d, [-LANE * 1.5 - 1.2, 2.5, 0]), part(cyl(0.22, 0.22, 5, 10), 0xffd24d, [LANE * 1.5 + 1.2, 2.5, 0]),
    part(new THREE.BoxGeometry(LANE * 3 + 2.6, 0.9, 0.15), 0xff5d8f, [0, 4.6, 0]),
    ...Array.from({ length: 8 }, (_, i) => part(new THREE.BoxGeometry(0.75, 0.02, 0.75), i % 2 ? 0x3b2a63 : 0xffffff, [-2.6 + i * 0.75, 0.05, 0])),
  ]), vmat);
  gate.visible = false; scene.add(gate);

  // ---------- az állatok az út szélén ----------
  const crowd = createCharacterBatch(scene);
  const npcs = [];                                        // { id, g, s, side, cheered }
  let nextNpc = 18;
  function spawnNpc(s) {
    const list = animalsFor(biomeAt(s), friendIds); if (!list.length) return;
    const id = list[Math.floor(rnd() * list.length)], side = npcs.length % 2 ? 1 : -1, off = side * (4.6 + rnd() * 1.0);
    const g = makeCharacter(id); const p = at(s, off);
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw + Math.PI - side * 0.5;
    scene.add(g); crowd.add(g); npcs.push({ id, g, s, side, cheered: false, base: p.y, t0: rnd() * 6 });
  }

  // ---------- a gyerek unikornisa (ugyanaz, mint a versenyen) ----------
  const me = makeCharacter('unicorn', ctx.avatar || {});
  scene.add(me); crowd.add(me);
  const trail = createTrail(scene, ctx.avatar?.trail, { calm });

  // ---------- állapot ----------
  let seed = 1, rnd = Math.random;
  const rec = ctx.runner || null;
  let learned = !!rec?.learned;                          // a mozdulatokat egyszer kell megtanulni (a profil megjegyzi)
  const S = { phase: 'ready', t: 0, s: 0, v: 7, lane: 0, x: 0, y: 0, vy: 0, grounded: true, duck: 0, lives: LIVES, starsRun: 0, inv: 0, slow: 0,
    tscale: 1, learn: null, lesson: 0, nextGen: 30, nextApple: 300, gateS: null, ended: null, endT: 0, best: rec?.best || 0, recordSaid: false, hoofT: 0, hits: 0, readyT: 1.2, ending: false };
  const LESSONS = ['jump', 'jump', 'lane', 'lane', 'duck', 'duck'];
  const LESSON_SAY = {
    jump: 'Koppints, és az unikornisod átugorja a farönköt!',
    lane: 'Húzd az ujjad oldalra, és az unikornisod kikerüli!',
    duck: 'Húzd az ujjad lefelé, és az unikornisod lebukik az ív alatt!',
  };
  const HINT_ICON = { jump: 'ui-jump', lane: 'ui-swipe', duck: 'ui-duck' };
  function reset() {
    for (const o of obstacles) { scene.remove(o.mesh); } obstacles.length = 0; stars.length = 0; appleAt = null; apple.visible = false; gate.visible = false;
    for (const n of npcs) { crowd.remove(n.g); scene.remove(n.g); } npcs.length = 0;
    for (const i of [...chunks.keys()]) dropChunk(i);
    seed = Math.floor(Math.random() * 1e9); rnd = makeRng(seed);
    Object.assign(S, { phase: 'ready', t: 0, s: 0, v: 7, lane: 0, x: 0, y: 0, vy: 0, grounded: true, duck: 0, lives: LIVES, starsRun: 0, inv: 0, slow: 0, tscale: 1,
      learn: learned ? null : { i: 0, cur: null, told: {} }, nextGen: learned ? 30 : 1e9, nextApple: 300, gateS: null, ended: null, endT: 0, recordSaid: false, hits: 0, readyT: 1.2, ending: false });
    S.best = rec?.best || S.best || 0;
    nextNpc = 18; centerEl.innerHTML = ''; hint(null); me.visible = true; me.scale.set(1, 1, 1);
    hud();
  }

  // ---------- pályaépítés: minta a nehézség szerint ----------
  function addStarLine(s, lane, n = 5) { for (let k = 0; k < n; k++) stars.push({ s: s + k * 2, lane, y: 0.9, taken: false }); }
  function addStarArc(s, lane) { for (let k = -2; k <= 2; k++) stars.push({ s: s + k * 1.4, lane, y: 1.1 + (1 - (k * k) / 4) * 1.3, taken: false }); }
  function generate(upto) {
    while (S.nextGen < upto && (S.gateS == null || S.nextGen < S.gateS - 18)) {
      const s = S.nextGen, L = level(s), r = rnd(), lane = Math.floor(rnd() * 3) - 1;
      if (r < 0.34) {                                        // ugrás: egy sávban (fölötte csillagív) vagy az egész pályán
        if (L > 0.15 && rnd() < 0.35) { addObstacle(s, 'jump', 0, true); addStarArc(s, lane); }
        else { addObstacle(s, 'jump', lane); addStarArc(s, lane); }
      } else if (r < 0.68) {                                 // kitérés: egy vagy (később) két sáv zárva, a szabadban csillagsor
        addObstacle(s, 'block', lane);
        let free = [-1, 0, 1].filter(l => l !== lane);
        if (L > 0.3 && rnd() < 0.45) { const other = free[Math.floor(rnd() * 2)]; addObstacle(s, 'block', other); free = free.filter(l => l !== other); }
        addStarLine(s - 4, free[Math.floor(rnd() * free.length)], 4);
      } else {                                               // lebukás: ív az egész pálya fölött
        addObstacle(s, 'duck', 0); if (rnd() < 0.6) addStarLine(s - 2, lane, 3);
      }
      // páros (nehezebb szakaszon): rövid szünet után még egy akadály
      if (L > 0.35 && rnd() < 0.35 * L + 0.05) { const s2 = s + 9 + rnd() * 3; addObstacle(s2, rnd() < 0.5 ? 'jump' : 'block', Math.floor(rnd() * 3) - 1); S.nextGen = s2; }
      if (s > S.nextApple) { appleAt = { s: s + 9, lane: Math.floor(rnd() * 3) - 1, taken: false }; S.nextApple = s + 380 + rnd() * 120; }
      S.nextGen += gapAt(S.nextGen, rnd());
    }
  }
  // bevezető: a következő lecke akadálya a gyerek előtt (a kitérésnél abban a sávban, ahol épp fut)
  function nextLesson() {
    const L = S.learn, kind = LESSONS[L.i];
    if (!kind) { finishLearning(); return; }
    const s = S.s + 24, o = addObstacle(s, kind === 'lane' ? 'block' : kind, kind === 'lane' ? S.lane : 0, kind === 'jump');
    o.lesson = kind; L.cur = o;
    if (kind === 'lane') addStarLine(s - 3, S.lane === 0 ? 1 : 0, 3); else addStarLine(s + 4, 0, 3);
    if (!L.told[kind]) { L.told[kind] = true; say((L.i === 0 ? 'Szivárványösvény! ' : '') + LESSON_SAY[kind], { remember: false }); }
  }
  function finishLearning() {
    S.learn = null; S.nextGen = S.s + 28; hint(null);
    if (!learned) { learned = true; ctx.runnerLearned?.(); }
    say('Ügyes vagy! Most már mindent tudsz. Fussunk, ameddig csak bírunk!', { remember: false });
    play('yay');
  }
  // a lecke akadálya előtt megáll az idő, amíg a mozdulat meg nem történik
  function lessonOk(o) { return o.lesson === 'jump' ? !S.grounded : o.lesson === 'lane' ? S.lane !== o.lane : S.duck > 0; }   // a mozdulat pillanatában elenged
  const TRIGGER = { jump: 2.4, lane: 3.4, duck: 2.6 };

  // ---------- mozdulatok ----------
  function jump() {
    if (S.phase !== 'run') return;
    if (S.grounded) { S.vy = JUMP; S.grounded = false; S.duck = 0; play('boing'); }
  }
  function lane(d) { if (S.phase !== 'run') return; const l = Math.max(-1, Math.min(1, S.lane + d)); if (l !== S.lane) { S.lane = l; play('step'); } }
  function duck() {
    if (S.phase !== 'run') return;
    if (!S.grounded) S.vy = Math.min(S.vy, -14);         // levegőből gyorsan le
    S.duck = DUCK_T; play('thud');
  }
  // húzás és koppintás: oldalra = kitérés, lefelé = lebukás, felfelé vagy koppintás = ugrás
  const touches = new Map();
  const SW = 32;
  root.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; touches.set(e.pointerId, { x: e.clientX, y: e.clientY, done: false }); });
  root.addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId); if (!t || t.done) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.abs(dx) > SW && Math.abs(dx) > Math.abs(dy)) { t.done = true; lane(dx > 0 ? 1 : -1); }
    else if (dy > SW && dy > Math.abs(dx)) { t.done = true; duck(); }
    else if (dy < -SW && -dy > Math.abs(dx)) { t.done = true; jump(); }
  });
  const up = e => { const t = touches.get(e.pointerId); touches.delete(e.pointerId); if (t && !t.done && e.type === 'pointerup') jump(); };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  const key = e => {
    const k = { Space: jump, ArrowUp: jump, ArrowDown: duck, ArrowLeft: () => lane(-1), ArrowRight: () => lane(1) }[e.code];
    if (k) { e.preventDefault(); k(); }
  };
  window.addEventListener('keydown', key);

  // ---------- kijelző ----------
  let shownLives = -1, shownDist = -1, shownStars = -1;
  function hud() {
    if (S.lives !== shownLives) { shownLives = S.lives; livesEl.innerHTML = icon('g-sparkhorn').repeat(Math.max(0, S.lives)); }
    const d = S.phase === 'end' ? S.endM : Math.floor(S.s); if (d !== shownDist) { shownDist = d; distEl.innerHTML = `${d} m${S.best > 0 ? ` <small>${icon('ui-trophy')}${S.best}</small>` : ''}`; }
    if (S.starsRun !== shownStars) { shownStars = S.starsRun; starsEl.textContent = String(S.starsRun); }
  }
  let hintNow = '';
  function hint(kind) {
    if ((kind || '') === hintNow) return; hintNow = kind || '';
    if (!kind) { hintEl.hidden = true; return; }
    hintEl.hidden = false; hintEl.className = 'rn-hint ' + kind; hintEl.innerHTML = icon(HINT_ICON[kind]);
  }
  function floatText(html) { const d = document.createElement('div'); d.className = 'rn-pop'; d.innerHTML = html; root.appendChild(d); setTimeout(() => d.remove(), 1400); }

  // ---------- ütközés és gyűjtés ----------
  function hit(o) {
    o.hit = true; o.tip = 1;
    if (S.learn) { S.inv = 0.6; play('bump'); return; }  // a bevezetőben nem fogy élet
    if (S.inv > 0) return;
    S.lives--; S.hits++; S.inv = 1.6; S.slow = 0.6; play('bump');
    hud();
    if (S.lives <= 0) { end('out'); return; }
    if (S.hits === 1) say('Hoppá! Semmi baj, fussunk tovább!', { remember: false });
  }
  function gainLife(why) {
    if (S.lives < LIVES_MAX) { S.lives++; hud(); }
    play('magic'); floatText(icon('g-sparkhorn') + '+1');
    say(why === 'apple' ? 'Aranyalma! Kaptál egy életet!' : 'Száz csillag! Kaptál egy életet!', { remember: false });
  }
  function collide() {
    const ln = Math.abs(S.x - S.lane * LANE) < 0.8 ? S.lane : Math.round(S.x / LANE);
    for (const o of obstacles) {
      if (o.hit || Math.abs(o.s - S.s) > 0.55) continue;
      if (o.lane != null && o.lane !== ln) continue;
      const bad = o.kind === 'jump' ? S.y < 0.62 : o.kind === 'block' ? true : !(S.duck > 0 && S.y < 0.3);
      if (bad) hit(o);
    }
    for (const st of stars) {
      if (st.taken || Math.abs(st.s - S.s) > 0.8 || st.lane !== ln || Math.abs(st.y - (S.y + (S.duck > 0 ? 0.5 : 1.0))) > 1.1) continue;
      st.taken = true; S.starsRun++;
      ding(1318 + (S.starsRun % 5) * 120, { dur: 0.12, vol: 0.28 });
      if (S.starsRun % STARS_FOR_LIFE === 0) gainLife('stars');
    }
    if (appleAt && !appleAt.taken && Math.abs(appleAt.s - S.s) < 0.9 && appleAt.lane === ln && S.y < 1.6) { appleAt.taken = true; apple.visible = false; gainLife('apple'); }
  }

  // ---------- futás vége ----------
  function end(why) {
    if (S.phase === 'end') return;
    S.phase = 'end'; S.ended = why; S.endT = 0; hint(null);
    const m = Math.floor(S.s); S.endM = m;
    const r = ctx.runnerDone ? ctx.runnerDone(m) : { best: S.best, record: m > S.best };
    const record = r.record && m > 0, old = r.best;
    if (m > S.best) S.best = m;
    play(why === 'goal' ? 'cheer' : 'yay');
    const starTxt = S.starsRun ? ` és ${S.starsRun} csillagot gyűjtöttél` : '';
    const msg = why === 'goal' ? `Célba értél! ${m} métert futottál${starTxt}!` : `Hű! ${m} métert futottál${starTxt}!`;
    const tail = record ? (old > 0 ? ' Ez az eddigi legmesszebb!' : '') : old > 0 ? ` A rekordod ${old} méter.` : '';
    centerEl.innerHTML = `<div class="race-card"><div class="big">${record && old > 0 ? icon('ui-trophy') : icon('g-sparkhorn') + icon('ui-heart')}</div><h2>${m} m</h2>
      <p>${icon('ui-star')} ${S.starsRun}${old > 0 ? ` · ${icon('ui-trophy')} ${Math.max(old, m)} m` : ''}</p><button class="giant again">${icon('ui-retry')} Még egyszer</button></div>`;
    say(msg + tail, { remember: false });
    ctx.gift?.();
    if (record && old > 0) ctx.heart?.();
    else if (why === 'goal') ctx.heart?.();
    centerEl.querySelector('.again')?.addEventListener('click', () => { reset(); });
  }

  // ---------- léptetés ----------
  function step(dtReal) {
    S.t += dtReal;
    if (S.phase === 'ready') {
      S.readyT -= dtReal;
      if (S.readyT <= 0) {
        S.phase = 'run'; play('go');
        if (S.learn) nextLesson(); else say('Szivárványösvény! Fussunk, ameddig csak bírunk!', { remember: false });
      }
    }
    // a lecke előtt lelassul az idő (a mozdulat után azonnal visszaáll)
    let want = 1;
    const L = S.learn;
    if (S.phase === 'run' && L?.cur) {
      const o = L.cur, d = o.s - S.s;
      if (d < TRIGGER[o.lesson] && d > -0.5 && !lessonOk(o) && !o.hit) { want = 0.05; hint(o.lesson); } else hint(null);
      if (d < -3) { L.cur = null; L.i++; L.wait = 0.8; }
    }
    if (S.phase === 'run' && L && !L.cur) { L.wait = (L.wait ?? 0.6) - dtReal; if (L.wait <= 0) { L.wait = null; nextLesson(); } }
    S.tscale += (want - S.tscale) * Math.min(1, dtReal * (want < 1 ? 14 : 6));
    const dt = dtReal * S.tscale;

    if (S.phase === 'run' || (S.phase === 'end' && S.endT < 1.2)) {
      const target = S.phase === 'end' ? 0 : speedAt(S.s) * (S.slow > 0 ? 0.55 : 1);
      S.v += (target - S.v) * Math.min(1, dt * (S.phase === 'end' ? 2.5 : 3));
      S.s += S.v * dt;
      S.x += (S.lane * LANE - S.x) * Math.min(1, dt * 14);
      if (!S.grounded) { S.vy += GRAV * dt; S.y += S.vy * dt; if (S.y <= 0) { S.y = 0; S.vy = 0; S.grounded = true; } }
      if (S.duck > 0) S.duck -= dt;
      if (S.inv > 0) S.inv -= dt; if (S.slow > 0) S.slow -= dt;
      if (S.phase === 'run') {
        collide();
        if (S.grounded && S.duck <= 0 && (S.hoofT -= dt) <= 0) { S.hoofT = 0.26; play('step'); }
        if (!S.learn) generate(S.s + CH * AHEAD);
        if (!S.recordSaid && S.best >= 50 && S.s > S.best) { S.recordSaid = true; play('yay'); floatText(icon('ui-trophy')); say('Új rekord! Ilyen messzire még sosem jutottál!', { remember: false }); }
        if (S.gateS != null && S.s >= S.gateS) end('goal');
      }
    }
    if (S.phase === 'end') S.endT += dtReal;

    // pályadarabok és lakók a kamera körül
    const ci = Math.floor(S.s / CH);
    for (let i = ci - BEHIND; i <= ci + AHEAD; i++) if (i >= -1 && !chunks.has(i)) buildChunk(i);
    for (const i of [...chunks.keys()]) if (i < ci - BEHIND || i > ci + AHEAD) dropChunk(i);
    while (nextNpc < S.s + CH * 2) { spawnNpc(nextNpc); nextNpc += 22 + rnd() * 16; }
    for (let k = npcs.length - 1; k >= 0; k--) {
      const n = npcs[k];
      if (n.s < S.s - 10) { crowd.remove(n.g); scene.remove(n.g); npcs.splice(k, 1); continue; }
      const near = n.s - S.s < 14 && n.s - S.s > -4;
      if (near && !n.cheered) { n.cheered = true; if (rnd() < 0.5) animalVoice(n.id, { happy: true }); }
      animateCharacter(n.g, S.t + n.t0, 0, near);
      n.g.position.y = n.base + (near ? Math.abs(Math.sin((S.t + n.t0) * 7)) * 0.35 : 0);
    }
    for (let k = obstacles.length - 1; k >= 0; k--) {
      const o = obstacles[k];
      if (o.s < S.s - 8) { scene.remove(o.mesh); obstacles.splice(k, 1); continue; }
      if (o.tip > 0) { o.tip = Math.max(0, o.tip - dtReal * 1.5); o.mesh.rotation.x = -0.5 * Math.sin(o.tip * Math.PI); }
    }
    for (let k = stars.length - 1; k >= 0; k--) if (stars[k].s < S.s - 6 || stars[k].taken) stars.splice(k, 1);
    hud();
    pose(dtReal);
  }

  // ---------- megjelenítés ----------
  const camPos = new THREE.Vector3(0, 4, 8), camLook = new THREE.Vector3(), tmpM = new THREE.Object3D();
  function pose(dt) {
    const p = at(S.s, S.x);
    me.position.set(p.x, p.y + S.y, p.z); me.rotation.order = 'YXZ'; me.rotation.y = p.yaw;
    const ducking = S.duck > 0 && S.grounded;
    const sy = S.phase === 'end' ? 1 : ducking ? 0.55 : 1;
    me.scale.y += (sy - me.scale.y) * Math.min(1, dt * 18);
    me.rotation.x = !S.grounded ? -0.2 : ducking ? 0.15 : 0;
    me.visible = S.inv > 0 && !S.learn ? Math.floor(S.inv * 12) % 2 === 0 : true;
    const running = S.phase === 'run' || (S.phase === 'end' && S.v > 0.5);
    animateRunner(me, S.t, running ? Math.min(1, S.v / 9) : 0, !S.grounded);
    if (S.phase === 'end' && S.endT > 1.2) me.position.y += Math.abs(Math.sin(S.endT * 5)) * 0.25;   // a végén ugrándozik örömében
    if (trail) { const now = performance.now(); const q = at(S.s - 0.8, S.x); trail.follow(q.x, q.y + S.y + 0.9, q.z, now); trail.step(now); }
    // kamera: mögötte és fölötte, a kanyarban finoman követi
    const c = at(S.s - 7.5, S.x * 0.45), l = at(S.s + 7, S.x * 0.3);
    const k = Math.min(1, dt * 6);
    camPos.lerp(P3.set(c.x, c.y + 3.6, c.z), camPos.y === 4 && camPos.z === 8 ? 1 : k);
    camLook.lerp(S3.set(l.x, l.y + 0.9, l.z), camLook.lengthSq() === 0 ? 1 : k);
    camera.position.copy(camPos); camera.lookAt(camLook);
    sun.position.set(p.x + 6, p.y + 12, p.z + 4); sun.target.position.set(p.x, p.y, p.z); sun.target.updateMatrixWorld();
    blendColor(S.s + 20, 'sky', sky); scene.fog.color.copy(sky);
    // csillagok: forognak és lebegnek
    let n = 0;
    for (const st of stars) {
      if (st.taken || st.s > S.s + 70 || n >= 120) continue;
      const q = at(st.s, st.lane * LANE);
      tmpM.position.set(q.x, q.y + st.y + Math.sin(S.t * 3 + st.s) * 0.08, q.z); tmpM.rotation.set(0, S.t * 3 + st.s, 0); tmpM.updateMatrix();
      starMesh.setMatrixAt(n++, tmpM.matrix);
    }
    starMesh.count = n; starMesh.instanceMatrix.needsUpdate = true;
    if (appleAt && !appleAt.taken && appleAt.s < S.s + 80 && appleAt.s > S.s - 4) {
      const q = at(appleAt.s, appleAt.lane * LANE); apple.visible = true; apple.position.set(q.x, q.y + 1.0 + Math.sin(S.t * 3) * 0.12, q.z); apple.rotation.y = S.t * 2;
    } else apple.visible = false;
    if (S.gateS != null) { const q = at(S.gateS); gate.visible = S.gateS - S.s < 110; gate.position.set(q.x, q.y, q.z); gate.rotation.y = q.yaw; }
  }

  function size() { const w = root.clientWidth || window.innerWidth, h = root.clientHeight || window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = h > w ? 72 : 60; camera.updateProjectionMatrix(); }
  size(); window.addEventListener('resize', size);
  const ro = 'ResizeObserver' in window ? new ResizeObserver(size) : null; ro?.observe(root);

  reset();
  let raf = 0, last = performance.now();
  const draw = () => { crowd.update(); renderer.render(scene, camera); };
  function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); quality.tick(); draw(); raf = requestAnimationFrame(frame); }
  if (!ctx.manual) raf = requestAnimationFrame(frame);       // tesztben (manual) a teszt lépteti

  // a játékidő vége előtt: célkapu jön (kb. 10 mp futásra), és ünnepléssel ér véget a futás
  container.__soon = () => { if (S.phase === 'run' || S.phase === 'ready') { S.gateS = Math.max(S.s + 60, S.s + S.v * 10); S.learn = null; hint(null); for (const o of obstacles) if (o.s > S.gateS - 12) { scene.remove(o.mesh); o.s = -1e9; } } };
  container.__busy = () => S.phase === 'run' || S.phase === 'ready';
  // teszteléshez: léptetés, állapot és mozdulatok (nem része a játéknak)
  container.__runner = { S, step, jump, lane, duck, obstacles, stars, chunks, npcs, bios, end, render: draw, canvas, info: () => renderer.info.render, me, apple: () => appleAt, addObstacle, generate };

  return () => {
    cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener('resize', size); window.removeEventListener('keydown', key);
    crowd.dispose(); trail?.dispose();
    for (const i of [...chunks.keys()]) dropChunk(i);
    for (const g of obsGeo.values()) g.dispose();
    scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); });
    starGeo.dispose(); starMat.dispose(); vmat.dispose(); apple.material.dispose();
    renderer.dispose(); renderer.forceContextLoss?.();
  };
}
