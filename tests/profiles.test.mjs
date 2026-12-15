// Profilok és mentés (Node): node --test tests/profiles.test.mjs
// A tároló itt egy memóriában élő ál-localStorage; a nevek kitalált tesztnevek.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openProfiles, MARKS } from '../js/progress.js';

class FakeStorage {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  dump() { return JSON.stringify([...this.m.entries()].sort()); }
}
const OLD = 'csillagkert_v1', DRESS = 'csillagkert_dress_v1';
const oldSave = JSON.stringify({ total: 37, meter: 4, done: { szamol: 12, allat: 5 }, seen: { 'count|7': 1700000000000, 'feed-bunny-répa': 1700000001000 }, gifts: ['head:crown'], friends: ['panda'], rewardsDone: 2, name: 'Teszt Elek', nameAsked: true, introDone: true, rewardMinutes: 6, perReward: 7, voiceURI: 'hang-1', speechVol: 2, feedGap: 3, sinceFeed: 1, v2: true });
const oldDress = JSON.stringify({ body: 'c3', mane: 'rainbow', stickers: ['star'] });

test('régi mentés: az 1. profil lesz belőle, semmi nem vész el, a régi kulcs érintetlen marad', () => {
  const st = new FakeStorage({ [OLD]: oldSave, [DRESS]: oldDress });
  const p = openProfiles(st);
  assert.equal(p.ready(), true); assert.equal(p.id(), 'p1'); assert.equal(p.list().length, 1);
  const s = p.get(), o = JSON.parse(oldSave);
  for (const k of ['total', 'meter', 'rewardsDone', 'name', 'nameAsked', 'introDone', 'rewardMinutes', 'perReward', 'feedGap', 'sinceFeed']) assert.deepEqual(s[k], o[k], k);
  assert.deepEqual(s.done, o.done); assert.deepEqual(s.seen, o.seen); assert.deepEqual(s.friends, o.friends);
  // ajándékok: a régi szabály szerint 1 megnyert + 37/20 = 1 csillagos = 2 darab, név szerint; a 20-as csillag-ajándék kifizetettnek számít
  assert.deepEqual(s.owned, ['head:crown', 'wing:rainbow']); assert.equal(s.starGifts, 1); assert.equal(s.gifts, undefined);
  assert.equal(s.hearts, 1);                                                         // a megetetett panda: egy jó tett
  assert.deepEqual(s.dress, JSON.parse(oldDress));                                  // a ruhatár a profilba költözött
  assert.deepEqual(p.device.get(), { voiceURI: 'hang-1', speechVol: 2 });           // a hang az eszköz beállítása lett
  assert.equal(s.voiceURI, undefined);
  assert.equal(st.getItem(OLD), oldSave); assert.equal(st.getItem(DRESS), oldDress);  // biztonsági másolat, bájtra azonos
  // másodszorra sem lesz belőle két profil, és az időközben szerzett csillag megmarad
  p.addStar('szamol', 'count|9');
  const again = openProfiles(st);
  assert.equal(again.list().length, 1); assert.equal(again.get().total, 38); assert.equal(st.getItem(OLD), oldSave);
});

test('nagyon régi mentés ("seen" és v2 nélkül): üres látott-lista, 10 csillagos jutalom, a csillagok megmaradnak', () => {
  const raw = JSON.stringify({ total: 5, meter: 2, index: 7, sp: { a: 1 }, perReward: 3, name: 'Minta' });
  const st = new FakeStorage({ [OLD]: raw }), s = openProfiles(st).get();
  assert.equal(s.total, 5); assert.equal(s.meter, 2); assert.deepEqual(s.seen, {}); assert.equal(s.perReward, 10);
  assert.equal(s.index, undefined); assert.equal(s.sp, undefined); assert.deepEqual(s.friends, []); assert.equal(s.name, 'Minta');
  assert.equal(st.getItem(OLD), raw);
});

