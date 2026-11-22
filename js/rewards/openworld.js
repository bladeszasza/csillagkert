// Szabad futkározás: végtelen, procedurálisan generált világ (dombok, fák, virágok, sziklák, rönkök, tócsák).
// A világ a játékos körül, darabokban (chunk) készül, így addig futhat, ameddig csak akar – csak a talajon.
// Irányítás: rövid koppintás = oda fut, és ott megáll; tartott ujj (vagy Pencil) = arra fut, amerre mutat.
// Ugrás: a nagy gomb, de a kis akadályokat (kő, rönk) magától is átugorja, és a tetejükre is felérhet.
// Barátok: némelyik csatlakozik és veled fut (legfeljebb négy, V alakban), némelyik csak integet.
// Varázsvilág (M7): a világban nevezetességek állnak (js/world-map.js). Egy kis fény és egy képes jelző mutatja, merre
// van a következő; amit a gyerek megtalált, azt a profilja megjegyzi (a világ magjával együtt, így a világa ugyanaz marad).
// Kalandok (M7/2): csillogó dolgok a fűben; a sarokban a képük és a megtelő pöttyök mutatják, mennyi kell még. Ha megvan
// mind, ajándék jár (opts.world.onAdventure), és jön a következő. A felszedés csak hang, Rozi a kaland elején és végén szól.
// Élőhelyek (M7/3): virágrét, tündérerdő, őszi erdő, kristálydombok, havas domb. Csak a színek, az ég, a levegőben szálló
// apróságok (pillangó, fény, levél, szikra, hó) és a táj hangjai változnak; a fák helye nem. A fa alá ugorva megrázódik a fa.
// Varázslények (M7/4): minden tájnak saját, félénk lénye van. Ha odarohan, elugrik; ha megáll és vár, a lény odajön, és
// barátok lesznek (opts.world.onMeet). A Varázskönyvben (jobb felső könyv) látszanak a barátok és a helyek.
import { icon } from '../icons.js';
import * as THREE from '../../vendor/three.module.js';
import { mat as lookMat, addLights, createQuality } from '../three/look.js';
import { makeCharacter, animateCharacter, animateRunner, createCharacterBatch, CHARACTER_KINDS } from '../three/characters.js';
import { say } from '../voice.js';
import { play, animalVoice } from '../sounds.js';
import { makeTerrain, guideGoal, LANDMARKS, landmarkById, WORLD_LINES, SITE_CLEAR, FIND_R, itemSpots, adventureAt, cleanAdventure, PICK_R, makeBiomes, mixHex, BIOMES,
  CREATURES, CREATURE_LINES, creatureById, creatureSpots, MEET_NEAR, SHY_R, WAIT_S } from '../world-map.js';
import { creatureGeo, disposeCreatureGeos } from './creatures3d.js';
import { createTrail } from '../three/trail.js';
import { calm as calmMotion } from '../motion.js';
import { buildLandmark } from './landmarks3d.js';
import { WORLD_STICKERS, stickerPicSvg, stickerSvg } from '../avatar-svg.js';
import { giftById } from '../gifts.js';
export { makeTerrain };

const CHUNK = 30, GEN_R = 2, KEEP_R = 3;
const WALK = 7.5, JUMP_V = 8, GRAV = -14;          // csúcsmagasság ≈ 2,3, légi idő ≈ 1,1 mp: bőven elég idő
const PR = 0.45;                                    // a játékos sugara
const GAP = 1.2;                                    // két akadály között mindig ennyi szabad hely marad (> 2·PR): nincs beszorulás
const FOG_NEAR = 26, FOG_FAR = 54;                  // a köd vége a biztosan legyártott távolságon belül: nem látszik a világ széle
const TAP = 0.28;                                   // ennél rövidebb érintés koppintásnak számít (mp)
const PAL_IN = 46, PAL_OUT = 56;                    // a barát figurája ennyin belül készül el / ennyin túl elmegy (ha nem csatlakozott)
const KINDS = CHARACTER_KINDS.filter(k => k !== 'unicorn');
const SLOTS = [[-1.9, 1.8], [1.9, 1.8], [-3.2, 3.5], [3.2, 3.5]];   // a csatlakozott barátok helye: oldalra, hátra
export const MAX_FOLLOWERS = SLOTS.length;

// a legrövidebb forgás a-ból b-be (−π..π): így senki nem pördül körbe
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };

// --- determinisztikus véletlen, zaj és terep (a világ magja alapján) ---
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A játékoshoz (px, pz) legközelebbi pont egy ütközőn: kör (fa, kő) vagy kapszula (rönk, a hossztengelye mentén)
export function separation(o, px, pz, out = {}) {
  let qx = o.x, qz = o.z;
  if (o.len) { const k = Math.max(-o.len, Math.min(o.len, (px - o.x) * o.ax + (pz - o.z) * o.az)); qx += o.ax * k; qz += o.az * k; }
  out.dx = px - qx; out.dz = pz - qz; out.d = Math.hypot(out.dx, out.dz); return out;
}

function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5); s.bezierCurveTo(-0.15, -0.35, -0.5, -0.1, -0.5, 0.15); s.bezierCurveTo(-0.5, 0.42, -0.22, 0.55, 0, 0.3);
  s.bezierCurveTo(0.22, 0.55, 0.5, 0.42, 0.5, 0.15); s.bezierCurveTo(0.5, -0.1, 0.15, -0.35, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 8 });
  g.center(); return g;
}


