// A kert csillagvirágai (3. kör, a szülő kérésére): öt igazi fajta, mindegyik a saját alakjával, hogy felismerhető
// legyen – tulipán (kehely), nárcisz (sárga szirmok, középen narancs tölcsér), pipacs (négy nagy piros szirom, fekete
// közép), napraforgó (magas szár, sok hegyes szirom, barna tányér), ibolya (alacsony, lila, öt szirom).
// A nevük és a mondatuk a js/friends.js GARDEN_FLOWERS táblájában van. Egy fajta = egy összeolvasztott háló csúcsszínekkel
// (talp: y = 0); a kert fajtánként egy példányosított rajzolással teszi ki (5 rajzolási hívás).
import * as THREE from '../vendor/three.module.js';
import { merge, part } from './geo.js';

const STEM = 0x4caf50, LEAF = 0x58b85c;
const tilt = new THREE.Matrix4().makeRotationX(0.55);                  // a virág arca a néző felé dől
// egy alkatrész a virág arcán: a h magasságú fej saját terében (az arc normálisa a fej +Y iránya)
const onFace = (h, geo, color, pos, rot = [0, 0, 0], s = [1, 1, 1]) =>
  ({ geo, color, matrix: new THREE.Matrix4().makeTranslation(0, h, 0).multiply(tilt).multiply(part(geo, color, pos, rot, s).matrix) });
const stem = (h, r = 0.04) => [
  part(new THREE.CylinderGeometry(r * 0.85, r * 1.2, h, 5, 1, true), STEM, [0, h / 2, 0]),
  part(new THREE.SphereGeometry(0.12, 6, 4), LEAF, [0.11, h * 0.34, 0], [0, 0, -0.7], [1.6, 0.42, 0.8]),
  part(new THREE.SphereGeometry(0.12, 6, 4), LEAF, [-0.11, h * 0.5, 0], [0, 0, 0.7], [1.6, 0.42, 0.8]),
];
const ring = (n, fn) => Array.from({ length: n }, (_, k) => fn(k * Math.PI * 2 / n, k));

const BUILD = {
  tulipan: () => [
    part(new THREE.CylinderGeometry(0.034, 0.048, 0.86, 5, 1, true), STEM, [0, 0.43, 0]),
    ...[-1, 1].map(sx => part(new THREE.SphereGeometry(0.1, 6, 4), LEAF, [sx * 0.07, 0.32, 0], [0, 0, -sx * 0.28], [0.55, 2.6, 0.5])),   // két hosszú, felálló levél
    ...ring(4, a => part(new THREE.SphereGeometry(0.13, 8, 6), 0xff5a7e, [Math.cos(a) * 0.075, 1.0, Math.sin(a) * 0.075], [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22], [1, 2.0, 0.72])),
    part(new THREE.SphereGeometry(0.11, 8, 6), 0xe23a62, [0, 0.97, 0], [0, 0, 0], [1, 1.6, 1]),
  ],
  narcisz: () => [
    ...stem(0.9),
    ...ring(6, a => onFace(0.92, new THREE.SphereGeometry(0.12, 6, 4), 0xfff1a0, [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [0, -a, 0], [1.75, 0.3, 1.05])),
    onFace(0.92, new THREE.CylinderGeometry(0.1, 0.07, 0.17, 10), 0xffa31a, [0, 0.09, 0]),
    onFace(0.92, new THREE.TorusGeometry(0.1, 0.028, 5, 12), 0xff8a00, [0, 0.18, 0], [Math.PI / 2, 0, 0]),
  ],
  pipacs: () => [
    ...stem(0.82, 0.032),
    ...ring(4, a => onFace(0.84, new THREE.SphereGeometry(0.16, 8, 5), 0xe8262f, [Math.cos(a + 0.4) * 0.15, 0, Math.sin(a + 0.4) * 0.15], [0, 0, 0], [1.3, 0.26, 1.3])),
    onFace(0.84, new THREE.SphereGeometry(0.085, 8, 5), 0x2b2440, [0, 0.04, 0], [0, 0, 0], [1, 0.7, 1]),
    onFace(0.84, new THREE.SphereGeometry(0.04, 6, 4), 0x6a7a3a, [0, 0.09, 0]),
  ],
  napraforgo: () => [
    ...stem(1.2, 0.055),
    part(new THREE.SphereGeometry(0.16, 6, 4), LEAF, [0.15, 0.55, 0], [0, 0, -0.6], [1.6, 0.4, 1]),
    ...ring(12, a => onFace(1.22, new THREE.ConeGeometry(0.065, 0.24, 4), 0xffc21a, [Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27], [0, -a, -Math.PI / 2], [0.35, 1, 1])),
    onFace(1.22, new THREE.SphereGeometry(0.18, 10, 6), 0x7a4a22, [0, 0.02, 0], [0, 0, 0], [1, 0.32, 1]),
  ],
  ibolya: () => [
    part(new THREE.CylinderGeometry(0.03, 0.04, 0.55, 5, 1, true), STEM, [0, 0.27, 0]),
    ...[-1, 1].map(sx => part(new THREE.SphereGeometry(0.15, 7, 4), LEAF, [sx * 0.16, 0.07, 0.02], [0, sx * 0.4, 0], [1.2, 0.28, 1.1])),   // kerek levelek a tövénél
    ...ring(5, (a, k) => onFace(0.58, new THREE.SphereGeometry(0.1, 6, 4), k < 2 ? 0x6a3fc0 : 0x8e5be8, [Math.cos(a + Math.PI / 2) * 0.13, 0, Math.sin(a + Math.PI / 2) * 0.13], [0, -(a + Math.PI / 2), 0], [1.6, 0.3, 1.1])),
    onFace(0.58, new THREE.SphereGeometry(0.045, 6, 4), 0xffe14d, [0, 0.03, 0]),
  ],
};
export const buildGardenFlower = id => merge((BUILD[id] || BUILD.tulipan)());