test('sérült vagy hiányzó régi mentés: tiszta lappal indul, a sérült adatot nem írja felül', () => {
  const st = new FakeStorage({ [OLD]: '{"total": 12, "met' });
  const p = openProfiles(st);
  assert.equal(p.ready(), true); assert.equal(p.get().total, 0); assert.equal(st.getItem(OLD), '{"total": 12, "met');
  const empty = openProfiles(new FakeStorage());
  assert.equal(empty.ready(), true); assert.equal(empty.list().length, 1); assert.equal(empty.get().total, 0); assert.equal(empty.get().mark, MARKS[0]);
});

test('sérült profil-lista: a tárolt profilokból újraépül, soha nem indul üresen', () => {
  const st = new FakeStorage({ [OLD]: oldSave });
  const p = openProfiles(st), second = p.create({ name: 'Minta Kata', age: 6 });
  p.use(second); p.addStar('rajz', 'x'); p.addStar('rajz', 'y');
  for (const broken of ['nem json', JSON.stringify({ v: 1, ids: ['p9'], active: 'p9' }), JSON.stringify({ v: 1, ids: ['p1'], active: 'p1' }), '[]']) {
    st.setItem('csillagkert:profiles', broken);
    const q = openProfiles(st), list = q.list();
    assert.deepEqual(list.map(x => x.id), ['p1', 'p2'], broken);
    assert.deepEqual(list.map(x => x.total), [37, 2], broken);
  }
  st.setItem('csillagkert:p:p2', '{"total": 9, "fri');                               // egy profil adata sérült: a többi rendben marad
  const q = openProfiles(st);
  assert.equal(q.list().find(x => x.id === 'p1').total, 37);
  q.use('p2'); assert.equal(q.get().total, 0);
  assert.equal(st.getItem('csillagkert:p:p2:serult'), '{"total": 9, "fri');          // a sérült adat félretéve megmarad
});

test('két gyerek: külön csillagok, kert, látott feladatok és ruhatár; újratöltés után is', () => {
  const st = new FakeStorage({ [OLD]: oldSave, [DRESS]: oldDress });
  const a = openProfiles(st), id2 = a.create({ name: 'Minta Kata', age: 6 });
  const firstBefore = st.getItem('csillagkert:p:p1');
  assert.equal(a.list().find(x => x.id === id2).mark !== a.get().mark, true);         // más jelet kap
  const b = openProfiles(st);                                                        // újratöltés: két gyereknél választani kell
  assert.equal(b.ready(), false); assert.equal(b.get().total, 0);
  b.set({ total: 99 }); assert.equal(st.getItem('csillagkert:p:p1'), firstBefore);   // választás előtt semmi nem íródik
  assert.equal(b.use(id2), true);
  b.addStar('allat', 'feed-cat-hal'); b.addFriend('fox'); b.set({ dress: { body: 'c5' } }); b.rewardGift({ gift: null, hearts: {} }, 'race');
  assert.equal(st.getItem('csillagkert:p:p1'), firstBefore);                         // az első gyerek adata bájtra változatlan
  const c = openProfiles(st);
  c.use('p1'); assert.equal(c.get().total, 37); assert.deepEqual(c.get().friends, ['panda']); assert.deepEqual(c.get().dress, JSON.parse(oldDress));
  c.use(id2); assert.equal(c.get().total, 1); assert.deepEqual(c.get().friends, ['fox']); assert.deepEqual(c.get().dress, { body: 'c5' }); assert.deepEqual(c.get().owned, ['head:crown']);
  c.use('p1'); assert.deepEqual(c.get().owned, ['head:crown', 'wing:rainbow']); c.use(id2);
  assert.deepEqual(Object.keys(c.get().seen), ['feed-cat-hal']); assert.equal(c.get().age, 6); assert.equal(c.get().name, 'Minta Kata');
  assert.equal(c.use('p77'), false);
});

