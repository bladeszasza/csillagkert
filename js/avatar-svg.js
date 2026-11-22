// Az unikornis 2D rajza (SVG): az ajándék-pillanat képe (ruhánál a saját unikornis az új darabbal) és a 3D öltöztető
// háttere (a választott háttér és a matricák). Nincs benne böngésző-kód.
import { colorOf } from './avatar.js';

const star = (x, y, r, fill) => { let d = ''; for (let i = 0; i < 10; i++) { const rad = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * rad).toFixed(1)} ${(y + Math.sin(a) * rad).toFixed(1)}`; } return `<path d="${d}Z" fill="${fill}" stroke="#e69a00" stroke-width="2" stroke-linejoin="round"/>`; };
const heart = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 8 C-14 -4 -6 -16 0 -6 C6 -16 14 -4 0 8Z" fill="${fill}"/>`;

// matricák: középpontjuk a (x, y) pont
const STK = {
  star: (x, y) => star(x, y, 20, '#ffcf3f'),
  heart: (x, y) => heart(x, y, 2, '#ff5d8f'),
  flower: (x, y) => `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4].map(i => `<circle cx="${Math.cos(i * 1.256) * 11}" cy="${Math.sin(i * 1.256) * 11}" r="8" fill="#ff8fc8"/>`).join('')}<circle r="7" fill="#ffe14d"/></g>`,
  moon: (x, y) => `<path transform="translate(${x} ${y})" d="M2 -20 A20 20 0 1 0 18 10 A15 15 0 0 1 2 -20Z" fill="#ffe680" stroke="#c98a00" stroke-width="2.5" stroke-linejoin="round"/>`,   // holdsarló
  rain: (x, y) => `<g transform="translate(${x} ${y})" fill="none" stroke-width="6" stroke-linecap="round"><path d="M-24 8 a24 24 0 0 1 48 0" stroke="#ff5d5d"/><path d="M-17 8 a17 17 0 0 1 34 0" stroke="#ffe14d"/><path d="M-10 8 a10 10 0 0 1 20 0" stroke="#4a7dff"/></g>`,
  // 3. kör: a matricaív képei (a Varázsvilágban kiragaszthatók)
  butterfly: (x, y) => `<g transform="translate(${x} ${y})" stroke="#3b2a63" stroke-width="2.5" stroke-linejoin="round"><path d="M0 0 C-10 -24 -28 -18 -24 -4 C-22 4 -10 4 0 0Z M0 0 C10 -24 28 -18 24 -4 C22 4 10 4 0 0Z" fill="#ff8fc8"/><path d="M0 2 C-8 18 -22 20 -18 8Z M0 2 C8 18 22 20 18 8Z" fill="#8e5be8"/><ellipse rx="3.5" ry="12" fill="#3b2a63"/><circle cx="-14" cy="-8" r="3.5" fill="#fff" stroke="none"/><circle cx="14" cy="-8" r="3.5" fill="#fff" stroke="none"/></g>`,
  mushroom: (x, y) => `<g transform="translate(${x} ${y})" stroke="#3b2a63" stroke-width="2.5" stroke-linejoin="round"><path d="M-8 0 h16 v16 q-8 6 -16 0Z" fill="#fff3dc"/><path d="M-24 2 C-24 -26 24 -26 24 2Z" fill="#f2545b"/><circle cx="-11" cy="-8" r="4" fill="#fff" stroke="none"/><circle cx="6" cy="-14" r="4" fill="#fff" stroke="none"/><circle cx="14" cy="-3" r="3" fill="#fff" stroke="none"/></g>`,
  crown: (x, y) => `<g transform="translate(${x} ${y})" stroke="#c98a00" stroke-width="2.5" stroke-linejoin="round"><path d="M-22 14 L-24 -14 L-11 -2 L0 -20 L11 -2 L24 -14 L22 14Z" fill="#ffd24d"/><circle r="4.5" cy="4" fill="#ff5d8f" stroke="none"/><circle cx="-12" cy="8" r="3" fill="#4aa8ff" stroke="none"/><circle cx="12" cy="8" r="3" fill="#4cc38a" stroke="none"/></g>`,
  cat: (x, y) => `<g transform="translate(${x} ${y})" stroke="#3b2a63" stroke-width="2.5" stroke-linejoin="round"><path d="M-20 -6 L-18 -24 L-6 -14 Q0 -16 6 -14 L18 -24 L20 -6 Q22 18 0 18 Q-22 18 -20 -6Z" fill="#ffb36b"/><circle cx="-8" cy="0" r="3" fill="#3b2a63" stroke="none"/><circle cx="8" cy="0" r="3" fill="#3b2a63" stroke="none"/><path d="M-3 6 L3 6 L0 9Z" fill="#ff8fc8"/><path d="M0 9 q-4 4 -8 2 M0 9 q4 4 8 2" fill="none" stroke-width="2"/></g>`,
  cake: (x, y) => `<g transform="translate(${x} ${y})" stroke="#3b2a63" stroke-width="2.5" stroke-linejoin="round"><path d="M-18 -2 h36 l-4 20 h-28Z" fill="#ffd27a"/><path d="M-20 -2 C-20 -18 20 -18 20 -2 q-5 5 -10 0 q-5 5 -10 0 q-5 5 -10 0 q-5 5 -10 0Z" fill="#ffb3d6"/><circle cy="-18" r="5" fill="#f2545b"/><path d="M-12 6 v8 M0 6 v8 M12 6 v8" stroke="#c98a52" stroke-width="2"/></g>`,
  balloon: (x, y) => `<g transform="translate(${x} ${y})" stroke="#3b2a63" stroke-width="2.5" stroke-linejoin="round"><path d="M0 8 q-4 10 2 18" fill="none" stroke-width="2"/><ellipse cy="-8" rx="15" ry="18" fill="#4aa8ff"/><path d="M-3 10 h6 l-3 -4Z" fill="#4aa8ff"/><ellipse cx="-5" cy="-15" rx="4" ry="6" fill="#fff" stroke="none" opacity=".8"/></g>`,
  cloud: (x, y) => `<g transform="translate(${x} ${y})"><g fill="none" stroke-width="5" stroke-linecap="round"><path d="M-20 10 a20 20 0 0 1 40 0" stroke="#ff5d5d"/><path d="M-14 10 a14 14 0 0 1 28 0" stroke="#ffe14d"/><path d="M-8 10 a8 8 0 0 1 16 0" stroke="#4cc38a"/></g><g fill="#fff" stroke="#3b2a63" stroke-width="2.5"><path d="M-28 16 a8 8 0 0 1 4 -14 a9 9 0 0 1 14 2 a7 7 0 0 1 2 12Z"/><path d="M28 16 a8 8 0 0 0 -4 -14 a9 9 0 0 0 -14 2 a7 7 0 0 0 -2 12Z"/></g></g>`,
  unicorn: (x, y) => `<g transform="translate(${x} ${y})" stroke="#3b2a63" stroke-width="2.5" stroke-linejoin="round"><path d="M-4 -12 L4 -30 L8 -10Z" fill="#ffd24d"/><path d="M-14 -10 C-6 -16 12 -14 16 -2 L22 10 Q24 18 14 18 L-10 18 Q-20 12 -18 -2Z" fill="#fff"/><path d="M-14 -10 Q-26 -2 -22 16 Q-18 6 -12 4Z" fill="#ff8fc8"/><path d="M-12 -12 l-2 -10 l8 6Z" fill="#fff"/><circle cx="4" cy="-2" r="3" fill="#3b2a63" stroke="none"/><ellipse cx="14" cy="12" rx="3" ry="2" fill="#ff8fc8" stroke="none"/></g>`,
};
// Az öltöztető matricái (kezdettől szabadok) és a matricaív képei: a Varázsvilágban mind kiragasztható
export const WORLD_STICKERS = Object.keys(STK);
// Egy matrica önálló képként (a Varázsvilág táblájára, fehér kerek alappal); ismeretlen névre üres szöveg
export const stickerPicSvg = id => STK[id] ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64" width="128" height="128"><circle r="30" fill="#fff" stroke="#3b2a63" stroke-width="3"/>${STK[id](0, 0)}</svg>` : '';