// opts.seed: a világ magja (teszt); opts.manual: nincs saját képkocka-ciklus, a teszt lépteti (update/render)
// opts.world: { seed, found, onFind(fajta), adv: { i, n }, onPick(), onAdventure() } – a gyerek saját világa, a már megtalált
// nevezetességek és a kaland állása (js/progress.js); onAdventure az ajándékot adja vissza (vagy null, ha ebben a körben már volt)
export function run(container, opts = {}) {
  const seed = Number.isFinite(opts.seed) ? opts.seed | 0 : Number.isFinite(opts.world?.seed) ? opts.world.seed | 0 : (Math.random() * 1e9) | 0, manual = !!opts.manual;
  const terrain = makeTerrain(seed), { hash2, noise, heightAt, siteAt } = terrain;
  const found = new Set((opts.world?.found || []).filter(id => landmarkById(id)));
  const biomes = makeBiomes(seed), BW = new Array(BIOMES.length), mixAt = (x, z, pick) => mixHex(biomes.weights(x, z, BW), pick);
  let adv = cleanAdventure(opts.world?.adv), cur = adventureAt(adv.i);
  const met = new Set((opts.world?.met || []).filter(id => creatureById(id)));
  container.innerHTML = `<div class="ow"><canvas class="ow-gl"></canvas><div class="ow-load">🌍 Világ építése…</div>
    <div class="ow-hint">Koppints oda, ahová fusson az unikornis! ${icon('ui-point')}</div><button class="ow-jump round" aria-label="Ugrás">${icon('ui-jump')}</button>
    <div class="ow-album">${LANDMARKS.map(l => `<button class="ow-lm round" data-lm="${l.id}" aria-label="${l.name}">${icon('lm-' + l.id)}</button>`).join('')}</div>
    <button class="ow-book round" aria-label="Varázskönyv">${icon('ui-book')}</button>
    <div class="ow-bookpage" hidden><div class="ow-bookcard">${CREATURES.map(c => `<button class="ow-bk round" data-cr="${c.id}" aria-label="${c.name}">${icon('cr-' + c.id)}</button>`).join('')}${LANDMARKS.map(l => `<button class="ow-bk lm round" data-lm="${l.id}" aria-label="${l.name}">${icon('lm-' + l.id)}</button>`).join('')}<button class="ow-bookclose round" aria-label="Bezár">${icon('ui-close')}</button></div></div>
    <button class="ow-adv" aria-label="Kaland"><span class="ow-adv-ic"></span><span class="ow-pips"></span></button>
    <button class="ow-guide round" aria-label="Merre van?" hidden><span class="ow-guide-ic"></span><span class="ow-guide-arrow">${icon('ui-jump')}</span></button></div>`;
  const root = container.querySelector('.ow'), canvas = root.querySelector('.ow-gl');
  const loadEl = root.querySelector('.ow-load'), hint = root.querySelector('.ow-hint'), jumpBtn = root.querySelector('.ow-jump');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const quality = createQuality(renderer, { max: 1.5 });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfe9ff); scene.fog = new THREE.Fog(0xbfe9ff, FOG_NEAR, FOG_FAR);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, FOG_FAR + 15);
  const { sun } = addLights(scene, { ground: 0xb6e0a0, sunAt: [20, 40, 10] }); scene.add(sun.target);

  // közös geometriák / anyagok (minden chunk ezeket használja)
  const G = {
    trunk: new THREE.CylinderGeometry(0.18, 0.26, 1.4, 7), cone: new THREE.ConeGeometry(1.1, 2.6, 8), round: new THREE.SphereGeometry(1.0, 10, 8),
    flower: new THREE.SphereGeometry(0.13, 5, 4), rock: new THREE.DodecahedronGeometry(1, 0), log: new THREE.CylinderGeometry(0.32, 0.32, 2.0, 8),
    puddle: new THREE.CircleGeometry(1, 16), heart: heartGeometry(),
    fly: new THREE.SphereGeometry(0.16, 8, 6), halo: new THREE.SphereGeometry(0.42, 10, 8),
    // a gyűjthető dolgok (egyszerre egyféle látszik: a mostani kaland dolga)
    szilank: new THREE.OctahedronGeometry(0.42, 0), mag: new THREE.SphereGeometry(0.3, 10, 8).scale(0.8, 1.15, 0.8),
    toll: new THREE.ConeGeometry(0.22, 1.0, 6).scale(1, 1, 0.35), kristaly: new THREE.OctahedronGeometry(0.34, 0).scale(0.8, 1.6, 0.8),
    glow: new THREE.SphereGeometry(0.75, 10, 8),
    mote: new THREE.PlaneGeometry(0.26, 0.2), ring: new THREE.TorusGeometry(1.0, 0.07, 6, 32).rotateX(Math.PI / 2),
  };
  const M = {
    ground: lookMat({ vertexColors: true }),
    trunk: lookMat({ color: 0x8a5a3c }), crown: lookMat({ color: 0xffffff }),
    flower: lookMat({ color: 0xffffff }), rock: lookMat({ color: 0xffffff, flatShading: true }),
    log: lookMat({ color: 0x9b6b43 }), puddle: lookMat({ color: 0xffffff, transparent: true, opacity: 0.7 }),
    heart: lookMat({ color: 0xff4f8f, emissive: 0x661030 }),
    landmark: lookMat({ vertexColors: true }),
    item: lookMat({ color: 0xffffff, emissive: 0x333333 }), glow: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }),
    mote: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    critter: lookMat({ vertexColors: true }), ring: new THREE.MeshBasicMaterial({ color: 0xffe680, transparent: true, opacity: 0.85 }),
    fly: new THREE.MeshBasicMaterial({ color: 0xfff7b0, fog: false }), halo: new THREE.MeshBasicMaterial({ color: 0xfff08a, transparent: true, opacity: 0.35, depthWrite: false, fog: false }),
  };
  const S = { dx: 0, dz: 0, d: 0 };
  const tmp = new THREE.Object3D(), col = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), dirV = new THREE.Vector3();
  function instanced(geo, mat, list, place, colors) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length;
    list.forEach((it, i) => { tmp.rotation.set(0, 0, 0); tmp.quaternion.identity(); tmp.scale.setScalar(1); place(tmp, it, i); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); if (colors) m.setColorAt(i, col.setHex(colors(it, i))); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; return m;
  }

  // --- barátok: egy közös, példányosított rajzolás (7 rajzolási hívás, akárhány barát) ---
  const batch = createCharacterBatch(scene);
  const pals = [];                                    // világ-szintű lista: a csatlakozott barát nem a chunkhoz tartozik, így nem tűnik el
  const hearts = new THREE.InstancedMesh(G.heart, M.heart, 8); hearts.count = 0; hearts.frustumCulled = false; scene.add(hearts);
  const ITEM_MAX = 24;                                // a közeli gyűjthető dolgok: két közös rajzolás (a dolog és a fénye)
  const itemMesh = new THREE.InstancedMesh(G[cur.item], M.item, ITEM_MAX), glowMesh = new THREE.InstancedMesh(G.glow, M.glow, ITEM_MAX);
  for (const m of [itemMesh, glowMesh]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
  const ITEM_COL = { szilank: [0xffd84a, 0x806000], mag: [0xc98a5a, 0x40220a], toll: [0xff9fd0, 0x702050], kristaly: [0x9bf0ff, 0x206070] };
  const itemLook = () => { itemMesh.geometry = G[cur.item]; M.item.color.setHex(ITEM_COL[cur.item][0]); M.item.emissive.setHex(ITEM_COL[cur.item][1]); M.glow.color.setHex(ITEM_COL[cur.item][0]); };
  itemLook();

  // --- világ: chunkok ---
  const chunks = new Map(), key = (cx, cz) => cx + ',' + cz;
  const critters = new Map();                         // a varázslények (a játék végéig megmarad az állapotuk, a figura csak közelről él)
  const picked = new Set();                           // ebben a játékban már felszedett dolgok (a chunk újragyártásakor sem jönnek vissza)
  const landmarks = new Map();                        // a most legyártott nevezetességek: hely kulcsa → { site, mesh, sy }
  function makeChunk(cx, cz) {
    const rnd = mulberry(hash2(cx, cz, seed + 7) * 4294967296 | 0);
    const ox = cx * CHUNK, oz = cz * CHUNK, group = new THREE.Group(), k = key(cx, cz);
    const colliders = [], occ = [];
    // a chunkot érintő nevezetességek: körülöttük nem nő akadály (a véletlen-sor ettől nem változik: a hely kisorsolódik,
    // csak nem kerül oda semmi)
    const sites = [...new Set([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => siteAt(ox + a * CHUNK / 2, oz + b * CHUNK / 2)))];
    const inSite = (x, z, r) => sites.some(s => Math.hypot(s.x - x, s.z - z) < SITE_CLEAR + r);
    // talaj
    const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, 15, 15); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const wx = ox + pos.getX(i), wz = oz + pos.getZ(i); pos.setY(i, heightAt(wx, wz));
      const gi = (noise(wx * 0.2, wz * 0.2) * 4) | 0; col.setHex(mixAt(wx, wz, b => b.ground[gi])).offsetHSL(0, 0, (noise(wx * 0.5, wz * 0.5) - 0.5) * 0.06); colors.set([col.r, col.g, col.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, M.ground); ground.position.set(ox, 0, oz); group.add(ground);
    // Elhelyezés ütközés-ellenőrzéssel: a chunk szélétől és minden mástól is marad GAP szabad hely,
    // így két akadály közé sosem szorulhat be az unikornis (a szomszéd chunk tárgyaitól is legalább GAP).
    const place = (r, ok) => {
      const m = r + GAP / 2;
      for (let n = 0; n < 16; n++) {
        const x = ox - CHUNK / 2 + m + rnd() * (CHUNK - 2 * m), z = oz - CHUNK / 2 + m + rnd() * (CHUNK - 2 * m);
        if (Math.hypot(x, z) < 6 + r) continue;                                  // a kezdőhely szabad
        if (occ.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r + GAP)) continue;
        if (ok && !ok(x, z)) continue;
        occ.push({ x, z, r }); return [x, z, inSite(x, z, r)];
      }
      return null;
    };
    const flatness = (x, z, r) => { let lo = Infinity, hi = -Infinity; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, -r * 0.7]]) { const h = heightAt(x + a, z + b); lo = Math.min(lo, h); hi = Math.max(hi, h); } return { lo, hi }; };
    // fák: hegyes vagy kerek lombbal; az ütköző a törzs körül van (a lomb alá be lehet futni)
    const trees = [], nTrees = 6 + ((rnd() * 7) | 0);
    for (let i = 0; i < nTrees; i++) {
      const s = 0.8 + rnd() * 0.9, r = 0.5 * s + 0.25, p = place(r); if (!p) continue;
      const t = { x: p[0], z: p[1], s, r, gy: heightAt(p[0], p[1]), round: rnd() < 0.4, k: 1, idx: 0, ci: (rnd() * 4) | 0, shakeT: null };
      t.color = mixAt(t.x, t.z, b => b.crowns[t.ci]);
      if (p[2]) continue;
      trees.push(t); colliders.push({ x: t.x, z: t.z, r, h: 99, solid: true });
    }
    group.add(instanced(G.trunk, M.trunk, trees, (o, t) => { o.position.set(t.x, t.gy + 0.7 * t.s, t.z); o.scale.setScalar(t.s); }));
    const cones = trees.filter(t => !t.round), rounds = trees.filter(t => t.round);
    cones.forEach((t, i) => { t.idx = i; }); rounds.forEach((t, i) => { t.idx = i; });
    const crownMesh = { cone: instanced(G.cone, M.crown, cones, (o, t) => crownPose(o, t), t => t.color), round: instanced(G.round, M.crown, rounds, (o, t) => crownPose(o, t), t => t.color) };
    group.add(crownMesh.cone, crownMesh.round);
    // sziklák: átugorhatók, a tetejükre is fel lehet ugrani
    const rocks = [], nR = 2 + ((rnd() * 3) | 0);
    for (let i = 0; i < nR; i++) {
      const s = 0.45 + rnd() * 0.3, r = s + 0.2, p = place(r); if (!p) continue;
      const a = rnd() * 6.28; if (p[2]) continue;
      rocks.push({ x: p[0], z: p[1], s, a }); colliders.push({ x: p[0], z: p[1], r, h: s * 1.2, solid: false, rock: true });
    }
    group.add(instanced(G.rock, M.rock, rocks, (o, r) => { o.position.set(r.x, heightAt(r.x, r.z) + r.s * 0.4, r.z); o.scale.set(r.s, r.s * 0.8, r.s); o.rotation.set(0, r.a, 0); }, r => mixAt(r.x, r.z, b => b.rock)));
    // rönkök: csak ott, ahol a talaj nagyjából sík; a lejtőhöz igazodnak, az ütközőjük kapszula a rönk mentén
    const logs = [], nL = 1 + ((rnd() * 2) | 0), LEN = 1.0, LR = 0.32;
    for (let i = 0; i < nL; i++) {
      const a = rnd() * Math.PI, ax = Math.cos(a), az = -Math.sin(a);
      const p = place(LEN + LR, (x, z) => {
        const h1 = heightAt(x - ax * LEN, z - az * LEN), h2 = heightAt(x + ax * LEN, z + az * LEN), hc = heightAt(x, z);
        const s1 = heightAt(x + az * 0.4, z - ax * 0.4), s2 = heightAt(x - az * 0.4, z + ax * 0.4);
        return Math.abs(h1 - h2) < 0.5 && Math.abs(hc - (h1 + h2) / 2) < 0.1 && Math.abs(s1 - s2) < 0.2;
      });
      if (!p || p[2]) continue;
      const [x, z] = p, h1 = heightAt(x - ax * LEN, z - az * LEN), h2 = heightAt(x + ax * LEN, z + az * LEN);
      logs.push({ x, z, ax, az, h1, h2 }); colliders.push({ x, z, ax, az, len: LEN, r: LR, h: 2 * LR, solid: false, log: true });
    }
    group.add(instanced(G.log, M.log, logs, (o, l) => {
      o.position.set(l.x, (l.h1 + l.h2) / 2 + LR - 0.03, l.z);
      dirV.set(l.ax * 2 * LEN, l.h2 - l.h1, l.az * 2 * LEN).normalize(); o.quaternion.setFromUnitVectors(UP, dirV);
    }));
    // tócsák: csak sík helyen (különben a lapos korong lebegne vagy elsüllyedne)
    const puddles = [], nP = 1 + ((rnd() * 3) | 0);
    for (let i = 0; i < nP; i++) {
      const s = i % 2 ? 1.6 : 0.9, p = place(s, (x, z) => { const f = flatness(x, z, s); return f.hi - f.lo < 0.12; }); if (!p || p[2]) continue;
      puddles.push({ x: p[0], z: p[1], s, y: flatness(p[0], p[1], s).hi + 0.03 });
    }
    group.add(instanced(G.puddle, M.puddle, puddles, (o, p) => { o.position.set(p.x, p.y, p.z); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.setScalar(p.s); }, p => mixAt(p.x, p.z, b => b.puddle)));
    // virágok (dísz): nem nőnek bele a fákba és a kövekbe
    const flowers = [], nFl = 50 + ((rnd() * 40) | 0);
    for (let i = 0; i < nFl; i++) {
      const x = ox + (rnd() - 0.5) * CHUNK, z = oz + (rnd() - 0.5) * CHUNK;
      if (occ.some(o => Math.hypot(o.x - x, o.z - z) < o.r) || inSite(x, z, -3)) continue;
      flowers.push([x, z]);
    }
    group.add(instanced(G.flower, M.flower, flowers, (o, f, i) => { o.position.set(f[0], heightAt(f[0], f[1]) + 0.14, f[1]); o.scale.setScalar(0.8 + (i % 3) * 0.3); }, (f, i) => mixAt(f[0], f[1], b => b.flowers[i % 6])));
    // nevezetesség: abban a chunkban készül el, amelyikben a közepe áll (egy összeolvasztott test, egy rajzolási hívás)
    for (const s of sites) {
      if (s.x < ox - CHUNK / 2 || s.x >= ox + CHUNK / 2 || s.z < oz - CHUNK / 2 || s.z >= oz + CHUNK / 2) continue;
      const b = buildLandmark(s.type), mesh = new THREE.Mesh(b.geo, M.landmark);
      mesh.position.set(s.x, s.y, s.z); group.add(mesh);
      for (const c of b.colliders) colliders.push({ ...c, x: s.x + c.x, z: s.z + c.z });
      landmarks.set(s.key, { site: s, mesh, sy: 1, chunk: k });
    }
    // varázslények helye (saját véletlen-sor; nem kerül fába, kőbe)
    for (const c of creatureSpots(seed, cx, cz, CHUNK, biomes.biomeAt)) {
      if (critters.has(c.key) || colliders.some(o => separation(o, c.x, c.z, S).d < o.r + 1.4)) continue;
      critters.set(c.key, { ...c, hx: c.x, hz: c.z, ang: Math.random() * 6.28, mode: 'idle', wait: 0, modeT: -9, hop: 0, sc: 1, mesh: null, tx: 0, tz: 0 });
    }
    const items = itemSpots(seed, cx, cz, CHUNK).filter(it => !picked.has(it.key) && !colliders.some(o => separation(o, it.x, it.z, S).d < o.r + 0.8))
      .map(it => ({ ...it, y: heightAt(it.x, it.z) }));
    scene.add(group);
    // barátságos állatok helye: együtt futnak, vagy csak mosolyognak és integetnek (a figura csak közelről készül el)
    const spawns = [];
    if (rnd() < 0.75) {
      const n = 1 + (rnd() < 0.3 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const kind = KINDS[(rnd() * KINDS.length) | 0], mode = rnd() < 0.5 ? 'follow' : 'wave', ang = rnd() * 6.28, p = place(0.6); if (!p || p[2]) continue;
        spawns.push({ id: k + ':' + i, kind, x: p[0], z: p[1], mode, ang, pal: null });
      }
    }
    return { group, colliders, trees, crownMesh, spawns, items, puddles, cx, cz, key: k };
  }
  function crownPose(o, tr) {
    const sh = tr.shakeT == null ? 9 : t - tr.shakeT, w = sh < 1 ? 1 + 0.14 * Math.sin(sh * 24) * (1 - sh) : 1;   // megrázva kileng
    if (tr.round) { o.position.set(tr.x, tr.gy + 2.0 * tr.s, tr.z); o.scale.set(tr.s * tr.k * w, 0.9 * tr.s * tr.k / w, tr.s * tr.k * w); }
    else { o.position.set(tr.x, tr.gy + 2.3 * tr.s, tr.z); o.scale.set(tr.s * tr.k * w, tr.s * tr.k / w, tr.s * tr.k * w); }
  }
  function disposeChunk(c) {
    scene.remove(c.group);
    for (const [lk, l] of landmarks) if (l.chunk === c.key) landmarks.delete(lk);
    c.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); });   // a közös geometriák és anyagok maradnak
    for (const s of c.spawns) if (s.pal && !s.pal.follow) dropPal(s);
  }
  // A barát figurája csak a játékos közelében él (így a rajzolt barátok száma kicsi marad); a csatlakozott barát
  // soha nem tűnik el, és a helyén sem bukkan fel még egyszer.
  const joinedSpawns = new Set();
  function dropPal(s) { batch.remove(s.pal.g); pals.splice(pals.indexOf(s.pal), 1); s.pal = null; }
  function spawnPals() {
    const cx = Math.floor((P.x + CHUNK / 2) / CHUNK), cz = Math.floor((P.z + CHUNK / 2) / CHUNK);
    for (const c of chunks.values()) {
      const near = Math.abs(c.cx - cx) <= GEN_R && Math.abs(c.cz - cz) <= GEN_R;
      for (const s of c.spawns) {
        if (s.pal?.follow) continue;
        const d = near ? Math.hypot(s.x - P.x, s.z - P.z) : Infinity;
        if (!s.pal && d < PAL_IN && !joinedSpawns.has(s.id)) s.pal = addPal(s);
        else if (s.pal && d > PAL_OUT) dropPal(s);
      }
    }
  }
  function ensure(px, pz, budget = 1) {                 // a játékos körül gyártjuk a világot (kevés darab / képkocka)
    const cx = Math.floor((px + CHUNK / 2) / CHUNK), cz = Math.floor((pz + CHUNK / 2) / CHUNK);
    const need = [];
    for (let dx = -GEN_R; dx <= GEN_R; dx++) for (let dz = -GEN_R; dz <= GEN_R; dz++) if (!chunks.has(key(cx + dx, cz + dz))) need.push([cx + dx, cz + dz, Math.hypot(dx, dz)]);
    need.sort((a, b) => a[2] - b[2]);
    let made = 0;
    for (const [x, z] of need) { if (made >= budget) break; chunks.set(key(x, z), makeChunk(x, z)); made++; }
    for (const [k, c] of chunks) if (Math.abs(c.cx - cx) > KEEP_R || Math.abs(c.cz - cz) > KEEP_R) { disposeChunk(c); chunks.delete(k); }
    return need.length - made;
  }
  const eachPuddle = fn => { const cx = Math.floor((P.x + CHUNK / 2) / CHUNK), cz = Math.floor((P.z + CHUNK / 2) / CHUNK); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of chunks.get(key(cx + a, cz + b))?.puddles || []) fn(p); };
  // a környező 3×3 chunk ütközői
  function eachCollider(x, z, fn) {
    const cx = Math.floor((x + CHUNK / 2) / CHUNK), cz = Math.floor((z + CHUNK / 2) / CHUNK);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = chunks.get(key(cx + a, cz + b)); if (c) for (const o of c.colliders) fn(o); }
  }

  function addPal(s) {
    const g = makeCharacter(s.kind); g.position.set(s.x, heightAt(s.x, s.z), s.z); g.rotation.y = s.ang;
    batch.add(g);
    const p = { g, kind: s.kind, x: s.x, z: s.z, ang: s.ang, mode: s.mode, spawn: s, follow: false, slot: -1, greetT: -99, v: 0, seed: (s.x * 13.1 + s.z * 7.7) % 10 };
    pals.push(p); return p;
  }

  // --- játékos ---
  const unicorn = makeCharacter('unicorn', opts.avatar || {});   // a gyerek saját, felöltöztetett unikornisa
  unicorn.scale.setScalar(1.15);
  unicorn.rotation.order = 'YXZ';                     // előbb a fordulás, utána a bólintás: ugráskor nem dől oldalra
  scene.add(unicorn); batch.add(unicorn);
  const trail = createTrail(scene, opts.avatar?.trail, { calm: calmMotion, scale: 1.15 });   // varázsnyom (ha az öltöztetőben választott)
  // varázslámpás a kapunál (2. kör: ajándék-dísz): a kezdőhely mellett világít, lassan lüktet
  let lantern = null;
  if ((opts.owned || []).includes('deco:lantern')) {
    const lg = new THREE.Group(), parts = [];
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); lg.add(m); parts.push(m); return m; };
    const wood = lookMat({ color: 0x8e5be8 }), glow = new THREE.MeshBasicMaterial({ color: 0xffe9a0 }), halo = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.35, depthWrite: false });
    add(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), wood, 0, 1.1, 0);
    add(new THREE.BoxGeometry(0.5, 0.12, 0.5), wood, 0, 2.2, 0);
    const lamp = add(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 8), glow, 0, 2.52, 0);
    add(new THREE.ConeGeometry(0.36, 0.34, 8), wood, 0, 2.94, 0);
    const aura = add(new THREE.SphereGeometry(0.7, 14, 10), halo, 0, 2.55, 0);
    lg.position.set(-2.4, heightAt(-2.4, 0.8), 0.8); scene.add(lg);
    lantern = { group: lg, step: t => { const k = 1 + Math.sin(t * 2.2) * 0.12; aura.scale.setScalar(k); lamp.material.color.setHSL(0.13, 1, 0.78 + Math.sin(t * 2.2) * 0.06); },
      dispose: () => { scene.remove(lg); parts.forEach(m => m.geometry.dispose()); [wood, glow, halo].forEach(m => m.dispose()); } };
  }
  // matricák (3. kör): a tarisznya matricaívéből a gyerek kiragaszthat egyet oda, ahol az unikornis áll. Kis tábla egy
  // oszlopon, a kép mindig a néző felé fordul; a helye megmarad (opts.world.stk / onSticker), legfeljebb STK_SHOW látszik.
  const STK_SHOW = 24, stkTex = new Map(), stickers = [];
  const postMat = lookMat({ color: 0x9a6a3a }), posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 1.15, 6), postMat, STK_SHOW);
  posts.count = 0; posts.frustumCulled = false; scene.add(posts);
  function stkMat(id) {
    if (!stkTex.has(id)) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const img = new Image(); img.onload = () => { cv.getContext('2d').drawImage(img, 0, 0, 128, 128); tex.needsUpdate = true; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(stickerPicSvg(id));
      stkTex.set(id, { tex, mat: new THREE.SpriteMaterial({ map: tex, transparent: true }) });
    }
    return stkTex.get(id).mat;
  }
  function layoutPosts() {
    stickers.forEach((s, i) => { tmp.rotation.set(0, 0, 0); tmp.quaternion.identity(); tmp.scale.setScalar(1); tmp.position.set(s.x, heightAt(s.x, s.z) + 0.55, s.z); tmp.updateMatrix(); posts.setMatrixAt(i, tmp.matrix); });
    posts.count = stickers.length; posts.instanceMatrix.needsUpdate = true;
  }
  function showSticker(o, pop) {
    const sp = new THREE.Sprite(stkMat(o.id)); sp.position.set(o.x, heightAt(o.x, o.z) + 1.55, o.z); sp.scale.setScalar(pop ? 0.01 : 1.25); scene.add(sp);
    stickers.push({ id: o.id, x: o.x, z: o.z, sp, born: pop ? performance.now() : null });
    while (stickers.length > STK_SHOW) scene.remove(stickers.shift().sp);
    layoutPosts();
  }
  for (const o of (opts.world?.stk || [])) if (WORLD_STICKERS.includes(o?.id) && Number.isFinite(o.x) && Number.isFinite(o.z)) showSticker(o, false);
  function stepStickers(now) {
    for (const s of stickers) if (s.born != null) { const a = Math.min(1, (now - s.born) / 450); s.sp.scale.setScalar(1.25 * Math.max(0.01, a < 1 ? Math.sin(a * Math.PI * 0.75) / Math.sin(Math.PI * 0.75) : 1)); if (a >= 1) s.born = null; }
  }
  let stkN = Math.max(0, Math.floor(+(opts.items?.matrica) || 0)), stkBtn = null, stkPal = null;
  const placeSticker = id => {
    // az unikornis mögé kerül (oda, ahonnan a varázsnyom is indul), így nem fut bele, és visszanézve látja
    const x = P.x + Math.sin(P.ang) * 1.5, z = P.z + Math.cos(P.ang) * 1.5;
    if (!stkN || !opts.world.onSticker(id, x, z)) return false;
    stkN--; showSticker({ id, x, z }, true); play('magic');
    if (stkPal) stkPal.hidden = true;
    if (stkN > 0) stkBtn.querySelector('.n').textContent = stkN;
    else { stkBtn.disabled = true; stkBtn.classList.add('gone'); setTimeout(() => stkBtn?.remove(), 600); }
    return true;
  };
  if (stkN > 0 && typeof opts.world?.onSticker === 'function') {
    const g = giftById('fogy:matrica');
    stkBtn = document.createElement('button'); stkBtn.type = 'button'; stkBtn.className = 'treat-btn ow-stk'; stkBtn.dataset.treat = 'matrica'; stkBtn.setAttribute('aria-label', g.nom);
    stkBtn.innerHTML = `${g.icon}<span class="n">${stkN}</span>`;
    stkPal = document.createElement('div'); stkPal.className = 'ow-stkpal'; stkPal.hidden = true;
    stkPal.innerHTML = WORLD_STICKERS.map(id => `<button type="button" class="ow-stkpick" data-stk="${id}" aria-label="matrica">${stickerSvg(id)}</button>`).join('');
    stkBtn.addEventListener('pointerdown', e => e.stopPropagation());
    stkBtn.addEventListener('click', e => { e.stopPropagation(); if (stkBtn.disabled) return; stkPal.hidden = !stkPal.hidden; play('pop'); if (!stkPal.hidden) say('Melyik matricát ragasszuk ki?', { remember: false }); });
    stkPal.addEventListener('pointerdown', e => e.stopPropagation());
    stkPal.addEventListener('click', e => { const b = e.target.closest('[data-stk]'); if (b) placeSticker(b.dataset.stk); });
    root.append(stkBtn, stkPal);
  }
  const P = { x: 0, z: 0, y: 0, vy: 0, grounded: true, ang: 0, speed: 0, target: null, tap: false, best: Infinity, stall: 0, bump: 0, tilt: 0, avoid: null, avoidSide: 1, moved: 0 };
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), TGT = { x: 0, z: 0 };
  function aim(clientX, clientY) {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
    plane.constant = -heightAt(P.x, P.z); ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) { TGT.x = hit.x; TGT.z = hit.z; P.target = TGT; }
  }
  // Érintések: minden ujjat külön követünk. A legutóbb letett ujj irányít; ha felemeli, a még lent lévő másik veszi át.
  // A Pencil elsőbbséget kap: amíg lent van (vagy ha a tenyér előbb ért le), a tenyér nem irányít.
  const pointers = new Map();
  let steer = null;
  canvas.addEventListener('pointerdown', e => {
    const rec = { id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, t0: t, palm: false };
    if (e.pointerType === 'pen') { for (const p of pointers.values()) if (p.type === 'touch') p.palm = true; }
    else if (e.pointerType === 'touch' && [...pointers.values()].some(p => p.type === 'pen')) rec.palm = true;
    pointers.set(e.pointerId, rec);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (rec.palm) return;
    steer = rec; P.tap = false; aim(rec.x, rec.y); hint.style.opacity = 0;
  });
  canvas.addEventListener('pointermove', e => { const rec = pointers.get(e.pointerId); if (rec) { rec.x = e.clientX; rec.y = e.clientY; } });
  const release = e => {
    const rec = pointers.get(e.pointerId); pointers.delete(e.pointerId);
    if (!rec || rec !== steer) return;
    const other = [...pointers.values()].reverse().find(p => !p.palm);
    if (other) { steer = other; return; }
    steer = null;
    if (e.type === 'pointerup' && t - rec.t0 < TAP) { P.tap = true; P.best = Infinity; P.stall = 0; }   // koppintás: a cél megmarad, amíg oda nem ér
    else P.target = null;                                                                               // tartott ujj felengedve: megáll
  };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  function jump() { if (P.grounded) { P.vy = JUMP_V; P.grounded = false; play('boing'); } }
  jumpBtn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); jump(); });
  const keys = new Set();
  const kd = e => { keys.add(e.code); if (e.code === 'Space') { e.preventDefault(); jump(); } }, ku = e => keys.delete(e.code);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  const camGoal = new THREE.Vector3(), head = new THREE.Vector3();
  let t = 0, stepT = 0, bumpT = -9, voiceT = -9;
  function greet(p) { p.greetT = t; if (t - voiceT > 1.4) { voiceT = t; animalVoice(p.kind); } }

  function update(dt) {
    t += dt;
    updateWorld(dt);
    updateItems(dt);
    updateBiome(dt);
    updateCritters(dt);
    if (steer) aim(steer.x, steer.y);                 // tartott ujj: minden képkockában újra célzunk (a kamera is mozog)
    // irány: a cél felé vagy nyilakkal
    let dx = 0, dz = 0;
    if (P.target) {
      dx = P.target.x - P.x; dz = P.target.z - P.z; const d = Math.hypot(dx, dz);
      if (d < 0.6) { if (!steer) P.target = null; dx = dz = 0; }
      else {
        dx /= d; dz /= d;
        if (P.tap) {                                   // nem jut közelebb (pl. egy fa közepére koppintott): szépen megáll
          if (d < P.best - 0.2) { P.best = d; P.stall = 0; } else if ((P.stall += dt) > 1.2) { P.target = null; P.tap = false; dx = dz = 0; }
        }
      }
    }
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1; if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) dz -= 1; if (keys.has('ArrowDown') || keys.has('KeyS')) dz += 1;
    const m = Math.hypot(dx, dz);
    if (m > 0.01) {
      dx /= m; dz /= m;
      // fák kikerülése: ha fa áll az úton, oldalra lép (a fát mindig ugyanarról az oldalról kerüli meg, nem tétovázik)
      let near = null, nearAlong = 9, nearLat = 0;
      eachCollider(P.x, P.z, o => {
        if (!o.solid) return;
        const ox = o.x - P.x, oz = o.z - P.z, along = ox * dx + oz * dz;
        if (along <= 0 || along > o.r + 2.4) return;
        const lat = -ox * dz + oz * dx;
        if (Math.abs(lat) > o.r + PR + 0.1 || along >= nearAlong) return;
        near = o; nearAlong = along; nearLat = lat;
      });
      if (near) {
        if (near !== P.avoid) { P.avoid = near; P.avoidSide = nearLat > 0 ? -1 : 1; }
        const w = 1.8 * (1 - Math.abs(nearLat) / (near.r + PR + 0.1)) + 0.25, nx = -dz * P.avoidSide * w, nz = dx * P.avoidSide * w;
        dx += nx; dz += nz; const k = Math.hypot(dx, dz); dx /= k; dz /= k;
      } else P.avoid = null;
      // ugrás-segítő: ha kő vagy rönk jön, magától átugorja
      if (P.grounded && P.speed > 2.5) {
        let ahead = false;
        eachCollider(P.x, P.z, o => {
          if (ahead || o.solid || P.y >= o.h - 0.3) return;
          for (const L of [0.9, 1.7]) if (separation(o, P.x + dx * L, P.z + dz * L, S).d < o.r + PR) { ahead = true; return; }
        });
        if (ahead) jump();
      }
    }
    P.speed += ((m > 0.01 ? WALK : 0) - P.speed) * Math.min(1, dt * 7);
    const x0 = P.x, z0 = P.z;
    if (m > 0.01) {
      P.ang += angDiff(P.ang, Math.atan2(-dx, -dz)) * Math.min(1, dt * 9);
      P.x += dx * P.speed * dt; P.z += dz * P.speed * dt;
    }
    // ütközések: a fák kikerülendők; a kő és a rönk csak akkor állja útját, ha nem vagyunk fölötte
    eachCollider(P.x, P.z, o => {
      if (!o.solid && P.y >= o.h - 0.3) return;
      separation(o, P.x, P.z, S); const rr = o.r + PR;
      if (S.d >= rr) return;
      if (S.d < 1e-4) { S.dx = -dx || 1; S.dz = -dz; S.d = Math.hypot(S.dx, S.dz); }
      const k = (rr - S.d) / S.d; P.x += S.dx * k; P.z += S.dz * k;
      if (!o.solid && t - bumpT > 0.8 && P.speed > 3) { bumpT = t; P.bump = 0.25; play('bump'); }   // kis "bupp", nincs büntetés
    });
    P.moved += Math.hypot(P.x - x0, P.z - z0);
    // függőleges: ugrás, esés, kő vagy rönk tetején állás
    let floor = 0;
    eachCollider(P.x, P.z, o => { if (!o.solid && P.y >= o.h - 0.3 && separation(o, P.x, P.z, S).d < o.r + PR * 0.4) floor = Math.max(floor, o.h); });
    if (P.grounded && P.y > floor + 0.02) { P.grounded = false; P.vy = 0; }       // lelépett a kő tetejéről
    if (!P.grounded) {
      P.vy += GRAV * dt; P.y += P.vy * dt;
      if (P.y <= floor) { if (P.vy < -5) play('thud'); P.y = floor; P.vy = 0; P.grounded = true; shakeNear(); }
    }
    P.bump = Math.max(0, P.bump - dt);
    const gy = heightAt(P.x, P.z);
    unicorn.position.set(P.x, gy + P.y + (P.bump > 0 ? Math.sin(P.bump * 30) * 0.05 : 0), P.z);
    unicorn.rotation.y = P.ang;
    lantern?.step(t); stepStickers(performance.now());
    if (trail) { const nowMs = performance.now(); trail.follow(P.x + Math.sin(P.ang) * 0.85, gy + P.y + 0.9, P.z + Math.cos(P.ang) * 0.85, nowMs); trail.step(nowMs); }
    P.tilt += ((P.grounded ? 0 : P.vy > 0 ? -0.25 : 0.12) - P.tilt) * Math.min(1, dt * 8);
    unicorn.rotation.x = P.tilt;
    animateRunner(unicorn, t, P.grounded ? Math.min(1, P.speed / WALK) : 0.6, !P.grounded);
    // lépések hangja (halk patakopogás)
    if (P.grounded && P.speed > 1.5) { if ((stepT -= dt) <= 0) { stepT = 0.3; play('step'); } } else stepT = 0.05;

    updatePals(dt);
    // kamera: követi az unikornist (az irány a képernyőn állandó, így "oda megy, ahová mutatsz")
    const landscape = root.clientWidth >= root.clientHeight;
    camGoal.set(P.x, gy + (landscape ? 10 : 13), P.z + (landscape ? 11 : 14));
    camera.position.lerp(camGoal, Math.min(1, dt * 4)); camera.lookAt(P.x, gy + 0.8, P.z - 2);
    sun.position.set(P.x + 20, 40, P.z + 10); sun.target.position.set(P.x, 0, P.z);
    shrinkCrowns(dt, gy);
    ensure(P.x, P.z, 1);
    spawnPals();
    batch.update();
  }

  // --- nevezetességek: felfedezés, vezető fény, képes jelző ---
  const fly = new THREE.Mesh(G.fly, M.fly); fly.add(new THREE.Mesh(G.halo, M.halo)); fly.frustumCulled = false; scene.add(fly);
  const album = root.querySelector('.ow-album'), guideBtn = root.querySelector('.ow-guide'), guideIc = guideBtn.querySelector('.ow-guide-ic'), guideArrow = guideBtn.querySelector('.ow-guide-arrow');
  let goal = null, goalT = -9, finaleT = -9, bounce = null, lastVisit = null, sayT = -9, chip = '';
  const renderAlbum = () => { for (const b of album.children) b.classList.toggle('got', found.has(b.dataset.lm)); };
  renderAlbum();
  const speak = text => { if (t - sayT < 2) return; sayT = t; say(text, { remember: false }); };
  album.addEventListener('click', e => { const b = e.target.closest('.ow-lm'); if (b) speak(found.has(b.dataset.lm) ? landmarkById(b.dataset.lm).name + '. ' + WORLD_LINES.again : WORLD_LINES.notYet); });
  // a jelzőre koppintva az unikornis elindul a nevezetesség felé, és Rozi megmondja, mi van arra
  guideBtn.addEventListener('click', () => { if (!goal) return; TGT.x = goal.x; TGT.z = goal.z; P.target = TGT; P.tap = true; P.best = Infinity; P.stall = 0; hint.style.opacity = 0; speak(landmarkById(goal.type).way); });
  function updateWorld(dt) {
    // megtalálás: elég a közelébe érni
    const s = siteAt(P.x, P.z), d = Math.hypot(s.x - P.x, s.z - P.z);
    if (d < FIND_R && lastVisit !== s.key) {
      lastVisit = s.key; bounce = { key: s.key, t0: t };
      if (!found.has(s.type)) {
        found.add(s.type); finaleT = t; goalT = -9; renderAlbum(); play('yay');
        sayT = t; say(landmarkById(s.type).found, { remember: false });
        opts.world?.onFind?.(s.type); opts.heart?.();
      } else play('magic');
    } else if (d > 14 && lastVisit === s.key) lastVisit = null;
    if (t - goalT > 0.5) { goalT = t; goal = guideGoal(terrain, P.x, P.z, found); }
    // a nevezetesség összemegy, ha eltakarná az unikornist (mint a fák lombja), és megtaláláskor ugrik egyet
    for (const l of landmarks.values()) {
      const hide = P.z < l.site.z - 0.5 && P.z > l.site.z - 8 && Math.abs(P.x - l.site.x) < 4.5;
      l.sy += ((hide ? 0.35 : 1) - l.sy) * Math.min(1, dt * 6);
      const a = bounce && bounce.key === l.site.key ? t - bounce.t0 : 9, b = a < 2 ? 0.22 * Math.sin(a * 11) * Math.exp(-a * 2.5) : 0;
      l.mesh.scale.set(1 + b, l.sy * (1 + b), 1 + b);
    }
    // a kis fény a cél felé repül az unikornis előtt; a nevezetességnél fölötte köröz
    if (goal) {
      const gx = goal.x - P.x, gz = goal.z - P.z, gd = Math.hypot(gx, gz) || 1;
      let fx, fy, fz;
      if (gd < 6) { fx = goal.x + Math.cos(t * 1.5) * 1.6; fz = goal.z + Math.sin(t * 1.5) * 1.6; fy = goal.y + 3.3; }
      else { const k = Math.min(4, gd) / gd; fx = P.x + gx * k; fz = P.z + gz * k; fy = heightAt(fx, fz) + 1.7 + Math.sin(t * 3) * 0.25; }
      const q = Math.min(1, dt * 3); fly.position.set(fly.position.x + (fx - fly.position.x) * q, fly.position.y + (fy - fly.position.y) * q, fly.position.z + (fz - fly.position.z) * q);
      fly.scale.setScalar(1 + Math.sin(t * 7) * 0.15);
      // képes jelző a képernyő szélén (amíg a nevezetesség messze van): a kép mutatja, mi az, a nyíl, hogy merre
      const show = gd > 16, w = root.clientWidth || 1, h = root.clientHeight || 1, R = Math.min(w, h) * 0.36;
      const cx = Math.round(w / 2 + gx / gd * R), cy = Math.round(h / 2 + gz / gd * R * 0.8), deg = Math.round(Math.atan2(gx, -gz) * 180 / Math.PI);
      const sig = show ? goal.type + '|' + cx + '|' + cy + '|' + deg : '';
      if (sig !== chip) {
        chip = sig; guideBtn.hidden = !show;
        if (show) { if (guideBtn.dataset.lm !== goal.type) { guideBtn.dataset.lm = goal.type; guideIc.innerHTML = icon('lm-' + goal.type); } guideBtn.style.left = cx + 'px'; guideBtn.style.top = cy + 'px'; guideArrow.style.transform = 'rotate(' + deg + 'deg)'; }
      }
    }
  }
  // --- kaland: gyűjthető dolgok ---
  const advBtn = root.querySelector('.ow-adv'), advIc = advBtn.querySelector('.ow-adv-ic'), pipsEl = advBtn.querySelector('.ow-pips');
  let advEndT = -9, pending = false, nextAdvT = 0;
  function renderAdv() {
    advIc.innerHTML = icon('it-' + cur.item); advBtn.dataset.item = cur.item;
    pipsEl.innerHTML = Array.from({ length: cur.need }, (_, k) => `<i class="${k < adv.n ? 'on' : ''}"></i>`).join('');
    advBtn.classList.toggle('full', adv.n >= cur.need);
  }
  renderAdv();
  advBtn.addEventListener('click', () => speak(adv.n >= cur.need ? cur.done : cur.intro));
  // kész a kaland: Rozi egy mondata, és az ajándék (ha ebben a körben már volt kaland-ajándék, a következő körben jön)
  function finishAdventure(quiet) {
    finaleT = t; advEndT = t;
    if (!quiet) { play('cheer'); sayT = t; say(cur.done, { remember: false }); }
    const g = opts.world?.onAdventure?.();
    if (g) { pending = false; nextAdvT = t + 2.5; } else pending = true;
  }
  function updateItems(dt) {
    if (nextAdvT && t >= nextAdvT) { nextAdvT = 0; adv = { i: adv.i + 1, n: 0 }; cur = adventureAt(adv.i); itemLook(); renderAdv(); }   // a következő kaland
    const cx = Math.floor((P.x + CHUNK / 2) / CHUNK), cz = Math.floor((P.z + CHUNK / 2) / CHUNK);
    let n = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = chunks.get(key(cx + a, cz + b)); if (!c) continue;
      for (let j = c.items.length - 1; j >= 0; j--) {
        const it = c.items[j];
        if (!nextAdvT && !pending && Math.hypot(it.x - P.x, it.z - P.z) < PICK_R) {           // felszedés: csak hang, nincs mondat
          picked.add(it.key); c.items.splice(j, 1); play('cincin');
          adv.n = Math.min(cur.need, adv.n + 1); opts.world?.onPick?.();
          renderAdv(); advBtn.classList.remove('pop'); void advBtn.offsetWidth; advBtn.classList.add('pop');
          if (adv.n >= cur.need) finishAdventure(false);
          continue;
        }
        if (n >= ITEM_MAX) continue;
        const bob = Math.sin(t * 2.4 + it.x) * 0.15;
        tmp.position.set(it.x, it.y + 0.9 + bob, it.z); tmp.rotation.set(cur.item === 'toll' ? 0.5 : 0, t * 1.8 + it.z, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); itemMesh.setMatrixAt(n, tmp.matrix);
        tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1 + Math.sin(t * 4 + it.x) * 0.12); tmp.updateMatrix(); glowMesh.setMatrixAt(n, tmp.matrix);
        n++;
      }
    }
    itemMesh.count = glowMesh.count = n; itemMesh.instanceMatrix.needsUpdate = glowMesh.instanceMatrix.needsUpdate = true;
  }
  // --- élőhelyek: ég, levegőben szálló apróságok, megrázható fák, a táj hangjai ---
  const MOTE_MAX = 80, DENS = { lepke: 14, feny: 34, level: 30, szikra: 26, ho: 70 };
  const moteMesh = new THREE.InstancedMesh(G.mote, M.mote, MOTE_MAX); moteMesh.count = 0; moteMesh.frustumCulled = false; scene.add(moteMesh);
  const motes = [], skyCol = new THREE.Color(), told = new Set();
  let biome = BIOMES[0], bioT = -9, ambT = 4;
  const rand = (a, b) => a + Math.random() * (b - a);
  function addMote(type, x, y, z, color, extra = {}) { if (motes.length >= MOTE_MAX) return; motes.push({ type, x, y, z, x0: x, y0: y, z0: z, vx: 0, vy: 0, vz: 0, life: 0, max: 6, ph: Math.random() * 6.28, color, ...extra }); }
  function spawnMote(type) {
    const x = P.x + rand(-16, 16), z = P.z + rand(-22, 8), g = heightAt(x, z);
    if (type === 'ho') addMote(type, x, g + rand(3, 9), z, 0xffffff, { vy: -rand(0.9, 1.4), max: 12 });
    else if (type === 'level') addMote(type, x, g + rand(3, 7), z, mixAt(x, z, b => b.crowns[(Math.random() * 4) | 0]), { vy: -rand(0.6, 1.0), max: 12 });
    else if (type === 'lepke') addMote(type, x, g + rand(0.8, 1.8), z, mixAt(x, z, b => b.flowers[(Math.random() * 6) | 0]), { max: rand(8, 14) });
    else if (type === 'feny') addMote(type, x, g + rand(0.4, 2.4), z, mixAt(x, z, b => b.flowers[(Math.random() * 6) | 0]), { max: rand(5, 9) });
    else addMote(type, x, g + rand(0.3, 2.0), z, mixAt(x, z, b => b.crowns[(Math.random() * 4) | 0]), { max: rand(1.5, 3) });
  }
  // a fa alá ugorva a fa megrázódik: levél, szirom vagy hó pottyan le róla
  function shakeNear() {
    let best = null, bd = 9;
    const cx = Math.floor((P.x + CHUNK / 2) / CHUNK), cz = Math.floor((P.z + CHUNK / 2) / CHUNK);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const tr of chunks.get(key(cx + a, cz + b))?.trees || []) {
      const d = Math.hypot(tr.x - P.x, tr.z - P.z) - tr.r; if (d < 1.9 && d < bd && (tr.shakeT == null || t - tr.shakeT > 1.5)) { bd = d; best = tr; }
    }
    if (!best) return null;
    best.shakeT = t; play('plop');
    const snow = biomes.biomeAt(best.x, best.z).id === 'ho', top = best.gy + (best.round ? 2.0 : 2.3) * best.s;
    for (let i = 0; i < 7; i++) addMote('drop', best.x + rand(-0.9, 0.9), top + rand(-0.3, 0.5), best.z + rand(-0.9, 0.9), snow ? 0xffffff : best.color, { vy: rand(0.5, 1.5), vx: rand(-0.8, 0.8), vz: rand(-0.8, 0.8), max: 3 });
    return best;
  }
  function updateBiome(dt) {
    if (t - bioT > 0.3) {
      bioT = t; biome = biomes.biomeAt(P.x, P.z); skyCol.setHex(mixAt(P.x, P.z, b => b.sky));
      // az új táj neve: egyszer játékonként, ritkán (legalább negyed percenként egy mondat), az otthoni réten nem
      if (biome.id !== 'ret' && !told.has(biome.id) && BW[BIOMES.indexOf(biome)] > 0.6 && t - sayT > 15) { told.add(biome.id); sayT = t; say(biome.line, { remember: false }); }
    }
    scene.background.lerp(skyCol, Math.min(1, dt * 1.5)); scene.fog.color.copy(scene.background);
    // a táj hangjai: néhány másodpercenként egy halk madárhang, csilingelés; tócsa mellett béka
    if ((ambT -= dt) <= 0) {
      ambT = rand(5, 10);
      let pond = false; eachPuddle(p => { if (Math.hypot(p.x - P.x, p.z - P.z) < 7) pond = true; });
      play(pond && biome.id !== 'ho' ? 'ribbit' : biome.sounds[(Math.random() * biome.sounds.length) | 0]);
    }
    // levegőben szálló apróságok
    const want = DENS[biome.mote], have = motes.reduce((s, m) => s + (m.type === biome.mote), 0);
    for (let k = 0; k < 3 && have + k < want; k++) spawnMote(biome.mote);
    let n = 0;
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]; m.life += dt;
      if (m.type === 'drop') { m.vy -= 6 * dt; m.x += m.vx * dt; m.z += m.vz * dt; m.y += m.vy * dt; }
      else if (m.type === 'ho' || m.type === 'level') { m.y += m.vy * dt; m.x = m.x0 + Math.sin(m.life * 1.3 + m.ph) * (m.type === 'level' ? 0.9 : 0.4); }
      else if (m.type === 'lepke') { m.x = m.x0 + Math.sin(m.life * 0.9 + m.ph) * 1.6; m.z = m.z0 + Math.sin(m.life * 1.3 + m.ph * 2) * 1.2; m.y = m.y0 + Math.sin(m.life * 2.1 + m.ph) * 0.3; }
      else if (m.type === 'feny') { m.y = m.y0 + Math.sin(m.life * 0.8 + m.ph) * 0.4; m.x = m.x0 + Math.sin(m.life * 0.5 + m.ph) * 0.6; }
      const far = Math.abs(m.x - P.x) > 22 || m.z < P.z - 30 || m.z > P.z + 14, low = m.y < heightAt(m.x, m.z) + 0.05;
      if (m.life > m.max || far || (low && m.type !== 'lepke' && m.type !== 'feny' && m.type !== 'szikra')) { motes.splice(i, 1); continue; }
      if (n >= MOTE_MAX) continue;
      const fade = Math.min(1, m.life * 3, (m.max - m.life) * 2);
      let sx = 1, sy = 1;
      if (m.type === 'lepke') sx = 0.25 + Math.abs(Math.sin(m.life * 14 + m.ph)) * 0.9;                 // szárnycsapás
      else if (m.type === 'feny' || m.type === 'szikra') { sx = sy = 0.5 + 0.5 * Math.abs(Math.sin(m.life * 3 + m.ph)); }
      else if (m.type === 'ho') sx = sy = 0.6;
      tmp.position.set(m.x, m.y, m.z); tmp.rotation.set(m.type === 'lepke' ? -0.4 : m.life * 2 + m.ph, m.type === 'lepke' ? m.ph : camera.rotation.y + m.life, 0);
      tmp.scale.set(sx * fade, sy * fade, 1); tmp.updateMatrix(); moteMesh.setMatrixAt(n, tmp.matrix); moteMesh.setColorAt(n, col.setHex(m.color)); n++;
    }
    moteMesh.count = n; moteMesh.instanceMatrix.needsUpdate = true; if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;
  }
  // --- varázslények: kivárás, nem kergetés ---
  const ring = new THREE.Mesh(G.ring, M.ring); ring.visible = false; scene.add(ring);
  const bookBtn = root.querySelector('.ow-book'), bookPage = root.querySelector('.ow-bookpage');
  let shyTold = false;
  const renderBook = () => { for (const b of bookPage.querySelectorAll('.ow-bk')) b.classList.toggle('got', b.dataset.cr ? met.has(b.dataset.cr) : found.has(b.dataset.lm)); };
  renderBook();
  bookBtn.addEventListener('click', () => { renderBook(); bookPage.hidden = false; bookBtn.classList.remove('new'); speak(CREATURE_LINES.book); });
  bookPage.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.classList.contains('ow-bookclose') || b === bookPage) { if (!b || b.classList.contains('ow-bookclose')) bookPage.hidden = true; return; }
    if (b.dataset.cr) { const c = creatureById(b.dataset.cr); if (met.has(c.id)) { play(c.sound); sayT = -9; speak(c.about); } else { sayT = -9; speak(CREATURE_LINES.notYet); } }
    else if (b.dataset.lm) { const l = landmarkById(b.dataset.lm); sayT = -9; speak(found.has(l.id) ? l.name + '. ' + WORLD_LINES.again : WORLD_LINES.notYet); }
  });
  bookPage.addEventListener('pointerdown', e => e.stopPropagation());
  const faceTo = (c, dx, dz, k) => { c.ang += angDiff(c.ang, Math.atan2(-dx, -dz)) * k; };
  function updateCritters(dt) {
    let active = null, ad = MEET_NEAR;
    const calm = P.speed < 0.6 && P.grounded;
    for (const c of critters.values()) {
      const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz);
      if (d > 70) { if (c.mesh) { scene.remove(c.mesh); c.mesh = null; } continue; }
      if (!c.mesh && d < 50) { c.mesh = new THREE.Mesh(creatureGeo(c.kind), M.critter); c.mesh.rotation.order = 'YXZ'; scene.add(c.mesh); }
      const since = t - c.modeT;
      if (c.mode === 'idle') {
        if (d < SHY_R && P.speed > 2 && since > 0.8) {                    // odarohant: elugrik egy kicsit (nem fut el messzire)
          const ux = -dx / (d || 1), uz = -dz / (d || 1); let tx = c.x + ux * 4, tz = c.z + uz * 4;
          const hd = Math.hypot(tx - c.hx, tz - c.hz); if (hd > 7) { tx = c.hx + (tx - c.hx) * 7 / hd; tz = c.hz + (tz - c.hz) * 7 / hd; }
          Object.assign(c, { mode: 'shy', modeT: t, sx: c.x, sz: c.z, tx, tz, wait: 0 }); play('boing');
          if (!met.has(c.kind) && !shyTold && t - sayT > 15) { shyTold = true; sayT = t; say(CREATURE_LINES.shy, { remember: false }); }
        } else if (d < ad && d > 2.2 && since > 1.5) { active = c; ad = d; }
        if (d < 20) faceTo(c, dx, dz, Math.min(1, dt * 3));
        c.hop = Math.abs(Math.sin(t * 2 + c.hx)) * 0.06;
      } else if (c.mode === 'shy') {                                      // ugrás ívben, aztán lapul egy kicsit
        const k = Math.min(1, since / 0.6); c.x = c.sx + (c.tx - c.sx) * k; c.z = c.sz + (c.tz - c.sz) * k; c.hop = Math.sin(k * Math.PI) * 0.9;
        c.sc = 1 - 0.25 * Math.sin(Math.min(1, since / 1.6) * Math.PI);
        if (since > 1.6) { c.mode = 'idle'; c.modeT = t; c.sc = 1; }
      } else if (c.mode === 'come') {                                     // odajön az unikornishoz
        faceTo(c, dx, dz, Math.min(1, dt * 6));
        if (d > 1.9) { const v = Math.min(3.2, d * 2) * dt; c.x += dx / d * v; c.z += dz / d * v; c.hop = Math.abs(Math.sin(t * 9)) * 0.25; }
        else greetCritter(c);
      } else if (c.mode === 'stay') {                                     // örül: ugrál, néz
        faceTo(c, dx, dz, Math.min(1, dt * 5)); c.hop = Math.abs(Math.sin(since * 6)) * 0.35 * Math.max(0, 1 - since / 3);
        if (since > 7 || d > 12) { c.mode = 'back'; c.modeT = t; }
      } else if (c.mode === 'back') {                                     // hazaballag a helyére
        const hx = c.hx - c.x, hz = c.hz - c.z, hd = Math.hypot(hx, hz);
        if (hd > 0.3) { const v = Math.min(2.2, hd * 2) * dt; c.x += hx / hd * v; c.z += hz / hd * v; faceTo(c, hx, hz, Math.min(1, dt * 5)); c.hop = Math.abs(Math.sin(t * 7)) * 0.12; }
        else { c.mode = 'idle'; c.modeT = t + 3; }                       // egy kis szünet, mielőtt újra lehet várni rá
      }
      if (c.mesh) {
        const fly = c.kind === 'pillango' ? 0.6 + Math.sin(t * 2 + c.hx) * 0.2 : 0;
        c.mesh.position.set(c.x, heightAt(c.x, c.z) + c.hop + fly, c.z); c.mesh.rotation.y = c.ang; c.mesh.scale.set(c.sc, c.sc, c.sc);
      }
    }
    // a legközelebbi lény: ha az unikornis nyugodtan áll a közelében, telik a gyűrű a lény lába alatt
    for (const c of critters.values()) if (c !== active && c.mode === 'idle') c.wait = Math.max(0, c.wait - dt);
    if (active) {
      const need = met.has(active.kind) ? 1 : WAIT_S;
      active.wait = calm ? active.wait + dt / need : Math.max(0, active.wait - dt * 2);
      if (active.wait >= 1) { active.wait = 0; active.mode = 'come'; active.modeT = t; play(creatureById(active.kind).sound); }
    }
    const show = active && active.wait > 0.02;
    ring.visible = !!show;
    if (show) { ring.position.set(active.x, heightAt(active.x, active.z) + 0.05, active.z); ring.scale.setScalar(0.3 + active.wait * 0.9); M.ring.opacity = 0.4 + active.wait * 0.5; }
  }
  function greetCritter(c) {
    c.mode = 'stay'; c.modeT = t; const info = creatureById(c.kind);
    play(info.sound);
    if (!met.has(c.kind)) {                                             // új barát: egy mondat, egy szív, a könyvbe kerül
      met.add(c.kind); finaleT = t; play('yay'); sayT = t; say(info.meet, { remember: false });
      opts.world?.onMeet?.(c.kind); opts.heart?.(); renderBook(); bookBtn.classList.add('new');
    }
  }
  container.__busy = () => t - finaleT < 2.5;           // a megtalálás pillanatában a jutalomidő nem ér véget

  function updatePals(dt) {
    const used = new Set(pals.filter(p => p.follow).map(p => p.slot));
    let hi = 0;
    const ca = Math.cos(P.ang), sa = Math.sin(P.ang);
    for (const p of pals) {
      const fx = P.x - p.x, fz = P.z - p.z, dist = Math.hypot(fx, fz);
      p.g.visible = dist < PAL_IN + 4;
      let v = 0;
      if (!p.follow && dist < 6) {
        if (p.mode === 'follow' && used.size < MAX_FOLLOWERS) {      // csatlakozik: szabad helyre áll a V alakzatban
          p.follow = true; joinedSpawns.add(p.spawn.id); for (let s = 0; s < MAX_FOLLOWERS; s++) if (!used.has(s)) { p.slot = s; used.add(s); break; }
          greet(p);
          opts.heart?.(); opts.gift?.();                      // új barát csatlakozik: barátság (szív); az első hozza az ajándékot
        } else if (t - p.greetT > 12) greet(p);
      }
      if (p.follow) {
        const [side, back] = SLOTS[p.slot];
        const tx = P.x + ca * side + sa * back, tz = P.z - sa * side + ca * back;
        const ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz);
        if (dd > 0.4) {
          v = Math.min(WALK * (dd > 8 ? 1.6 : 1.1), dd * 3.5);
          p.x += (ddx / dd) * v * dt; p.z += (ddz / dd) * v * dt;
          p.ang += angDiff(p.ang, Math.atan2(-ddx, -ddz)) * Math.min(1, dt * 8);
        } else p.ang += angDiff(p.ang, P.ang) * Math.min(1, dt * 4);
        if (dd < 8) eachCollider(p.x, p.z, o => {                    // közelről a barát is kikerüli a fát (messziről átvág, hogy utolérjen)
          if (!o.solid) return;
          separation(o, p.x, p.z, S); const rr = o.r + 0.4;
          if (S.d < rr && S.d > 1e-4) { const k = (rr - S.d) / S.d; p.x += S.dx * k; p.z += S.dz * k; }
        });
        const px = p.x - P.x, pz = p.z - P.z, pd = Math.hypot(px, pz);   // ne álljon bele az unikornisba
        if (pd < 1.0 && pd > 1e-4) { p.x = P.x + px / pd; p.z = P.z + pz / pd; }
      } else if (dist < 14) p.ang += angDiff(p.ang, Math.atan2(fx, fz)) * Math.min(1, dt * 4);   // feléd fordul és integet
      p.g.position.set(p.x, heightAt(p.x, p.z), p.z); p.g.rotation.y = p.ang;
      const greeting = t - p.greetT < 1.6;
      animateCharacter(p.g, t + p.seed, Math.min(1, v / WALK), greeting || (!p.follow && dist < 12));
      if (greeting && hi < hearts.instanceMatrix.count) {           // köszönéskor szív száll fel
        const a = t - p.greetT;
        tmp.position.set(p.x, p.g.position.y + 1.9 + a * 0.7, p.z); tmp.rotation.set(0, t * 3, 0); tmp.scale.setScalar(0.42 * Math.min(1, a * 5) * (a > 1.3 ? (1.6 - a) / 0.3 : 1));
        tmp.updateMatrix(); hearts.setMatrixAt(hi++, tmp.matrix);
      }
    }
    hearts.count = hi; hearts.instanceMatrix.needsUpdate = true;
  }

  // Ha egy fa lombja a kamera és az unikornis közé kerül, a lomb szépen összemegy (utána visszanő).
  function shrinkCrowns(dt, gy) {
    head.set(P.x, gy + P.y + 1.2, P.z);
    const C = camera.position, sx = head.x - C.x, sy = head.y - C.y, sz = head.z - C.z, L2 = sx * sx + sy * sy + sz * sz;
    const cx = Math.floor((P.x + CHUNK / 2) / CHUNK), cz = Math.floor((P.z + CHUNK / 2) / CHUNK);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = chunks.get(key(cx + a, cz + b)); if (!c) continue;
      for (const tr of c.trees) {
        let goal = 1;
        if (tr.z > P.z - 1.5 && tr.z < C.z + 2 && Math.abs(tr.x - P.x) < 4.5) {
          const ky = tr.gy + (tr.round ? 2.0 : 2.3) * tr.s, ux = tr.x - C.x, uy = ky - C.y, uz = tr.z - C.z;
          const u = Math.max(0, Math.min(1, (ux * sx + uy * sy + uz * sz) / L2));
          const d = Math.hypot(ux - sx * u, uy - sy * u, uz - sz * u);
          if (d < 1.15 * tr.s) goal = 0.25;
        }
        const shaking = tr.shakeT != null;
        if (shaking && t - tr.shakeT >= 1) tr.shakeT = null;            // a kilengés vége: még egyszer a helyére áll
        if (!shaking && Math.abs(tr.k - goal) < 0.002) continue;
        tr.k += (goal - tr.k) * Math.min(1, dt * 6); if (Math.abs(tr.k - goal) < 0.002) tr.k = goal;
        const mesh = tr.round ? c.crownMesh.round : c.crownMesh.cone;
        tmp.rotation.set(0, 0, 0); tmp.quaternion.identity(); crownPose(tmp, tr); tmp.updateMatrix(); mesh.setMatrixAt(tr.idx, tmp.matrix); mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function size() { const w = root.clientWidth || window.innerWidth, h = root.clientHeight || window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  size(); window.addEventListener('resize', size);
  const ro = 'ResizeObserver' in window ? new ResizeObserver(size) : null; ro?.observe(root);

  let raf = 0, last = performance.now(), ready = false, alive = true;
  camera.position.set(0, 10, 11); camera.lookAt(0, 0.8, -2);
  const render = () => renderer.render(scene, camera);
  function start() {
    ready = true; loadEl.style.display = 'none'; hint.style.opacity = 1; setTimeout(() => { if (alive) hint.style.opacity = 0; }, 8000);
    say((found.size < LANDMARKS.length ? WORLD_LINES.start : WORLD_LINES.startAll) + (adv.n === 0 ? ' ' + cur.intro : ''));
    if (adv.n >= cur.need) setTimeout(() => { if (alive) finishAdventure(true); }, 2500);   // az előző körben kész lett, az ajándék most jön
  }
  // kezdeti világ előre legenerálva (néhány darab képkockánként), csak utána indul a futás
  function preload() {
    if (!alive) return;
    const left = ensure(0, 0, 3);
    if (left > 0) { loadEl.textContent = `🌍 Világ építése… ${Math.round((1 - left / 25) * 100)}%`; setTimeout(preload, 16); }
    else { spawnPals(); start(); }
  }
  if (manual) { ensure(0, 0, 99); spawnPals(); start(); } else preload();
  function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (ready) { update(dt); quality.tick(); } render(); raf = requestAnimationFrame(frame); }
  if (!manual) raf = requestAnimationFrame(frame);

  // tesztekhez
  container.__ow = {
    P, chunks, seed, canvas, camera, update, render, jump, heightAt, isReady: () => ready, player: () => unicorn, trail: () => trail, lantern: () => lantern,
    stickers: () => stickers.map(({ id, x, z }) => ({ id, x, z })), stickerSprites: () => stickers.map(s => s.sp), stkBtn: () => stkBtn, stkPal: () => stkPal, placeSticker,
    pals: () => pals, followers: () => pals.filter(p => p.follow),
    colliders: () => [...chunks.values()].flatMap(c => c.colliders),
    trees: () => [...chunks.values()].flatMap(c => c.trees),
    siteAt, landmarks: () => [...landmarks.values()], found: () => [...found], goal: () => goal, guide: guideBtn, album,
    items: () => [...chunks.values()].flatMap(c => c.items),
    critters: () => [...critters.values()], met: () => [...met], bookBtn, bookPage, ring: () => ring,
    biome: () => biome.id, biomes, motes: () => motes.map(m => m.type), sky: () => scene.background.getHex(), shakeNear, adventure: () => ({ ...adv, item: cur.item, need: cur.need, pending }), advBtn,
    setTarget: (x, z) => { TGT.x = x; TGT.z = z; P.target = TGT; P.tap = true; P.best = Infinity; P.stall = 0; },
    stats: () => ({ chunks: chunks.size, pals: pals.length, batch: batch.size - 1 /* a játékos unikornisa nélkül */, instances: batch.meshes.reduce((s, m) => s + m.count, 0), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, objects: scene.children.length, motes: motes.length, critterMeshes: [...critters.values()].filter(c => c.mesh).length }),
  };

  return () => {
    alive = false; cancelAnimationFrame(raf); ro?.disconnect();
    window.removeEventListener('resize', size); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    for (const c of chunks.values()) disposeChunk(c);
    chunks.clear(); landmarks.clear(); pals.length = 0; batch.dispose(); trail?.dispose(); lantern?.dispose(); hearts.dispose();
    for (const s of stickers) scene.remove(s.sp); stickers.length = 0; for (const { tex, mat } of stkTex.values()) { tex.dispose(); mat.dispose(); } stkTex.clear(); posts.geometry.dispose(); postMat.dispose(); posts.dispose(); itemMesh.dispose(); glowMesh.dispose(); moteMesh.dispose(); for (const c of critters.values()) if (c.mesh) scene.remove(c.mesh); critters.clear(); disposeCreatureGeos(); delete container.__busy;
    Object.values(G).forEach(g => g.dispose()); Object.values(M).forEach(m => m.dispose());
    renderer.dispose(); renderer.forceContextLoss?.();
  };
}