test('két megnyitott lap: mindegyik a saját gyerekébe ment, akkor is, ha a másik lap közben váltott', () => {
  const st = new FakeStorage({ [OLD]: oldSave });
  const tabA = openProfiles(st), id2 = tabA.create({ name: 'Minta Kata' });
  const tabB = openProfiles(st); tabB.use(id2);                                     // a másik lap a második gyerekre vált
  tabA.addStar('szamol', 'a'); tabB.addStar('rajz', 'b'); tabA.addStar('szamol', 'c');
  const check = openProfiles(st);
  check.use('p1'); assert.equal(check.get().total, 39);
  check.use(id2); assert.equal(check.get().total, 1);
});

test('törlés: az utolsó gyerek nem törölhető; a törölt gyerek eltűnik, a másik megmarad', () => {
  const st = new FakeStorage({ [OLD]: oldSave });
  const p = openProfiles(st);
  assert.equal(p.remove('p1'), false);
  const id2 = p.create({ name: 'Minta Kata' });
  assert.equal(p.remove(id2), true); assert.equal(st.getItem('csillagkert:p:' + id2), null);
  assert.deepEqual(p.list().map(x => x.id), ['p1']); assert.equal(p.get().total, 37);
  assert.equal(openProfiles(st).ready(), true);
  assert.equal(p.remove('p5'), false);
});

test('újrakezdés: a csillagok és a kert törlődnek, a név, a jel és az életkor megmarad', () => {
  const p = openProfiles(new FakeStorage({ [OLD]: oldSave }));
  p.set({ age: 6, mark: MARKS[3] }); p.reset();
  const s = p.get();
  assert.equal(s.total, 0); assert.deepEqual(s.friends, []); assert.deepEqual(s.seen, {}); assert.equal(s.dress, null);
  assert.equal(s.name, 'Teszt Elek'); assert.equal(s.age, 6); assert.equal(s.mark, MARKS[3]); assert.equal(s.perReward, 7);
});

test('mentés fájlba és visszatöltés: másik eszközön ugyanaz az állás jön vissza, mindig új gyerekként', () => {
  const src = openProfiles(new FakeStorage({ [OLD]: oldSave, [DRESS]: oldDress }));
  const file = JSON.parse(JSON.stringify(src.exportData()));                         // ahogy a fájlból visszaolvasnánk
  assert.equal(file.app, 'csillagkert'); assert.equal(file.kind, 'profil');
  const st = new FakeStorage(), dst = openProfiles(st), before = st.getItem('csillagkert:p:p1');
  const id = dst.importData(file);
  assert.equal(id, 'p2'); assert.equal(st.getItem('csillagkert:p:p1'), before);      // a meglévő gyereket nem írja felül
  dst.use(id);
  const a = src.get(), b = dst.get();
  for (const k of ['total', 'meter', 'rewardsDone', 'name', 'rewardMinutes', 'perReward', 'age', 'introDone']) assert.deepEqual(b[k], a[k], k);
  assert.deepEqual(b.done, a.done); assert.deepEqual(b.seen, a.seen); assert.deepEqual(b.friends, a.friends); assert.deepEqual(b.dress, a.dress);
  for (const k of ['owned', 'starGifts', 'hearts', 'gold']) assert.deepEqual(b[k], a[k], k);
  assert.notEqual(b.mark, openProfiles(st).list()[0].mark);                          // nem kap azonos jelet a meglévővel
  assert.equal(dst.importData(file), 'p3');                                          // kétszer betöltve két külön gyerek
});

test('visszatöltés: a hibás vagy idegen fájlt elutasítja, és közben semmihez nem nyúl', () => {
  const st = new FakeStorage({ [OLD]: oldSave }), p = openProfiles(st), snap = st.dump();
  for (const bad of [null, 42, 'szöveg', [], {}, { app: 'más', kind: 'profil', profile: {} }, { app: 'csillagkert', kind: 'profil' }, { app: 'csillagkert', kind: 'profil', profile: [] }, { app: 'csillagkert', kind: 'profil', profile: 'x' }]) {
    assert.throws(() => p.importData(bad), /nem Csillagkert-mentés/);
    assert.equal(st.dump(), snap);
  }
});