function backdrop(s, withStickers = true) {
  let o = `<defs>
    <linearGradient id="rb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5d5d"/><stop offset=".25" stop-color="#ffb020"/><stop offset=".5" stop-color="#ffe14d"/><stop offset=".75" stop-color="#4cc38a"/><stop offset="1" stop-color="#4a7dff"/></linearGradient>
    <clipPath id="bodyclip"><ellipse cx="290" cy="270" rx="140" ry="85"/></clipPath>
    <linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfefff"/><stop offset="1" stop-color="#e6f7ff"/></linearGradient>
    <linearGradient id="nightg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1040"/><stop offset="1" stop-color="#5b3bb0"/></linearGradient>
    <linearGradient id="seag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfefff"/><stop offset=".55" stop-color="#7fd6ff"/><stop offset="1" stop-color="#3aa3e0"/></linearGradient>
  </defs>`;
  // háttér
  const bgs = {
    garden: `<rect width="600" height="480" fill="url(#skyg)"/><ellipse cx="300" cy="470" rx="420" ry="120" fill="#a8e6a0"/>${[[60, 430, '#ff8fc8'], [150, 450, '#ffcf3f'], [470, 440, '#8e5be8'], [540, 455, '#ff8fc8'], [420, 462, '#ffcf3f']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}"/><rect x="${x - 1.5}" y="${y}" width="3" height="22" fill="#4caf50"/>`).join('')}<circle cx="520" cy="60" r="34" fill="#ffe14d"/>`,
    night: `<rect width="600" height="480" fill="url(#nightg)"/>${Array.from({ length: 26 }, (_, i) => star((i * 97) % 580 + 10, (i * 53) % 260 + 10, 4 + (i % 3) * 2, '#fff7b0')).join('')}<circle cx="520" cy="70" r="36" fill="#fff3c4"/><circle cx="534" cy="62" r="30" fill="#2b1a6b" opacity=".55"/><ellipse cx="300" cy="480" rx="420" ry="90" fill="#3b2a80"/>`,
    clouds: `<rect width="600" height="480" fill="url(#skyg)"/>${[[100, 90, 1], [470, 60, .8], [300, 140, 1.2], [540, 200, .9]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})" fill="#fff"><ellipse cx="0" cy="0" rx="50" ry="22"/><ellipse cx="-28" cy="8" rx="30" ry="16"/><ellipse cx="30" cy="8" rx="32" ry="16"/></g>`).join('')}<ellipse cx="300" cy="470" rx="440" ry="90" fill="#fff"/>`,
    sea: `<rect width="600" height="480" fill="url(#seag)"/><circle cx="90" cy="70" r="32" fill="#ffe14d"/>${[0, 1, 2].map(i => `<path d="M0 ${380 + i * 34} q40 -22 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 V480 H0Z" fill="#ffffff" opacity="${0.22 + i * 0.12}"/>`).join('')}`,
    castle: `<rect width="600" height="480" fill="url(#skyg)"/>${[[110, 220, 70, 150, '#ffd6ea'], [250, 170, 90, 200, '#e6d6ff'], [410, 210, 70, 160, '#ffd6ea'], [505, 250, 56, 120, '#d6e6ff']].map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="#b9a0e8" stroke-width="3"/><polygon points="${x - 6},${y} ${x + w / 2},${y - 50} ${x + w + 6},${y}" fill="#8e5be8"/><rect x="${x + w / 2 - 8}" y="${y + 24}" width="16" height="26" rx="8" fill="#ffd24d"/>`).join('')}<path d="M0 410 q150 -50 300 -10 t300 10 V480 H0Z" fill="#fff"/><ellipse cx="300" cy="470" rx="440" ry="60" fill="#fff"/>`,
  };
  o += bgs[s.bg] || bgs.garden;
  // matricák (az ajándék-pillanat képén; az öltöztetőben külön rétegen, lásd stickerLayer)
  const spots = [[60, 70], [540, 90], [80, 200], [530, 330]];
  if (withStickers) s.stickers.forEach((id, i) => { const p = spots[i % spots.length]; o += STK[id]?.(p[0], p[1]) || ''; });
  return o;
}

function unicorn(s) {
  const body = colorOf('body', s.body) || '#fff';
  const dark = '#3b2a63', line = `stroke="${dark}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
  const maneFill = s.mane === 'rainbow' ? 'url(#rb)' : (colorOf('mane', s.mane) || '#ff5d8f');
  const hornFill = s.horn === 'rainbow' ? 'url(#rb)' : (colorOf('horn', s.horn) || '#ffd24d');
  let o = '';
  // szárny (a test mögött)
  const wing = {
    feather: `<g fill="#fff" ${line}><path d="M250 215 C150 90 90 150 120 240 C150 200 190 210 250 235Z"/><path d="M262 220 C190 70 130 100 150 190Z" fill="#f0e6ff"/></g>`,
    butterfly: `<g ${line}><path d="M250 215 C140 60 70 120 140 210Z" fill="#ff8fc8"/><path d="M262 235 C170 280 110 260 150 220Z" fill="#8e5be8"/><circle cx="150" cy="150" r="14" fill="#fff" stroke="none" opacity=".7"/></g>`,
    fairy: `<g fill="#bfefff" fill-opacity=".65" stroke="#7fd6ff" stroke-width="4"><path d="M250 215 C150 40 80 100 140 210Z"/><path d="M262 232 C170 290 100 250 150 222Z"/></g>`,
    rainbow: `<g fill="none" stroke-width="14" stroke-linecap="round"><path d="M250 215 C150 70 90 110 130 215" stroke="#ff5d5d"/><path d="M252 222 C170 100 120 130 150 220" stroke="#ffb020"/><path d="M254 228 C190 130 150 155 168 224" stroke="#4cc38a"/><path d="M256 234 C210 170 185 180 190 228" stroke="#4a7dff"/></g>`,
  };
  o += wing[s.wing] || '';
  // farok (a test mögött)
  const tail = s.manestyle === 'curl' ? `<path d="M170 250 C80 230 70 330 130 330 C90 310 110 270 175 275Z" fill="${maneFill}" ${line}/>` :
    s.manestyle === 'wild' ? `<path d="M170 250 L80 210 L110 250 L60 270 L120 285 L90 330 L175 285Z" fill="${maneFill}" ${line}/>` :
    `<path d="M170 245 C90 215 60 280 100 340 C115 300 130 285 175 285Z" fill="${maneFill}" ${line}/>`;
  o += tail;
  if (s.tail === 'ribbon') o += `<path d="M172 262 l-26 -18 v36Z M172 262 l26 -18 v36Z" fill="#8e5be8" ${line}/><circle cx="172" cy="262" r="8" fill="#c9a3ff" ${line}/>${star(128, 318, 13, '#ffcf3f')}`;
  if (s.tail === 'stars') o += star(120, 262, 12, '#ffcf3f') + star(96, 300, 11, '#ff8fc8') + star(112, 334, 10, '#9be6ff');
  // lábak
  for (const [x, back] of [[200, 1], [240, 1], [350, 0], [392, 0]]) o += `<path d="M${x} 320 h34 v90 q0 14 -17 14 q-17 0 -17 -14Z" fill="${body}" ${line}/><path d="M${x} 400 h34 v14 q0 10 -17 10 q-17 0 -17 -10Z" fill="${s.feet === 'shoes' ? '#ff8fc8' : dark}" opacity="${back ? .85 : 1}"/>${s.feet === 'socks' ? [[352, '#ff5d8f'], [366, '#ffffff'], [380, '#8e5be8']].map(([y, c]) => `<rect x="${x + 2}" y="${y}" width="30" height="10" fill="${c}" stroke="${dark}" stroke-width="2"/>`).join('') : ''}${s.feet === 'shoes' ? `<circle cx="${x + 17}" cy="${406}" r="5" fill="#ffcf3f" stroke="${dark}" stroke-width="2"/>` : ''}`;
  // test + minta
  o += `<ellipse cx="290" cy="270" rx="140" ry="85" fill="${body}" ${line}/>`;
  const pc = body === '#3b2a63' ? '#ffffff' : '#c9b3f5';
  if (s.pattern !== 'none') {
    o += `<g clip-path="url(#bodyclip)">`;
    if (s.pattern === 'spots') o += [[220, 240, 16], [300, 300, 18], [350, 250, 14], [260, 310, 12], [190, 290, 12], [320, 215, 11]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${pc}"/>`).join('');
    if (s.pattern === 'stripes') o += [200, 240, 280, 320, 360].map(x => `<path d="M${x} 180 l-30 170" stroke="${pc}" stroke-width="14"/>`).join('');
    if (s.pattern === 'stars') o += [[220, 240], [300, 290], [350, 245], [260, 320]].map(([x, y]) => star(x, y, 15, '#ffcf3f')).join('');
    if (s.pattern === 'hearts') o += [[220, 245], [300, 295], [350, 245], [255, 320]].map(([x, y]) => heart(x, y, 1.6, '#ff5d8f')).join('');
    if (s.pattern === 'sparkle') o += [[215, 240, 14], [300, 290, 12], [350, 240, 15], [255, 318, 10], [320, 215, 9]].map(([x, y, r]) => `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3}Z" fill="#b48cff"/>`).join('') + [[245, 270], [330, 320], [280, 230]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#fff"/>`).join('');
    o += `</g>`;
  }
  // köpeny / nyak
  if (s.neck === 'cape' || s.neck === 'lilacape') o += `<path d="M360 215 C300 200 200 220 150 330 C250 300 320 300 380 260Z" fill="${s.neck === 'lilacape' ? '#a77bf0' : '#c53b6e'}" ${line}/>`;
  if (s.neck === 'lilacape') o += star(250, 268, 10, '#fff') + star(310, 250, 8, '#fff');
  // virágos nyereg a háton
  if (s.back === 'saddle') o += `<path d="M230 200 C260 180 330 180 350 205 C345 240 240 245 230 200Z" fill="#c98a52" ${line}/>` + [[255, 205, '#ff8fc8'], [290, 198, '#ffcf3f'], [325, 207, '#8e5be8']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="10" fill="${c}" stroke="${dark}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="3.5" fill="#fff"/>`).join('');
  if (s.back === 'backpack') o += `<rect x="240" y="168" width="96" height="70" rx="22" fill="#ff9f43" ${line}/><rect x="256" y="200" width="64" height="30" rx="10" fill="#ffcf3f" ${line}/><path d="M256 212 h64" stroke="${dark}" stroke-width="3"/><circle cx="288" cy="184" r="6" fill="#fff" stroke="${dark}" stroke-width="2.5"/>`;
  // nyak + fej
  o += `<path d="M360 230 C380 150 410 120 445 105 L520 150 C500 190 470 215 430 270Z" fill="${body}" ${line}/>`;
  o += `<ellipse cx="480" cy="160" rx="64" ry="48" transform="rotate(18 480 160)" fill="${body}" ${line}/>`;
  o += `<ellipse cx="528" cy="178" rx="26" ry="20" fill="${body}" ${line}/><ellipse cx="540" cy="176" rx="5" ry="4" fill="#ff8fc8"/>`;
  o += `<path d="M436 120 l-6 -44 l40 30Z" fill="${body}" ${line}/><path d="M440 112 l-3 -22 l20 16Z" fill="#ffb3d6"/>`;
  // arc
  const eyeX = 492, eyeY = 150;
  if (s.eyes === 'hearts') o += heart(eyeX, eyeY, 1.0, '#ff2f7a'); else o += `<circle cx="${eyeX}" cy="${eyeY}" r="8" fill="${dark}"/><circle cx="${eyeX + 3}" cy="${eyeY - 3}" r="3" fill="#fff"/>`;
  o += `<ellipse cx="505" cy="188" rx="9" ry="6" fill="#ff8fc8" opacity=".55"/>`;
  if (s.eyes === 'glasses') o += `<g fill="#222" stroke="${dark}" stroke-width="3"><circle cx="${eyeX}" cy="${eyeY}" r="16" fill-opacity=".85"/><path d="M${eyeX - 16} ${eyeY} L${eyeX - 40} ${eyeY - 6}" fill="none"/></g>`;
  if (s.eyes === 'stars') o += star(eyeX, eyeY, 20, '#ff8fc8') + `<circle cx="${eyeX - 4}" cy="${eyeY - 5}" r="4" fill="#fff"/><path d="M${eyeX - 18} ${eyeY - 2} L${eyeX - 40} ${eyeY - 8}" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`;
  // szarv
  o += `<path d="M470 108 L500 12 L512 118Z" fill="${hornFill}" ${line}/>`;
  if (s.hornstyle === 'spiral') o += [40, 62, 84].map(y => `<path d="M${478 + (y - 40) * 0.1} ${y + 14} L${506 + (y - 40) * 0.05} ${y + 2}" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`).join('');
  // sörény
  const manes = { wave: [[430, 120], [412, 150], [398, 182], [386, 214]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="26" ry="20" fill="${maneFill}" ${line}/>`).join(''),
    braid: [[432, 118], [414, 146], [400, 176], [388, 206], [380, 236]].map(([x, y], i) => `<ellipse cx="${x + (i % 2) * 6}" cy="${y}" rx="15" ry="22" fill="${maneFill}" ${line}/>`).join(''),
    wild: `<path d="M450 100 L405 90 L420 130 L370 140 L405 170 L360 195 L400 215 L370 245 L430 240Z" fill="${maneFill}" ${line}/>`,
    curl: [[430, 120], [412, 152], [396, 184], [384, 216]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="22" fill="${maneFill}" ${line}/><path d="M${x - 8} ${y} a8 8 0 1 1 8 8" fill="none" stroke="${dark}" stroke-width="3"/>`).join('') };
  o += manes[s.manestyle] || manes.wave;
  // nyakék / sál
  if (s.neck === 'necklace') o += `<path d="M372 232 q30 36 66 8" fill="none" stroke="#ffcf3f" stroke-width="5"/>${[0, 1, 2, 3, 4].map(i => `<circle cx="${380 + i * 13}" cy="${248 + Math.sin(i / 4 * Math.PI) * 14}" r="7" fill="#ff5d8f" stroke="${dark}" stroke-width="2"/>`).join('')}`;
  if (s.neck === 'pearls') o += `${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${374 + i * 11}" cy="${240 + Math.sin(i / 5 * Math.PI) * 16}" r="7" fill="#fff" stroke="#c9b3f5" stroke-width="2"/>`).join('')}`;
  if (s.neck === 'scarf') o += `<path d="M366 228 q36 26 78 -4 l6 24 q-44 30 -88 4Z" fill="#ff5d8f" ${line}/><path d="M376 244 l-6 50 l24 -8 l-4 -36Z" fill="#ff5d8f" ${line}/><path d="M380 250 h16 M378 262 h16" stroke="#fff" stroke-width="4"/>`;
  if (s.neck === 'bowtie') o += `<path d="M404 250 l-30 -18 v36Z M404 250 l30 -18 v36Z" fill="#4aa8ff" ${line}/><rect x="395" y="241" width="18" height="18" rx="6" fill="#2f7fe0" ${line}/>`;
  // fejdísz
  const head = { crown: `<path d="M440 112 l10 -34 l16 22 l18 -28 l18 30 l14 -18 l6 38Z" transform="rotate(8 480 100)" fill="#ffd24d" ${line}/><circle cx="470" cy="94" r="5" fill="#ff5d8f"/><circle cx="490" cy="88" r="5" fill="#4aa8ff"/>`,
    flowers: [[440, 118], [462, 104], [486, 100], [508, 110]].map(([x, y], i) => `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4].map(k => `<circle cx="${Math.cos(k * 1.256) * 9}" cy="${Math.sin(k * 1.256) * 9}" r="7" fill="${['#ff8fc8', '#ffcf3f', '#8e5be8', '#ff9f43'][i]}"/>`).join('')}<circle r="5" fill="#fff"/></g>`).join(''),
    tiara: `<path d="M440 112 q40 -22 80 0" fill="none" stroke="#d8dcef" stroke-width="9" stroke-linecap="round"/><path d="M452 104 l6 -22 l12 16 l10 -30 l10 30 l12 -16 l6 22" fill="#eef1ff" ${line}/><circle cx="480" cy="92" r="6" fill="#ff8fc8" stroke="${dark}" stroke-width="2"/>`,
    bow: `<g transform="translate(444 106)"><path d="M0 0 l-30 -18 v36Z M0 0 l30 -18 v36Z" fill="#ff5d8f" ${line}/><circle r="8" fill="#ff2f7a" ${line}/></g>`,
    sunhat: `<ellipse cx="478" cy="108" rx="78" ry="18" transform="rotate(10 478 108)" fill="#ffe3a3" ${line}/><path d="M440 104 C440 60 516 60 516 112Z" fill="#ffd27a" ${line}/><path d="M441 96 C470 104 496 106 516 104" fill="none" stroke="#ff8fc8" stroke-width="9"/><circle cx="508" cy="98" r="9" fill="#fff" stroke="${dark}" stroke-width="2.5"/><circle cx="508" cy="98" r="3.5" fill="#ffcf3f"/>`,
    wizard: `<g transform="rotate(10 470 100)"><path d="M430 112 L486 -20 L530 112Z" fill="#6a3fc0" ${line}/><ellipse cx="480" cy="112" rx="64" ry="12" fill="#5a2fb0" ${line}/>${star(486, 40, 14, '#ffe14d')}${star(466, 82, 8, '#ffe14d')}</g>` };
  o += head[s.head] || '';
  return o;
}


// A teljes kép: háttér, matricák és a 2D unikornis (600 × 480)
export const dressSvg = s => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 480">${backdrop(s)}${unicorn(s)}</svg>`;
// Csak a háttér (a 3D unikornis mögé; kitölti a nézetet, a széle levágódhat)
export const backdropSvg = s => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 480" preserveAspectRatio="xMidYMid slice">${backdrop(s, false)}</svg>`;
// A matricák az öltöztetőben: a nézethez mért helyen (százalékban), így álló és fekvő képernyőn is mind látszik,
// és nem kerülnek a vissza- és a nagyító gomb alá.
const STK_SPOTS = [[12, 32], [88, 16], [10, 66], [88, 56]];
// Egy matrica kis ikonként (az öltöztető választógombján ugyanaz a rajz, ami a képre kerül)
export const stickerSvg = id => STK[id] ? `<svg class="ico" viewBox="-30 -30 60 60" width="1em" height="1em" aria-hidden="true">${STK[id](0, 0)}</svg>` : '';
export const stickerLayer = s => s.stickers.map((id, i) => {
  const [x, y] = STK_SPOTS[i % STK_SPOTS.length];
  return STK[id] ? `<svg class="du-stk" style="left:${x}%;top:${y}%" viewBox="-30 -30 60 60" aria-hidden="true">${STK[id](0, 0)}</svg>` : '';
}).join('');
