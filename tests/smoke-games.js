// Füstteszt a jutalomjátékokhoz (M3): szabad futás futó-bottal, és a minijátékok indítása / kilépése.
// A szabad futás "kézi" módban fut: nincs saját képkocka-ciklusa, a teszt lépteti fix időlépéssel, rögzített világmaggal.
import { run as runWorld, separation, angDiff, MAX_FOLLOWERS } from '../js/rewards/openworld.js';
import { soundLog, soundMark } from '../js/sounds.js';
import { audio } from '../js/audio.js';
import { makeCharacter } from '../js/three/characters.js';
import { SPARK_KEY, sparkPalette } from '../js/avatar.js';

// „az én unikornisom" a játékokban: egy feltűnő öltözet (varázssüveg, tündérszárny, köpeny, csillagok, kék test)
const LOOK = { body: 'c2', pattern: 'stars', head: 'wizard', wing: 'fairy', neck: 'cape', horn: 'rainbow' };
const nParts = cfg => makeCharacter('unicorn', cfg).userData.parts.length;
const wears = (g, cfg) => !!g?.userData.avatar && g.userData.parts.length === nParts(cfg) && nParts(cfg) !== nParts({});

const wait = ms => new Promise(r => setTimeout(r, ms));
const box = (w = 1024, h = 768) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;opacity:0;pointer-events:none`; document.body.appendChild(d); return d; };
const pe = (el, type, x, y, id = 1, pointerType = 'touch') => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, clientX: x, clientY: y, pointerType }));
const DT = 1 / 30;
const steps = (ow, secs) => { for (let i = 0, n = Math.round(secs / DT); i < n; i++) ow.update(DT); };
const r1 = v => Math.round(v * 10) / 10;

// Képernyőpont a közép körül, adott irányban (0 = fel / észak, 90° = jobbra / kelet)
function aimPoint(canvas, deg, k = 0.38) {
  const r = canvas.getBoundingClientRect(), a = deg * Math.PI / 180, R = k * Math.min(r.width, r.height);
  return [r.left + r.width / 2 + Math.sin(a) * R, r.top + r.height / 2 - Math.cos(a) * R];
}
function reset(ow, x = 0, z = 0) { Object.assign(ow.P, { x, z, y: 0, vy: 0, grounded: true, speed: 0, target: null, tap: false }); steps(ow, 0.5); }

// --- futó-bot: egy irányban tartott ujjal fut (útvonal-javítás nélkül!), 250 egységenként új irányba fordul ---
async function runBot(seed, goal, { setup, stopOnStuck = false } = {}) {
  const h = box(), dispose = runWorld(h, { seed, manual: true }), ow = h.__ow, cv = ow.canvas;
  setup?.(ow);
  let leg = 0, legStart = 0, frames = 0, stuck = null, edgeHoles = 0, inside = 0, mismatch = 0, jumps = 0, wasGround = true;
  let maxChunks = 0, maxPals = 0, maxInst = 0, maxInstFirst = 0;
  const hist = [], joined = new Set(), lost = new Set();
  let [px, py] = aimPoint(cv, 0); pe(cv, 'pointerdown', px, py, 1);
  while (ow.P.moved < goal && frames < 14000) {
    ow.update(DT); frames++;
    const P = ow.P;
    if (P.grounded !== wasGround) { if (!P.grounded) jumps++; wasGround = P.grounded; }
    if (P.moved - legStart > 250) { leg++; legStart = P.moved; [px, py] = aimPoint(cv, leg * 135); pe(cv, 'pointermove', px, py, 1); }
    if (frames % 15 === 0) {                       // beragadás: 3 mp alatt kevesebb, mint 1,5 egységnyi elmozdulás
      hist.push([P.x, P.z]); if (hist.length > 7) hist.shift();
      if (!stuck && hist.length === 7 && Math.hypot(hist[6][0] - hist[0][0], hist[6][1] - hist[0][1]) < 1.5) stuck = `${frames}. kocka (${r1(P.x)}, ${r1(P.z)})`;
      if (stuck && stopOnStuck) break;
    }
    if (frames % 10 === 0) {
      const s = ow.stats();
      maxChunks = Math.max(maxChunks, s.chunks); maxPals = Math.max(maxPals, s.pals); maxInst = Math.max(maxInst, s.instances);
      if (P.moved < goal / 2) maxInstFirst = maxInst;
      if (s.batch !== s.pals) mismatch++;
      for (const f of ow.followers()) joined.add(f);
      for (const f of joined) if (!ow.pals().includes(f)) lost.add(f);
      for (const o of ow.colliders()) if (o.solid && Math.abs(o.x - P.x) < 3 && Math.abs(o.z - P.z) < 3 && separation(o, P.x, P.z).d < o.r + 0.45 - 0.08) inside++;
      // a köd vége előtt (42 egységen belül) minden irányban kész a világ
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, x = P.x + Math.sin(a) * 42, z = P.z + Math.cos(a) * 42;
        if (!ow.chunks.has(Math.floor((x + 15) / 30) + ',' + Math.floor((z + 15) / 30))) edgeHoles++;
      }
    }
    if (frames % 400 === 0) { ow.render(); await wait(0); }
  }
  pe(cv, 'pointerup', px, py, 1);
  const P = ow.P, far = ow.followers().filter(f => Math.hypot(f.x - P.x, f.z - P.z) > 10).length;
  const res = { seed, moved: Math.round(P.moved), frames, stuck, edgeHoles, inside, mismatch, jumps, maxChunks, maxPals, maxInst, maxInstFirst, joined: joined.size, lost: lost.size, far, followers: ow.followers().length };
  dispose(); h.remove();
  return res;
}

export async function testOpenWorld(ok) {
  // 1) futó-bot három világban, összesen jóval több mint 2000 egység
  const runs = [];
  for (const seed of [101, 202, 303]) runs.push(await runBot(seed, 2000));
  for (const b of runs) {
    ok(`szabad futás bot (mag ${b.seed}): 2000 egység beragadás nélkül`, b.moved >= 2000 && !b.stuck && b.inside === 0, `megtett ${b.moved}, ${b.frames} kocka, ${b.jumps} ugrás${b.stuck ? ', BERAGADT: ' + b.stuck : ''}${b.inside ? ', fába lógott ' + b.inside + '×' : ''}`);
    ok(`szabad futás bot (mag ${b.seed}): a világ és a barátok száma nem nő a végtelenségig`, b.maxChunks <= 49 && b.maxPals <= 60 && b.mismatch === 0 && b.maxInst <= Math.max(400, b.maxInstFirst * 1.6), `chunk ≤ ${b.maxChunks}, barát ≤ ${b.maxPals}, példány ≤ ${b.maxInst} (első fél ${b.maxInstFirst}), eltérés ${b.mismatch}`);
    ok(`szabad futás bot (mag ${b.seed}): a csatlakozott barát nem tűnik el`, b.joined >= 1 && b.joined <= MAX_FOLLOWERS && b.lost === 0 && b.far === 0, `csatlakozott ${b.joined}, elveszett ${b.lost}, lemaradt ${b.far}, most ${b.followers}`);
    ok(`szabad futás bot (mag ${b.seed}): nem látszik a világ széle`, b.edgeHoles === 0, `hiányzó darab a köd előtt: ${b.edgeHoles}`);
  }
  ok('szabad futás bot: ugrás-segítő működik (kő / rönk)', runs.every(b => b.jumps > 0), runs.map(b => b.jumps).join(', '));
  // a mérőeszköz ellenőrzése: fákból rakott zárt körben a botnak beragadást KELL jeleznie
  const ring = await runBot(101, 300, { stopOnStuck: true, setup: ow => { const c = ow.chunks.get('0,0'); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; c.colliders.push({ x: Math.sin(a) * 4, z: Math.cos(a) * 4, r: 0.8, h: 99, solid: true }); } } });
  ok('futó-bot: a beragadás-figyelő tényleg jelez (zárt fakör)', !!ring.stuck && ring.moved < 300, `megtett ${ring.moved}, jelzés: ${ring.stuck || 'nincs'}`);

  // 2) irányítás, ugrás, ütközők – egy világban
  const h = box(), dispose = runWorld(h, { seed: 7, manual: true }), ow = h.__ow, cv = ow.canvas, P = ow.P;
  try {
    // koppintás: oda fut, és ott megáll
    reset(ow);
    let [x, y] = aimPoint(cv, 90, 0.3); pe(cv, 'pointerdown', x, y, 1); pe(cv, 'pointerup', x, y, 1);
    const goal = P.target && { ...P.target };
    steps(ow, 0.6); const midX = P.x, kept = !!P.target;
    steps(ow, 5); const arrived = goal && Math.hypot(P.x - goal.x, P.z - goal.z) < 1.2;
    ok('koppintás: a cél megmarad, oda fut és megáll', goal && kept && midX > 2 && arrived && !P.target && P.speed < 0.5, `cél ${goal ? r1(goal.x) + ',' + r1(goal.z) : '–'}, 0,6 mp után x=${r1(midX)}, végül (${r1(P.x)}, ${r1(P.z)}), sebesség ${r1(P.speed)}`);
    // tartott ujj mozdulatlanul: végig fut, felengedésre megáll
    reset(ow);
    [x, y] = aimPoint(cv, 0); pe(cv, 'pointerdown', x, y, 1);
    const z0 = P.z; steps(ow, 3); const ran = z0 - P.z, still = !!P.target;
    pe(cv, 'pointerup', x, y, 1); steps(ow, 1);
    ok('tartott ujj: amíg lent van, fut (nem áll meg a célpontnál)', ran > 15 && still && !P.target && P.speed < 0.5, `3 mp alatt ${r1(ran)} egység, felengedés után sebesség ${r1(P.speed)}`);
    // két ujj: a második felemelése nem állítja meg, az első ujj veszi vissza az irányítást
    reset(ow);
    const [ax, ay] = aimPoint(cv, 0), [bx, by] = aimPoint(cv, 90);
    pe(cv, 'pointerdown', ax, ay, 1); steps(ow, 0.5);
    pe(cv, 'pointerdown', bx, by, 2); let x1 = P.x; steps(ow, 0.6); const east = P.x - x1;
    pe(cv, 'pointerup', bx, by, 2); let zz = P.z; steps(ow, 0.6); const north = zz - P.z, still2 = !!P.target;
    pe(cv, 'pointerup', ax, ay, 1); steps(ow, 1);
    ok('két ujj: az egyik felemelése nem állítja meg a futást', east > 2 && north > 2 && still2 && P.speed < 0.5, `keletre ${r1(east)}, utána északra ${r1(north)}`);
    // Pencil + tenyér: a Pencil irányít, a lent maradt tenyér nem
    reset(ow);
    const [wx, wy] = aimPoint(cv, 270), [nx, ny] = aimPoint(cv, 0);
    pe(cv, 'pointerdown', wx, wy, 3, 'touch'); pe(cv, 'pointerdown', nx, ny, 4, 'pen');
    zz = P.z; x1 = P.x; steps(ow, 0.7); const penNorth = zz - P.z, drift = Math.abs(P.x - x1);
    pe(cv, 'pointerup', nx, ny, 4, 'pen'); steps(ow, 1); const palmStops = !P.target && P.speed < 0.5;
    pe(cv, 'pointerup', wx, wy, 3, 'touch');
    ok('Pencil elsőbbség: a tenyér nem irányít', penNorth > 2 && drift < 1 && palmStops, `Pencil északra ${r1(penNorth)}, oldalra ${r1(drift)}, tollfelemelés után megáll: ${palmStops}`);

    // ugrás-segítő: a kő előtt magától ugrik, és átjut rajta
    const solids = ow.colliders().filter(o => o.solid);
    const clear = o => !solids.some(s => Math.abs(s.x - o.x) < s.r + 1.8 && s.z > o.z - 6 && s.z < o.z + 6);
    const rock = ow.colliders().find(o => o.rock && clear(o));
    if (rock) {
      reset(ow, rock.x, rock.z + 5); let maxY = 0, n0 = 0;
      ow.setTarget(rock.x, rock.z - 5);
      for (let i = 0; i < 90; i++) { ow.update(DT); maxY = Math.max(maxY, P.y); if (!P.grounded) n0++; }
      ok('ugrás: a követ magától átugorja', P.z < rock.z - 3 && maxY > rock.h, `kő magassága ${r1(rock.h)}, legmagasabb ugrás ${r1(maxY)}, végül z−kő = ${r1(P.z - rock.z)}`);
    } else ok('ugrás: a követ magától átugorja', false, 'nincs szabad kő a tesztvilágban');
    // rönk: kapszula alakú ütköző (oldalt nincs láthatatlan fal, a végén nem lóg ki)
    const log = ow.colliders().find(o => o.log);
    if (log) {
      reset(ow, log.x - log.az * 0.95, log.z + log.ax * 0.95); const sx = P.x, sz = P.z; ow.update(1 / 60);
      const side = Math.hypot(P.x - sx, P.z - sz);
      Object.assign(P, { x: log.x + log.ax * 1.15 - log.az * 0.2, z: log.z + log.az * 1.15 + log.ax * 0.2 }); const ex = P.x, ez = P.z; ow.update(1 / 60);
      const end = Math.hypot(P.x - ex, P.z - ez);
      ok('rönk: kapszula ütköző a rönk mentén', side < 0.01 && end > 0.05, `oldalt 0,95-re elmozdítás ${r1(side * 100) / 100}, a rönk végénél ${r1(end * 100) / 100}`);
    } else ok('rönk: kapszula ütköző a rönk mentén', false, 'nincs rönk a tesztvilágban');
    // fára koppintás: nem fut körbe a végtelenségig, szépen megáll
    const tree = ow.trees().find(t => Math.hypot(t.x, t.z) > 8);
    reset(ow, tree.x, tree.z + 6); ow.setTarget(tree.x, tree.z); steps(ow, 5);
    ok('fára koppintás: odamegy, majd megáll (nem ragad be)', !P.target && Math.hypot(P.x - tree.x, P.z - tree.z) < tree.r + 2.5 && P.speed < 0.5, `távolság a fától ${r1(Math.hypot(P.x - tree.x, P.z - tree.z))}, cél ${P.target ? 'még megvan' : 'törölve'}`);
    // a kamera és az unikornis közé kerülő lomb összemegy, utána visszanő
    const big = ow.trees().filter(t => t.s > 1.3 && Math.hypot(t.x, t.z) > 8).sort((a, b) => b.s - a.s)[0];
    if (big) {
      reset(ow, big.x, big.z - 2.2); steps(ow, 1.2); const k1 = big.k;
      reset(ow, big.x, big.z - 18); steps(ow, 1.5); const k2 = big.k;
      ok('a takaró lomb összemegy, majd visszanő', k1 < 0.5 && k2 > 0.99, `takarásban ${r1(k1 * 100) / 100}, utána ${r1(k2 * 100) / 100}`);
    }
    // barátok fordulása: mindig a rövidebb irányba
    ok('fordulás a rövidebb irányba', Math.abs(angDiff(3.0, -3.0) - (2 * Math.PI - 6)) < 1e-9 && Math.abs(angDiff(-3.1, 3.1) + (2 * Math.PI - 6.2)) < 1e-9, `${angDiff(3.0, -3.0).toFixed(3)}, ${angDiff(-3.1, 3.1).toFixed(3)}`);
    // forgatás (álló képernyő): az állapot megmarad
    const keep = { x: P.x, z: P.z }; h.style.width = '768px'; h.style.height = '1024px'; window.dispatchEvent(new Event('resize')); await wait(50); ow.update(DT); ow.render();
    ok('forgatás után megmarad a hely', Math.hypot(P.x - keep.x, P.z - keep.z) < 0.5 && Math.abs(ow.camera.aspect - 0.75) < 0.01, `képarány ${ow.camera.aspect.toFixed(2)}`);
    // teljesítmény: kevés rajzolási hívás (a barátok egy közös rajzolásban)
    reset(ow); steps(ow, 0.5); ow.render(); const st = ow.stats();
    ok('szabad futás: rajzolási hívások és háromszögek a kereten belül', st.calls <= 150 && st.triangles <= 150000, `${st.calls} hívás, ${Math.round(st.triangles / 1000)}k háromszög, ${st.pals} barát`);
  } finally {
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    dispose();
    ok('szabad futás: kilépés után nincs élő 3D-kontextus', !gl || gl.isContextLost(), gl ? 'kontextus elengedve' : 'nincs kontextus');
    h.remove();
  }

  // 3) Varázsvilág: nevezetességek, vezető fény, képes jelző, megtalálás
  for (const seed of [101, 555]) {
    const h2 = box(), finds = [], hearts = [];
    const stop = runWorld(h2, { manual: true, world: { seed, found: [], onFind: id => finds.push(id) }, heart: () => hearts.push(1) }), w = h2.__ow, Q = w.P;
    try {
      steps(w, 0.6); w.render();
      const s = w.siteAt(0, 0), d0 = Math.hypot(s.x, s.z), lm = w.landmarks().find(l => l.site.key === s.key);
      const hs = []; for (let a = 0; a < 6.28; a += 0.5) hs.push(w.heightAt(s.x + Math.sin(a) * 6, s.z + Math.cos(a) * 6) - s.y);
      const inWay = w.colliders().filter(o => !o.lm && Math.hypot(o.x - s.x, o.z - s.z) < 8.5).length;
      ok(`Varázsvilág (mag ${seed}): az első nevezetesség közel áll, sík, akadálymentes helyen`, w.seed === seed && d0 >= 36 && d0 <= 42 && !!lm && Math.max(...hs.map(Math.abs)) < 1e-6 && inWay === 0, `${s.type} ${r1(d0)} egységre; akadály a helyén: ${inWay}`);
      const g0 = w.goal(), chip0 = !w.guide.hidden && w.guide.dataset.lm === s.type, r = w.guide.getBoundingClientRect();
      const dim = [...w.album.children].filter(b => !b.classList.contains('got')).length;
      ok(`Varázsvilág (mag ${seed}): a jelző az első nevezetesség képét mutatja a képernyőn belül, az album még halvány`, g0?.key === s.key && chip0 && r.left >= 0 && r.right <= 1024 && r.top >= 0 && r.bottom <= 768 && r.width >= 56 && dim === 4, `cél: ${g0?.type}; jelző: ${w.guide.dataset.lm} (${Math.round(r.left)}, ${Math.round(r.top)}); halvány: ${dim}`);
      // a jelzőre koppintva elindul oda, és megtalálja
      const s0 = spoken(), m0 = soundMark(); w.guide.click(); await wait(250);
      let secs = 0; while (!finds.length && secs < 25) { steps(w, 0.5); secs += 0.5; }
      const busy = h2.__busy(); await wait(250); const said = window.__spoken.slice(s0);
      ok(`Varázsvilág (mag ${seed}): a jelzőre koppintva odafut és megtalálja (egy mondat az útra, egy a megtalálásra, szív, hang)`,
        finds.length === 1 && finds[0] === s.type && hearts.length === 1 && said.length === 2 && /Megtaláltad/.test(said[1]) && busy && soundLog.filter(x => x.n > m0).some(x => x.kind === 'yay') && w.album.querySelector(`[data-lm=${s.type}]`).classList.contains('got'),
        `${secs} mp; megtalálva: ${finds.join(',') || '–'}; ${said.join(' | ')}`);
      steps(w, 3);
      const g1 = w.goal(), still = Math.hypot(Q.x - s.x, Q.z - s.z);
      ok(`Varázsvilág (mag ${seed}): utána a fény egy másik, még meg nem talált fajtához visz, és a jutalomidő újra véget érhet`, !!g1 && g1.key !== s.key && g1.type !== s.type && !h2.__busy() && still < 8, `új cél: ${g1?.type}, ${r1(Math.hypot(g1.x - Q.x, g1.z - Q.z))} egységre`);
      // elfut és visszajön: nem "találja meg" még egyszer, Rozi sem mondja újra
      const s1 = spoken(); w.setTarget(s.x + 20, s.z); steps(w, 5); w.setTarget(s.x, s.z); steps(w, 6);
      ok(`Varázsvilág (mag ${seed}): visszatéréskor nincs újabb megtalálás és nincs újabb mondat`, finds.length === 1 && hearts.length === 1 && spoken() === s1, `megtalálások: ${finds.length}, új mondat: ${spoken() - s1}`);
      w.render(); const st2 = w.stats();
      ok(`Varázsvilág (mag ${seed}): a nevezetességgel együtt is a kereten belül`, st2.calls <= 150 && st2.triangles <= 150000, `${st2.calls} hívás, ${Math.round(st2.triangles / 1000)}k háromszög`);
    } finally { stop(); h2.remove(); }
  }
  // a már megtalált fajták nem ünneplődnek újra, és a mentett világ ugyanaz marad
  {
    const h3 = box(), finds = [];
    const stop = runWorld(h3, { manual: true, world: { seed: 555, found: ['kut', 'kokor', 'fa', 'kapu', 'nincs-ilyen'], onFind: id => finds.push(id) } }), w = h3.__ow;
    try {
      steps(w, 0.6);
      const s = w.siteAt(0, 0), s0 = spoken(), m0 = soundMark(); w.setTarget(s.x, s.z);
      let secs = 0; while (Math.hypot(w.P.x - s.x, w.P.z - s.z) > 4 && secs < 25) { steps(w, 0.5); secs += 0.5; }
      steps(w, 1);
      ok('Varázsvilág: ha már minden megvan, nincs újabb ünneplés, csak egy kis csengés; a fénynek akkor is van célja', finds.length === 0 && spoken() === s0 && soundLog.filter(x => x.n > m0).some(x => x.kind === 'magic') && w.found().length === 4 && !!w.goal() && [...w.album.children].every(b => b.classList.contains('got')),
        `megtalálások: ${finds.length}, mondat: ${spoken() - s0}, megvan: ${w.found().join(',')}`);
    } finally { stop(); h3.remove(); }
  }
  // 4) kaland: gyűjthető dolgok, képes számláló, ajándék
  const nearestItem = w => w.items().sort((a, b) => Math.hypot(a.x - w.P.x, a.z - w.P.z) - Math.hypot(b.x - w.P.x, b.z - w.P.z))[0];
  const fetchItem = (w, it) => { w.setTarget(it.x, it.z); let secs = 0; while (w.items().some(x => x.key === it.key) && secs < 20) { steps(w, 0.25); secs += 0.25; } return secs; };
  {
    const h4 = box(), picks = [], hearts = [];
    const stop = runWorld(h4, { manual: true, world: { seed: 101, found: [], adv: { i: 0, n: 0 }, onPick: () => picks.push(1) }, heart: () => hearts.push(1) }), w = h4.__ow;
    try {
      steps(w, 0.6); w.render();
      const r = w.advBtn.getBoundingClientRect(), pips = w.advBtn.querySelectorAll('.ow-pips i');
      ok('kaland: a sarokban a csillagszilánk képe és tizenkét üres pötty látszik (számok nélkül)', w.advBtn.dataset.item === 'szilank' && pips.length === 12 && !w.advBtn.querySelector('.on') && r.right <= 1024 && r.top >= 0 && r.height >= 56 && !/[0-9]/.test(w.advBtn.textContent) && w.items().some(i => i.key.startsWith('nyom')),
        `${w.advBtn.dataset.item}, ${pips.length} pötty, ${Math.round(r.left)}-${Math.round(r.right)}×${Math.round(r.height)}; dolgok: ${w.items().map(i => i.key).join(' ')}; szöveg: ${w.advBtn.textContent.trim()}`);
      const it = nearestItem(w), s0 = spoken(), m0 = soundMark(), secs = fetchItem(w, it);
      ok('kaland: odafut, felveszi; csak csengés szól, mondat és szív nincs, egy pötty megtelik, a profil megkapja', picks.length === 1 && w.adventure().n === 1 && spoken() === s0 && hearts.length === 0 && kinds(m0).includes('cincin') && w.advBtn.querySelectorAll('.on').length === 1,
        `${it.key} ${secs} mp alatt; felvéve: ${picks.length}; mondat: ${spoken() - s0}`);
      steps(w, 1); w.setTarget(it.x, it.z); steps(w, 3);
      ok('kaland: a felvett dolog nem jön vissza', picks.length === 1 && !w.items().some(x => x.key === it.key), `felvéve: ${picks.length}`);
      w.render(); const st = w.stats();
      ok('kaland: a gyűjthető dolgokkal együtt is a kereten belül', st.calls <= 150 && st.triangles <= 150000, `${st.calls} hívás, ${Math.round(st.triangles / 1000)}k háromszög`);
    } finally { stop(); h4.remove(); }
  }
  // az utolsó darab: Rozi egy mondata, ajándék, utána a következő kaland
  {
    const h5 = box(), gifts = [];
    const stop = runWorld(h5, { manual: true, world: { seed: 555, found: [], adv: { i: 0, n: 11 }, onPick() {}, onAdventure: () => { gifts.push(1); return { id: 'teszt' }; } } }), w = h5.__ow;
    try {
      steps(w, 0.6);
      const s0 = spoken(), m0 = soundMark(); fetchItem(w, nearestItem(w)); await wait(400);
      const said = window.__spoken.slice(s0), busy = h5.__busy();
      ok('kaland kész: ujjongás, egy mondat, egy ajándék, a jutalomidő kivár', gifts.length === 1 && said.length === 1 && /Megvan/.test(said[0]) && kinds(m0).includes('cheer') && busy, `ajándék: ${gifts.length}; ${said.join(' | ')}`);
      steps(w, 3);
      const a = w.adventure();
      ok('kaland kész: utána a következő kaland jön (virágmag, üres pöttyök)', a.i === 1 && a.n === 0 && a.item === 'mag' && w.advBtn.dataset.item === 'mag' && w.advBtn.querySelectorAll('.ow-pips i').length === a.need && !w.advBtn.querySelector('.on') && gifts.length === 1, `${a.item} ${a.n}/${a.need}`);
    } finally { stop(); h5.remove(); }
  }
  // ha ebben a körben már volt kaland-ajándék: a kaland kész marad, és a következő belépéskor jön az ajándék
  {
    const h6 = box(), picks = [];
    const stop = runWorld(h6, { manual: true, world: { seed: 555, found: [], adv: { i: 0, n: 11 }, onPick: () => picks.push(1), onAdventure: () => null } }), w = h6.__ow;
    try {
      steps(w, 0.6); fetchItem(w, nearestItem(w)); steps(w, 3);
      const a = w.adventure(), next = nearestItem(w); if (next) fetchItem(w, next);
      ok('kaland kész, de az ajándék vár: a pöttyök telve maradnak, több darab nem számít', a.pending && a.n === 12 && w.adventure().n === 12 && picks.length === 1 && w.advBtn.classList.contains('full'), `${w.adventure().n}/12, felvéve: ${picks.length}`);
    } finally { stop(); h6.remove(); }
    const h7 = box(), gifts = [];
    const stop7 = runWorld(h7, { manual: true, world: { seed: 555, found: [], adv: { i: 0, n: 12 }, onAdventure: () => { gifts.push(1); return { id: 'teszt' }; } } });
    try { await wait(2900); ok('a következő belépéskor megjön a várakozó ajándék', gifts.length === 1, `ajándék: ${gifts.length}`); } finally { stop7(); h7.remove(); }
  }
  // 5) élőhelyek: otthon rét; messzebb más táj (szín, ég, apróságok, hang, egy mondat); a fa alá ugorva megrázódik
  {
    const h8 = box(), stop = runWorld(h8, { manual: true, world: { seed: 555, found: [] } }), w = h8.__ow, P = w.P;
    try {
      const s0 = spoken(); steps(w, 8);
      ok('élőhely: a kezdőhely körül virágrét van, pillangókkal; nincs külön mondat', w.biome() === 'ret' && spoken() === s0 && w.motes().includes('lepke'), `${w.biome()}, mondat: ${spoken() - s0}, apróság: ${w.motes().length}`);
      const sky0 = w.sky(), m0 = soundMark(), s1 = spoken();
      Object.assign(P, { x: -132, z: 200, target: null }); steps(w, 12); await wait(400);
      const said = window.__spoken.slice(s1), types = w.motes();
      ok('élőhely: a Tündérerdőben más az ég, fények szállnak, egy mondat szól a nevével, és szólnak a táj hangjai', w.biome() === 'erdo' && w.sky() !== sky0 && types.filter(x => x === 'feny').length >= 10 && said.length === 1 && /Tündérerdő/.test(said[0]) && kinds(m0).some(k => ['cincin', 'hoot', 'ribbit'].includes(k)),
        `${w.biome()}, ég ${w.sky().toString(16)}, fény: ${types.filter(x => x === 'feny').length}; ${said.join(' | ')}; hangok: ${kinds(m0).join(',')}`);
      const s2 = spoken(); w.setTarget(P.x + 30, P.z); steps(w, 6); Object.assign(P, { x: -132, z: 200, target: null }); steps(w, 12); await wait(400);
      ok('élőhely: visszatéréskor nem mondja el újra', spoken() === s2, `új mondat: ${spoken() - s2}`);
      w.render(); const st = w.stats();
      ok('élőhely: az apróságokkal együtt is a kereten belül', st.calls <= 150 && st.triangles <= 150000, `${st.calls} hívás, ${Math.round(st.triangles / 1000)}k háromszög`);
      // fa megrázása: a fa mellé áll, ugrik, földet ér
      const tr = w.trees().filter(x => Math.hypot(x.x - P.x, x.z - P.z) < 25).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
      Object.assign(P, { x: tr.x + tr.r + 0.9, z: tr.z, target: null }); steps(w, 0.5);
      const m1 = soundMark(), d0 = w.motes().filter(x => x === 'drop').length; w.jump(); let secs = 0, drops = 0; while (secs < 2) { steps(w, 0.1); secs += 0.1; drops = Math.max(drops, w.motes().filter(x => x === 'drop').length); }
      ok('élőhely: a fa alá ugorva a fa megrázódik, levél pottyan, puffan', kinds(m1).includes('plop') && drops >= d0 + 5, `cseppek: ${drops}, hangok: ${kinds(m1).join(',')}`);
    } finally { stop(); h8.remove(); }
  }
  // 6) varázslények: odarohanva elugrik (egy figyelmeztető mondat), megvárva odajön, barátok lesznek, a könyvbe kerül
  {
    const h9 = box(), meets = [], hearts = [];
    const stop = runWorld(h9, { manual: true, world: { seed: 101, found: [], met: [], onMeet: id => meets.push(id) }, heart: () => hearts.push(1) }), w = h9.__ow, P = w.P;
    try {
      steps(w, 16);                                            // a kezdő mondat után legalább negyed perc csend kell
      const c = w.critters().find(x => x.key === 'otthon');
      ok('varázslény: a kezdőhely mögött ott vár a Felhőbárány', !!c && c.kind === 'barany' && !!c.mesh, c ? `${c.kind} ${r1(Math.hypot(c.x, c.z))} egységre` : 'nincs');
      // odarohan
      Object.assign(P, { x: c.x + 12, z: c.z, target: null }); steps(w, 0.5);
      const s0 = spoken(); w.setTarget(c.x, c.z); let shy = false, secs = 0;
      while (secs < 4 && !shy) { steps(w, 0.05); secs += 0.05; if (c.mode === 'shy') shy = true; }
      steps(w, 0.3); await wait(400);
      const said = window.__spoken.slice(s0);
      ok('varázslény: ha odarohan, a lény elugrik, és Rozi egyszer szól, hogy várja meg', shy && meets.length === 0 && said.length === 1 && /várd meg/.test(said[0]), `elugrott: ${shy}; ${said.join(' | ')}`);
      // elmegy, aztán visszajön, megáll és vár
      Object.assign(P, { x: c.x + 30, z: c.z, target: null }); steps(w, 3);
      Object.assign(P, { x: c.x + 7, z: c.z + 1, target: null }); steps(w, 2);
      let ringSeen = false; secs = 0; const s1 = spoken();
      while (!meets.length && secs < 10) { steps(w, 0.1); secs += 0.1; if (w.ring().visible) ringSeen = true; }
      await wait(400);
      const said2 = window.__spoken.slice(s1), busy = h9.__busy();
      ok('varázslény: ha megáll és vár, telik a gyűrű, a lény odajön; egy mondat, egy szív, barátok lettek',
        ringSeen && meets.join() === 'barany' && hearts.length === 1 && said2.length === 1 && /Megvárt a Felhőbárány/.test(said2[0]) && Math.hypot(c.x - P.x, c.z - P.z) < 2.5 && w.met().includes('barany') && w.bookBtn.classList.contains('new'),
        `${r1(secs)} mp; gyűrű: ${ringSeen}; ${said2.join(' | ')}; távolság ${r1(Math.hypot(c.x - P.x, c.z - P.z))}`);
      // Varázskönyv
      w.bookBtn.click();
      const cards = [...w.bookPage.querySelectorAll('.ow-bk')], got = cards.filter(b => b.classList.contains('got')).map(b => b.dataset.cr || b.dataset.lm);
      const tiny = cards.filter(b => b.getBoundingClientRect().width < 56).length;
      ok('Varázskönyv: kinyílik, a Felhőbárány színes, a többi még árnyék; kilenc nagy kártya', !w.bookPage.hidden && cards.length === 9 && got.join() === 'barany' && tiny === 0 && !w.bookBtn.classList.contains('new'), `megvan: ${got.join(',')}; kicsi: ${tiny}`);
      const s2 = spoken(); w.bookPage.querySelector('[data-cr=tunder]').click(); await wait(300);
      const s3 = spoken(); w.bookPage.querySelector('[data-cr=barany]').click(); await wait(300);
      w.bookPage.querySelector('.ow-bookclose').click();
      ok('Varázskönyv: koppintásra megmondja, ki az (vagy hogy még nem találkoztunk), és bezárható', /még nem találkoztunk/.test(window.__spoken[s2] || '') && /Felhőbárány/.test(window.__spoken[s3] || '') && w.bookPage.hidden, `${window.__spoken.slice(s2).join(' | ')}`);
      w.render(); const st = w.stats();
      ok('varázslény: a lényekkel együtt is a kereten belül', st.calls <= 150 && st.triangles <= 150000, `${st.calls} hívás, ${Math.round(st.triangles / 1000)}k háromszög`);
    } finally { stop(); h9.remove(); }
  }
  // a régi barát hamar odajön, mondat és szív nélkül
  {
    const h10 = box(), meets = [], hearts = [];
    const stop = runWorld(h10, { manual: true, world: { seed: 101, found: [], met: ['barany'], onMeet: id => meets.push(id) }, heart: () => hearts.push(1) }), w = h10.__ow, P = w.P;
    try {
      steps(w, 1); const c = w.critters().find(x => x.key === 'otthon');
      Object.assign(P, { x: c.x + 7, z: c.z + 1, target: null }); steps(w, 0.5);
      const s0 = spoken(), m0 = soundMark(); let secs = 0; while (c.mode !== 'stay' && secs < 6) { steps(w, 0.1); secs += 0.1; }
      await wait(300);
      ok('varázslény: a régi barát hamar odajön; csak a hangja szól, nincs új mondat és szív', c.mode === 'stay' && secs < 3.5 && meets.length === 0 && hearts.length === 0 && spoken() === s0 && kinds(m0).includes('baa'), `${r1(secs)} mp; mondat: ${spoken() - s0}`);
    } finally { stop(); h10.remove(); }
  }
}

// --- minijátékok: a 6.2-es lista géppel ellenőrizhető része ---
// indul és kilép hiba nélkül; kilépés után nincs élő 3D-kontextus és nincs új hang-kontextus; forgatás után is fut;
// szabad játékban Rozi ritkán szól; plusz játékonként a javított hibák ellenőrzése.
const spoken = () => window.__spoken.length;
const kinds = n => soundLog.filter(x => x.n > n).map(x => x.kind);
const tinyButtons = h => [...h.querySelectorAll('button')].filter(b => { const q = b.getBoundingClientRect(); return q.width > 0 && q.height > 0 && (q.width < 56 || q.height < 56); }).map(b => `${b.className.split(' ')[0]} ${Math.round(b.getBoundingClientRect().width)}×${Math.round(b.getBoundingClientRect().height)}`);
async function lifecycle(ok, name, load, { opts = {}, during, settle = 700 } = {}) {
  const errs = [], onErr = e => errs.push(e.message || String(e.reason?.message || e.reason));
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
  const h = box(); let dispose = null, gls = [], tiny = [];
  try {
    const mod = await load();
    dispose = mod.run(h, opts);
    await wait(settle);
    if (during) await during(h);
    tiny = tinyButtons(h);                                          // ujjbarát érintési cél: minden látható gomb legalább 56 px
    h.style.width = '768px'; h.style.height = '1024px'; window.dispatchEvent(new Event('resize')); await wait(250);   // forgatás (álló)
    gls = [...h.querySelectorAll('canvas')].map(c => c.getContext('webgl2') || c.getContext('webgl')).filter(Boolean);
  } catch (e) { errs.push(e.stack || e.message); }
  try { dispose?.(); } catch (e) { errs.push('kilépés: ' + e.message); }
  await wait(400);                                                // kilépés után se fusson semmi hibára
  window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr);
  ok(`${name}: indul, forgatható, kilép hiba nélkül; utána nincs élő 3D-kontextus`, errs.length === 0 && gls.every(gl => gl.isContextLost()), errs.join(' · ') || `${gls.length} 3D-vászon, mind elengedve`);
  ok(`${name}: minden gomb legalább 56 px`, !tiny.length, tiny.join(', ') || 'rendben');
  h.remove();
}

export async function testAvatarWorld(ok) {
  const h = box(), dispose = runWorld(h, { seed: 3, manual: true, avatar: LOOK }), ow = h.__ow;
  try {
    steps(ow, 0.5); ow.render();
    const u = ow.player();
    ok('szabad futás: a játékos a saját, felöltöztetett unikornisa (a barátokkal közös rajzolásban)', wears(u, LOOK) && ow.stats().calls <= 150, `${u?.userData.parts.length} alkatrész (alap: ${nParts({})}), ${ow.stats().calls} hívás`);
  } finally { dispose(); h.remove(); }
  const h2 = box(), d2 = runWorld(h2, { seed: 3, manual: true }), u2 = h2.__ow.player();
  ok('szabad futás: öltözet nélkül az alap unikornis fut', !!u2?.userData.avatar && u2.userData.parts.length === nParts({}), `${u2?.userData.parts.length} alkatrész`);
  d2(); h2.remove();
}

export async function testMinigames(ok) {
  audio();                                                        // a közös hangmotor már él (ezt nem számoljuk)
  const Orig = window.AudioContext; let made = 0;
  window.AudioContext = class extends Orig { constructor(...a) { super(...a); made++; } };   // új hang-kontextus számlálása
  try {
    // Barátom: egy 3D-színpad a választó és a gondozás között; ünnepléskor az állat a helyén marad; kevés beszéd
    await lifecycle(ok, 'Barátom', () => import('../js/rewards/pet.js'), {
      opts: { avatar: LOOK },
      during: async h => {
        const P = h.__pet, s0 = spoken();
        P.choose(1); await wait(300);
        const cv1 = [...h.querySelectorAll('canvas.stage3d')];
        const tools = [...h.querySelectorAll('.pet-tool')], back = h.querySelector('.pet-back');
        ok('Barátom: az eszközök és a „másik barát" gomb saját ikont kapnak (nem ugyanaz a nyíl, mint a kilépés), és legalább 56 px-esek',
          tools.length === 3 && tools.every(b => b.querySelector('svg.ico')) && back.querySelector('svg.ico') && !back.innerHTML.includes('M52 32H14') && !tinyButtons(h).length, tinyButtons(h).join(', ') || 'rendben');
        const before = P.animalRect(); P.celebrate(); await wait(350); const mid = P.animalRect();
        ok('Barátom: ünnepléskor az állat a helyén marad (nem ugrik a sarokba)', Math.abs(mid.left - before.left) < 3 && Math.abs(mid.top - before.top) < 3 && !h.querySelector('.joy'), `elmozdulás ${Math.round(mid.left - before.left)}, ${Math.round(mid.top - before.top)} px`);
        const s1 = spoken(); P.tool('pet'); await wait(80); P.tool('ball'); await wait(80); P.tool('brush'); await wait(80);
        const chatter = spoken() - s1;
        P.back(); await wait(200); P.choose(3); await wait(300);
        const cv2 = [...h.querySelectorAll('canvas.stage3d')];
        ok('Barátom: egy közös 3D-színpad (váltáskor nincs új WebGL-kontextus)', cv1.length === 1 && cv2.length === 1 && cv1[0] === cv2[0], `vásznak: ${cv1.length} → ${cv2.length}, ugyanaz: ${cv1[0] === cv2[0]}`);
        ok('Barátom: eszközváltáskor nem beszél folyton (15 mp-es korlát)', chatter === 0, `${chatter} mondat három gyors váltásra · ${window.__spoken.slice(s0).join(' | ')}`);
        P.back(); await wait(200);
        const nFriends = h.querySelectorAll('.pet-friend').length, uniBtn = [...h.querySelectorAll('.pet-friend')].findIndex(b => b.textContent.includes('🦄'));
        P.choose(uniBtn); await wait(400);
        const m = P.model(), cv3 = [...h.querySelectorAll('canvas.stage3d')], inCrowd = P.crowd()?.size === 1;
        const r6 = P.animalRect(); P.celebrate(); await wait(500);
        P.back(); await wait(200);
        ok('Barátom: a saját unikornis is választható, a mostani ruhájában (közös 3D-színpadon)', nFriends === 7 && uniBtn === 6 && wears(m, LOOK) && inCrowd && cv3.length === 1 && cv3[0] === cv1[0] && P.crowd()?.size === 0 && r6.width > 0,
          `barátok: ${nFriends}, unikornis helye: ${uniBtn}, alkatrész: ${m?.userData.parts.length}, rajzolóban: ${inCrowd} → ${P.crowd()?.size}, vásznak: ${cv3.length}`);
      },
    });
    // Hami-adagoló: szabad játékban legfeljebb 15 mp-enként egy mondat
    await lifecycle(ok, 'Hami-adagoló', () => import('../js/rewards/healthy.js'), {
      settle: 900,
      during: async h => {
        const H = h.__hd, s0 = spoken(); let feeds = 0;
        for (let k = 0; k < 5; k++) { if (!H.current()) H.dispense(); await wait(60); if (H.current()) { await H.feed(k % 4); feeds++; } await wait(80); }
        const extra = spoken() - s0;
        ok('Hami-adagoló: etetés közben Rozi nem beszél minden falatnál', feeds >= 4 && extra <= 1, `${feeds} adag, ${extra} új mondat · ${window.__spoken.slice(s0).join(' | ')}`);
      },
    });
    // Felhővár-verseny: kevés rajzolási hívás, visszaszámlálás hanggal (felirat csak váltáskor), ünneplés együtt
    await lifecycle(ok, 'Felhővár-verseny', () => import('../js/rewards/race.js'), {
      settle: 100, opts: { avatar: LOOK },
      during: async h => {
        const R = h.__race, l0 = soundMark(); let writes = 0;
        ok('verseny: a játékos a saját, felöltöztetett unikornisa', wears(R.me, LOOK), `${R.me?.userData.parts.length} alkatrész (alap: ${nParts({})})`);
        Object.assign(R.S, { phase: 'ready', countdown: 3.2, shown: null });   // a visszaszámlálás elölről (a saját ciklusa közben már elindult)
        const mo = new MutationObserver(m => { writes += m.length; }); mo.observe(h.querySelector('.race-center'), { childList: true, subtree: true, characterData: true });
        for (let i = 0; i < 70; i++) R.step(1 / 20);              // 3,5 mp visszaszámlálás
        await wait(0); mo.disconnect();
        const k = kinds(l0), beeps = k.filter(x => x === 'beep').length, gos = k.filter(x => x === 'go').length;
        ok('verseny: visszaszámlálás hanggal, a felirat csak váltáskor íródik', beeps === 3 && gos === 1 && writes <= 10, `csippanás ${beeps}, rajt ${gos}, DOM-írás ${writes}`);
        R.render(); const info = R.info();
        ok('verseny: kevés rajzolási hívás (példányosított díszlet)', info.calls <= 120, `${info.calls} hívás, ${Math.round(info.triangles / 1000)}k háromszög`);
        const l1 = soundMark(); R.jump(); for (let i = 0; i < 20; i++) R.step(1 / 20);
        R.S.me.z = R.LEN - 0.05; R.S.rv.z = R.LEN - 15; R.step(1 / 20);
        const busyAfter = h.__busy(), k1 = kinds(l1);
        for (let i = 0; i < 70; i++) R.step(1 / 20);              // a célban egymás felé fordulnak
        const a1 = R.S.me.ang, a2 = R.S.rv.ang;
        ok('verseny: ugrás, pata és ünneplés hangja; a célban együtt ünnepelnek', k1.includes('boing') && k1.includes('step') && k1.includes('cheer') && R.S.phase === 'done' && !busyAfter && Math.abs(a1 + Math.PI / 2) < 0.1 && Math.abs(a2 - Math.PI / 2) < 0.1, `hangok: ${[...new Set(k1)].join(',')}; fázis ${R.S.phase}; foglalt ${busyAfter}; szögek ${a1.toFixed(2)}, ${a2.toFixed(2)}`);
      },
    });
    // Szivárványösvény: bevezető (lassítás a mozdulatig), húzás-mozdulatok, autopilóta hosszú futás, életek, csillag- és almaélet, célkapu
    await lifecycle(ok, 'Szivárványösvény', () => import('../js/rewards/runner.js'), {
      settle: 100, opts: { avatar: LOOK, manual: true, runner: { best: 0, learned: false }, friends: ['bunny', 'dog', 'duck', 'frog', 'hen', 'cow'], runnerLearned: () => { window.__rnLearned = (window.__rnLearned || 0) + 1; } },
      during: async h => {
        const R = h.__runner, S = R.S, hintEl = h.querySelector('.rn-hint'), s0 = spoken(); window.__rnLearned = 0;
        ok('Szivárványösvény: a játékos a saját, felöltöztetett unikornisa', wears(R.me, LOOK), `${R.me?.userData.parts.length} alkatrész`);
        ok('Szivárványösvény: csak a gyerek kertjének részei és lakói (Ausztrália, Afrika még nincs)', R.bios.join() === 'kert,to,tanya', R.bios.join());
        // bevezető: minden leckénél megáll az idő, amíg a mozdulat meg nem történik; élet nem fogy
        const seen = []; let minTs = 1, wait0 = 0;
        for (let t = 0; t < 150 && S.learn; t += 1 / 30) {
          if (!hintEl.hidden) { minTs = Math.min(minTs, S.tscale); if ((wait0 += 1 / 30) > 0.5) { const k = hintEl.className.split(' ')[1]; seen.push(k); if (k === 'jump') R.jump(); else if (k === 'duck') R.duck(); else R.lane(S.lane === 1 ? -1 : 1); wait0 = 0; await wait(200); } }
          R.step(1 / 30);
        }
        const taught = window.__spoken.slice(s0).join(' | ');
        ok('Szivárványösvény: a bevezető mozdulatonként tanít (lassít, megvárja), élet nem fogy, a profil megjegyzi', !S.learn && seen.join() === 'jump,jump,lane,lane,duck,duck' && minTs < 0.2 && S.lives === 3 && window.__rnLearned === 1
          && /Koppints/.test(taught) && /oldalra/.test(taught) && /lefelé/.test(taught), `${seen.join(',')}; leglassabb ${minTs.toFixed(2)}; élet ${S.lives}; mentve ${window.__rnLearned}; ${taught.slice(0, 160)}`);
        // mozdulatok ujjal: húzás jobbra, balra, lefelé, felfelé, koppintás
        const root = h.querySelector('.runner'), r = root.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const swipe = (dx, dy) => { pe(root, 'pointerdown', cx, cy, 7); pe(root, 'pointermove', cx + dx / 2, cy + dy / 2, 7); pe(root, 'pointermove', cx + dx, cy + dy, 7); pe(root, 'pointerup', cx + dx, cy + dy, 7); };
        const settle = () => { for (let i = 0; i < 40; i++) R.step(1 / 30); };
        R.obstacles.splice(0).forEach(o => o.mesh.parent?.remove(o.mesh)); S.nextGen = S.s + 200; settle();
        const l0 = S.lane; swipe(120, 8); const l1 = S.lane; swipe(-120, 5); swipe(-120, 5); const l2 = S.lane; settle();
        swipe(6, 120); const ducked = S.duck > 0; settle();
        swipe(4, -120); const jumped = !S.grounded; settle();
        pe(root, 'pointerdown', cx, cy, 8); pe(root, 'pointerup', cx + 3, cy, 8); const tapped = !S.grounded; settle();
        ok('Szivárványösvény: húzás jobbra/balra = sávváltás, lefelé = lebukás, felfelé és koppintás = ugrás', l1 === l0 + 1 && l2 === -1 && ducked && jumped && tapped, `sáv ${l0}→${l1}→${l2}, lebukás ${ducked}, ugrás ${jumped}, koppintás ${tapped}`);
        // autopilóta 2 percig: jó mozdulat időben → messzire jut; a nehézség beáll (sebesség legfeljebb 11 m/s)
        let maxV = 0;
        S.nextGen = S.s + 20;
        for (let t = 0; t < 130; t += 1 / 30) {
          const o = R.obstacles.filter(q => q.s > S.s + 0.2 && (q.lane == null || q.lane === S.lane)).sort((a, b) => a.s - b.s)[0];
          if (o) { const tt = (o.s - S.s) / Math.max(1, S.v);
            if (o.kind === 'jump' && tt < 0.3 && S.grounded) R.jump();
            else if (o.kind === 'duck' && tt < 0.35 && S.duck <= 0) R.duck();
            else if (o.kind === 'block' && tt < 0.8) { const blocked = new Set(R.obstacles.filter(q => q.kind === 'block' && Math.abs(q.s - o.s) < 1).map(q => q.lane)); const free = [-1, 0, 1].filter(l => !blocked.has(l)).sort((a, b) => Math.abs(a - S.lane) - Math.abs(b - S.lane))[0]; if (free != null) R.lane(Math.sign(free - S.lane)); } }
          R.step(1 / 30); maxV = Math.max(maxV, S.v);
        }
        R.render(); const info = R.info();
        ok('Szivárványösvény: jó mozdulatokkal messzire jut (minden minta teljesíthető), a sebesség beáll; kevés rajzolási hívás', S.s > 1200 && S.hits <= 1 && maxV <= 11.01 && maxV > 10.5 && info.calls <= 60 && info.triangles < 200000 && R.npcs.length > 0,
          `${Math.floor(S.s)} m, ütközés ${S.hits}, csúcssebesség ${maxV.toFixed(2)}, ${info.calls} hívás, ${Math.round(info.triangles / 1000)}k háromszög, állatok ${R.npcs.map(n => n.id).join(',')}`);
        // életek: 100 csillag = +1 élet, aranyalma = +1, legfeljebb 5; ütközésre fogy, a végén kártya, a futás nem foglalt
        S.lives = 3; S.starsRun = 99; S.nextGen = S.s + 400; R.obstacles.splice(0).forEach(o => o.mesh.parent?.remove(o.mesh));
        R.stars.push({ s: S.s + 2, lane: S.lane, y: 1.0, taken: false }); for (let i = 0; i < 15; i++) R.step(1 / 30);
        const afterStars = S.lives;
        for (let k = 0; k < 3; k++) { R.addObstacle(S.s + 3, 'block', S.lane); S.inv = 0; for (let i = 0; i < 20; i++) R.step(1 / 30); }
        const l3 = soundMark(); S.inv = 0; R.addObstacle(S.s + 3, 'block', S.lane); for (let i = 0; i < 20; i++) R.step(1 / 30);
        const card = h.querySelector('.race-card'), again = card?.querySelector('.again');
        ok('Szivárványösvény: 100 csillag egy életet ad; ütközésre fogy az élet; a végén kedves kártya, a futás nem foglal', afterStars === 4 && S.lives === 0 && S.phase === 'end' && !h.__busy() && !!again && kinds(l3).includes('bump'),
          `csillag után ${afterStars} élet, most ${S.lives}, ${S.phase}, foglalt: ${h.__busy()}, kártya: ${!!card}`);
        // újra: tiszta lap, a bevezető már nincs; a játékidő vége célkaput hoz, ott ünnepléssel ér véget
        again.click(); for (let i = 0; i < 60; i++) R.step(1 / 30);
        const fresh = S.lives === 3 && S.phase === 'run' && !S.learn && S.s < 20;
        h.__soon(); const gateAt = S.gateS;
        for (let t = 0; t < 30 && S.phase !== 'end'; t += 1 / 30) { const o = R.obstacles.find(q => q.s > S.s && q.s - S.s < 3 && (q.lane == null || q.lane === S.lane)); if (o) { if (o.kind === 'jump') R.jump(); else if (o.kind === 'duck') R.duck(); else R.lane(S.lane === 1 ? -1 : 1); } R.step(1 / 30); }
        await wait(400);
        ok('Szivárványösvény: újrakezdve nincs bevezető; a játékidő vége előtt célkapu jön, ott ünnepléssel ér véget', fresh && gateAt > 50 && S.ended === 'goal' && !h.__busy() && /Célba értél/.test(window.__spoken.slice(-3).join(' ')),
          `újra: ${fresh}; kapu ${Math.round(gateAt)} m, vége: ${S.ended}, ${window.__spoken.slice(-1)[0]}`);
      },
    });
    await lifecycle(ok, 'Buborékpukkasztás', () => import('../js/rewards/bubbles.js'));
    await lifecycle(ok, 'Csillagfogó cica', () => import('../js/rewards/foodcatch.js'));
    await lifecycle(ok, 'Unikornis-öltöztető', () => import('../js/rewards/dressup.js'), {
      during: async h => {
        const D = h.__dress, view = h.querySelector('.du-view'), r = view.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const rot0 = D.rot();
        pe(view, 'pointerdown', x, y, 5); for (let k = 1; k <= 5; k++) pe(view, 'pointermove', x + k * 30, y, 5); pe(view, 'pointerup', x + 150, y, 5);
        const turned = D.rot() - rot0;
        h.querySelector('.du-zoom').click(); const z1 = D.zoom(); await wait(300); h.querySelector('.du-zoom').click(); const z2 = D.zoom();
        h.querySelector('.du-tab[data-t="test"]').click(); await wait(20);
        const was = D.sel().body, pick = [...h.querySelectorAll('.du-opt[data-k="body"]:not(.locked):not(.sel)')][2], m0 = D.model();
        pick.click(); await wait(50);
        const changed = D.sel().body === pick.dataset.i && D.model() !== m0 && h.querySelector('.du-opt[data-k="body"].sel')?.dataset.i === pick.dataset.i;   // a gombsor újrarajzolódik
        h.querySelector(`.du-opt[data-k="body"][data-i="${was}"]`).click(); await wait(50);
        D.render(); const calls = D.calls(), height = D.height();
        ok('öltöztető 3D: ujjal forgatható, nagyítható, választásra rögtön átöltözik; kevés rajzolási hívás', turned > 1.5 && z1 === 1 && z2 === 0 && changed && D.sel().body === was && calls <= 20 && height > 2 && height < 2.5,
          `fordulás ${turned.toFixed(2)} rad, nagyítás ${z1}→${z2}, átöltözött: ${changed}, hívások ${calls}, magasság ${height.toFixed(2)}`);
        const tabsIc = h.querySelectorAll('.du-tab svg.ico').length, nTabs = h.querySelectorAll('.du-tab').length;
        h.querySelector('.du-tab[data-t="matrica"]').click(); await wait(20);
        const stk = [...h.querySelectorAll('.du-opt[data-k="stickers"]')].every(b => b.querySelector('svg'));
        ok('öltöztető: a fülek és a matricák saját rajzot mutatnak, minden gomb legalább 56 px', tabsIc === nTabs && nTabs === 11 && stk && !tinyButtons(h).length,
          `ikonos fülek ${tabsIc}/${nTabs}, matricák rajzzal: ${stk}; kicsi: ${tinyButtons(h).join(', ') || '–'}`);
      },
    });
    // Sparkhorn-keret: betöltés után eltűnik a kártya; hálózat nélkül kedves hibaüzenet és Újra gomb
    await lifecycle(ok, 'Sparkhorn-keret', () => import('../js/rewards/sparkhorn.js'), {
      opts: { src: './blank.html', wait: 3000, avatar: LOOK }, settle: 800,
      during: async h => {
        const st = h.__spark.state();
        let saved = null; try { saved = JSON.parse(localStorage.getItem(SPARK_KEY)); } catch (e) {}
        ok('Sparkhorn-keret: a saját unikornis színei a közös kulcsba kerülnek (csak színek, név nélkül)', JSON.stringify(saved) === JSON.stringify(sparkPalette(LOOK)) && window.__memStorage === true, `${localStorage.getItem(SPARK_KEY)}`);
        // a jutalomidő vége kivárja a futó kört: a keretben futó játék busy() jelzését olvassuk
        const fw = h.querySelector('iframe').contentWindow, idle = h.__busy();
        fw.__sparkhorn = { busy: () => true }; const running = h.__busy();
        fw.__sparkhorn = { busy: () => { throw new Error('teszt'); } }; const broken = h.__busy();
        delete fw.__sparkhorn;
        ok('Sparkhorn-keret: a jutalomidő vége kivárja a futó kört', idle === false && running === true && broken === false, `nincs kör: ${idle}, fut: ${running}, hibás jelzés: ${broken}`);
        Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
        const s0 = spoken(); h.__spark.reload(); await wait(100);
        const st2 = h.__spark.state(), retry = !h.querySelector('.spark-retry').hidden;
        delete navigator.onLine;
        ok('Sparkhorn-keret: betöltéskor eltűnik a kártya; net nélkül szól és van Újra gomb', st === 'loaded' && st2 === 'error' && retry && spoken() - s0 === 1, `betöltve: ${st}; net nélkül: ${st2}, újra gomb: ${retry}`);
      },
    });
    ok('jutalomjátékok: egyik sem nyit saját hang-kontextust', made === 0, `${made} új AudioContext`);
  } finally { window.AudioContext = Orig; }
}