test('visszatöltés: csak ismert mezők kerülnek be, típus és méret szerint ellenőrizve', () => {
  const st = new FakeStorage(), p = openProfiles(st);
  const id = p.importData({ app: 'csillagkert', kind: 'profil', profile: {
    total: '12', meter: -5, rewardsDone: 1e99, perReward: 3, rewardMinutes: 999, age: 40, mark: '<b>', name: '  <img src=x onerror=alert(1)>Minta Kata\u0007  ' + 'x'.repeat(80),
    done: { szamol: 4, '<script>': 9, 'x y': 2 }, seen: { ok: 5, bad: 'nem szám' }, gifts: ['head:crown', '<svg>', 7, 'head:crown'], friends: ['fox', { a: 1 }, 'a b'],
    dress: { body: 'c2', evil: '<b>', mane: 5, stickers: ['star', '<x>'] }, __proto__: { hack: 1 }, extra: 'ismeretlen', introDone: 'igen', heardBell: 'talán' } });
  p.use(id);
  const s = p.get();
  assert.equal(s.total, 12); assert.equal(s.meter, 0); assert.equal(s.rewardsDone, 100000); assert.equal(s.perReward, 10); assert.equal(s.rewardMinutes, 4); assert.equal(s.age, 5);
  assert.ok(MARKS.includes(s.mark));
  assert.ok(!/[<>\u0000-\u001f]/.test(s.name) && s.name.length <= 30 && s.name.startsWith('img src=x'), s.name);
  assert.deepEqual(s.done, { szamol: 4 }); assert.deepEqual(s.seen, { ok: 5 }); assert.deepEqual(s.friends, ['fox']);
  assert.deepEqual(s.owned, ['head:crown']); assert.equal(s.gifts, undefined);      // régi fájl: egy érvényes, egyedi bejegyzés = egy ajándék
  assert.deepEqual(s.dress, { body: 'c2', stickers: ['star'] });
  assert.equal(s.extra, undefined); assert.equal(s.hack, undefined); assert.equal(s.introDone, undefined); assert.equal(s.heardBell, undefined);
});

test('visszatöltés: az ütemező állása (szintek, ismétlés, előzmények) is ellenőrizve jön át', () => {
  const st = new FakeStorage(), p = openProfiles(st);
  const id = p.importData({ app: 'csillagkert', kind: 'profil', profile: {
    sk: { 'st.szamol': { lv: 9, ok: -3, bad: 'x', n: 12, at: 1700000000000 }, 'szamol.szamlal': { n: 4, at: 5 }, '<x>': { lv: 2 }, 'okos.par': 'nem objektum' },
    rv: { 'szamol.szamlal:n7': { b: 7, due: 1700000000000 }, rossz: { b: 1, due: 'holnap' }, ['x'.repeat(400)]: { b: 1, due: 1 } },
    hist: [true, false, 'igen', 1, true, ...Array(30).fill(true)], lastSt: ['forma', '<b>', 'okos', 'szamol'], stAt: { forma: 1700000000000, 'a b': 1, okos: 'tegnap' } } });
  p.use(id);
  const s = p.get();
  assert.deepEqual(s.sk['st.szamol'], { lv: 5, ok: 0, bad: 0, n: 12, at: 1700000000000 });     // a szint 1–5 közé szorítva
  assert.equal(s.sk['szamol.szamlal'].n, 4); assert.equal(s.sk['<x>'], undefined); assert.equal(s.sk['okos.par'], undefined);
  assert.deepEqual(s.rv, { 'szamol.szamlal:n7': { b: 4, due: 1700000000000 } });
  assert.equal(s.hist.length, 20); assert.ok(s.hist.every(x => x === true || x === false));
  assert.deepEqual(s.lastSt, ['okos', 'szamol']); assert.deepEqual(s.stAt, { forma: 1700000000000 });
});

test('ha a tároló nem írható (privát mód): a játék megy, csak nem ment', () => {
  const st = new FakeStorage(); st.setItem = () => { throw new Error('QuotaExceeded'); };
  const p = openProfiles(st);
  assert.equal(p.ready(), true);
  p.addStar('szamol', 'a'); p.addFriend('bunny'); p.device.set({ speechVol: 0 });
  assert.equal(p.get().total, 1); assert.deepEqual(p.get().friends, ['bunny']); assert.equal(p.device.get().speechVol, 0);
  const none = openProfiles(null); none.addStar('szamol', 'a'); assert.equal(none.get().total, 1);
});

test('az eszköz beállításai (hang, beszéd hangereje) minden gyereknél közösek', () => {
  const st = new FakeStorage({ [OLD]: oldSave }), p = openProfiles(st), id2 = p.create({ name: 'Minta Kata' });
  p.device.set({ speechVol: 0 }); p.use(id2);
  assert.deepEqual(p.device.get(), { voiceURI: 'hang-1', speechVol: 0 });
  assert.equal(p.get().speechVol, undefined);
});

test('a mese állása profilonként mentődik, és a fájlba mentésen át is megmarad; sérült adat nem jut be', () => {
  const st = new FakeStorage(), p = openProfiles(st);
  assert.equal(p.get().story, null); assert.deepEqual(p.get().storiesUsed, []);
  p.set({ story: { id: 'cica-labda', step: 3, ended: false }, storiesUsed: ['cica-labda'] });
  const back = openProfiles(st).get();
  assert.deepEqual(back.story, { id: 'cica-labda', step: 3, ended: false });
  const pid = p.importData(p.exportData());
  assert.ok(p.use(pid));
  assert.deepEqual(p.get().story, { id: 'cica-labda', step: 3, ended: false });
  assert.deepEqual(p.get().storiesUsed, ['cica-labda']);
  const bad = p.exportData(); bad.profile.story = { id: '<b>rossz</b>', step: 999 }; bad.profile.storiesUsed = ['jó-id', 7, '<x>'];
  assert.ok(p.use(p.importData(bad)));
  assert.equal(p.get().story, null);
  assert.deepEqual(p.get().storiesUsed, ['jó-id']);
  const odd = p.exportData(); odd.profile.story = { id: 'cica-labda', step: 999, ended: 'igen' };
  assert.ok(p.use(p.importData(odd)));
  assert.deepEqual(p.get().story, { id: 'cica-labda', step: 20, ended: false });
});

test('Szivárványösvény: a rekord és a megtanult mozdulatok profilonként mentődnek; sérült adat nem jut be', () => {
  const st = new FakeStorage(), p = openProfiles(st);
  assert.deepEqual(p.runner(), { best: 0, learned: false, runs: 0 });
  assert.deepEqual(p.runnerDone(120), { best: 0, record: true });
  assert.deepEqual(p.runnerDone(80), { best: 120, record: false });
  p.runnerLearned();
  assert.deepEqual(openProfiles(st).runner(), { best: 120, learned: true, runs: 2 });
  const pid = p.importData(p.exportData());
  assert.ok(p.use(pid));
  assert.deepEqual(p.runner(), { best: 120, learned: true, runs: 2 });
  const bad = p.exportData(); bad.profile.runner = { best: -5, learned: 'igen', runs: 1e12 };
  assert.ok(p.use(p.importData(bad)));
  assert.deepEqual(p.runner(), { best: 0, learned: false, runs: 1000000 });
  const junk = p.exportData(); junk.profile.runner = ['<b>'];
  assert.ok(p.use(p.importData(junk)));
  assert.deepEqual(p.runner(), { best: 0, learned: false, runs: 0 });
});
