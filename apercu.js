// IMAGES DU LIEN PARTAGÉ (22/12) : /apercu.png (1200×630, WhatsApp, Discord, Slack…), /icone-180.png (écran d'accueil iPhone) et
// /favicon.ico. Dessinées ICI, par le code, puis encodées en PNG avec le zlib de Node : le dépôt reste sans fichier binaire ni
// dépendance. Chaque forme est une distance signée (disque, segment, rectangle arrondi, anneau) : bords lissés et halo gratuits.
// Une image n'est calculée qu'à la première demande, puis gardée en mémoire ; le calcul rend la main toutes les 6 ms pour ne
// jamais geler une partie en cours. Changer le dessin → changer ?v= dans public/index.html (les messageries gardent l'ancienne).
import { deflate } from 'zlib';
import { promisify } from 'util';
const deflater = promisify(deflate);
const { min, max, abs, sqrt, hypot, cos, sin, PI } = Math;
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/* ---------- formes : { b: [x0, y0, x1, y1], d(x, y) → distance au bord (< 0 dedans) } ---------- */
const disque = (cx, cy, r) => ({ b: [cx - r, cy - r, cx + r, cy + r], d: (x, y) => hypot(x - cx, y - cy) - r });
const anneau = (cx, cy, r, e) => ({ b: [cx - r - e, cy - r - e, cx + r + e, cy + r + e], d: (x, y) => abs(hypot(x - cx, y - cy) - r) - e });
function rect(cx, cy, w, h, r, a = 0) {
  const c = cos(a), s = sin(a), R = hypot(w, h) / 2;
  return { b: [cx - R, cy - R, cx + R, cy + R], d(x, y) {
    const dx = x - cx, dy = y - cy, qx = abs(dx * c + dy * s) - w / 2 + r, qy = abs(-dx * s + dy * c) - h / 2 + r;
    return hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r;
  } };
}
const cadre = (cx, cy, w, h, r, e) => { const f = rect(cx, cy, w, h, r); return { b: [cx - w / 2 - e, cy - h / 2 - e, cx + w / 2 + e, cy + h / 2 + e], d: (x, y) => abs(f.d(x, y)) - e }; };
function trait(P, r) {                                              // ligne brisée à bouts ronds
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  return { b: [min(...xs) - r, min(...ys) - r, max(...xs) + r, max(...ys) + r], d(x, y) {
    let m = 1e9;
    for (let i = 0; i + 1 < P.length; i++) {
      const ax = P[i][0], ay = P[i][1], bx = P[i + 1][0] - ax, by = P[i + 1][1] - ay, px = x - ax, py = y - ay;
      const t = max(0, min(1, (px * bx + py * by) / (bx * bx + by * by || 1))), dx = px - bx * t, dy = py - by * t, q = dx * dx + dy * dy;
      if (q < m) m = q;
    }
    return sqrt(m) - r;
  } };
}
const arc = (cx, cy, rx, ry, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * PI / 180; return [cx + rx * cos(a), cy + ry * sin(a)]; });

/* ---------- alphabet au trait, dans une case de 4 × 6 (y vers le bas) : juste les lettres utiles ---------- */
const LETTRES = {
  A: [[[0, 6], [0, 2], ...arc(2, 2, 2, 2, 180, 360, 8), [4, 6]], [[0, 3.8], [4, 3.8]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3.2, 3]]],
  I: [[[0, 0], [0, 6]]],
  J: [[[3.4, 0], [3.4, 4.3], ...arc(1.7, 4.3, 1.7, 1.7, 0, 160, 8)]],
  L: [[[0, 0], [0, 6], [3.6, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [[...arc(2, 2, 2, 2, 180, 360, 9), ...arc(2, 4, 2, 2, 0, 180, 9), [0, 2]]],
  P: [[[0, 6], [0, 0], [2.3, 0], ...arc(2.3, 1.7, 1.7, 1.7, -90, 90, 8), [0, 3.4]]],
  R: [[[0, 6], [0, 0], [2.3, 0], ...arc(2.3, 1.7, 1.7, 1.7, -90, 90, 8), [0, 3.4]], [[2.2, 3.4], [4, 6]]],
  S: [[...arc(2, 1.6, 1.9, 1.6, -25, -180, 8), ...arc(2, 1.6, 1.9, 1.4, 180, 90, 5), ...arc(2, 4.5, 2, 1.5, -90, 90, 9), ...arc(2, 4.5, 2, 1.5, 90, 155, 5)]],
  T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 4], ...arc(2, 4, 2, 2, 180, 0, 9), [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  0: [[...arc(1.8, 2, 1.8, 2, 180, 360, 9), ...arc(1.8, 4, 1.8, 2, 0, 180, 9), [0, 2]]],
  1: [[[0, 1.4], [1.6, 0], [1.6, 6]]],
  2: [[...arc(1.9, 1.9, 1.9, 1.9, 190, 395, 10), [0, 6], [3.9, 6]]],
  9: [[...arc(1.9, 1.9, 1.9, 1.9, 0, 360, 14)], [[3.8, 1.9], [3.6, 3.6], [2.2, 6]]],
  '-': [[[0, 3.2], [2.2, 3.2]]],
  '·': [[[0, 3.2], [0.01, 3.2]]],
};
const LARG = { I: 0, 1: 1.6, L: 3.6, J: 3.4, 0: 3.6, 2: 3.9, 9: 3.8, '-': 2.2, '·': 0 };
const largeur = (t, u, g) => [...t].reduce((x, c) => x + (c === ' ' ? 2.6 : c === 'À' ? 4 + g : (LARG[c] === undefined ? 4 : LARG[c]) + g) * u, 0) - g * u;
// Écrit t à partir de x (bord gauche) ; u = taille d'une unité (6 u de haut), g = espace entre lettres (en unités), e = demi-épaisseur
function texte(t, x, y, u, g, e, style) {
  const out = [];
  for (const c of t) {
    if (c === ' ') { x += 2.6 * u; continue; }
    const base = c === 'À' ? 'A' : c;
    for (const P of LETTRES[base]) out.push({ f: trait(P.map(p => [x + p[0] * u, y + p[1] * u]), e), ...style });
    if (c === 'À') out.push({ f: trait([[x + 1.1 * u, y - 1.9 * u], [x + 2.3 * u, y - 1.1 * u]], e), ...style });
    x += ((LARG[base] === undefined ? 4 : LARG[base]) + g) * u;
  }
  return out;
}

/* ---------- vignettes des 10 jeux : c = centre, s = demi-côté utile (dessin prévu pour s = 60) ---------- */
const JEUX = [
  { fond: '#2a1250', bord: '#ff4fd8', f: (x, y) => [
    { f: rect(x - 46, y - 8, 10, 46, 5), c: '#00e5ff', halo: 12 }, { f: rect(x + 46, y + 12, 10, 46, 5), c: '#ff4fd8', halo: 12 },
    { f: trait([[x - 24, y + 22], [x + 8, y - 8]], 2.2), c: '#ffffff', a: 0.3 }, { f: disque(x + 14, y - 13, 9), c: '#ffffff', halo: 14 }] },
  { fond: '#041a24', bord: '#00e5ff', f: (x, y) => [
    { f: trait([[x - 48, y + 34], [x - 48, y - 6], [x - 8, y - 6], [x - 8, y - 36], [x + 18, y - 36]], 5), c: '#00e5ff', halo: 14 },
    { f: trait([[x + 48, y + 34], [x + 12, y + 34], [x + 12, y + 6], [x + 44, y + 6], [x + 44, y - 16]], 5), c: '#ff9b2f', halo: 14 }] },
  { fond: '#7a5a2c', bord: '#e6c27a', f: (x, y) => [
    { f: rect(x - 2, y - 20, 74, 15, 6), c: '#2c3a1c' }, { f: rect(x - 2, y + 20, 74, 15, 6), c: '#2c3a1c' }, { f: rect(x - 4, y, 66, 34, 6), c: '#6d8f3a' },
    { f: rect(x + 32, y, 52, 9, 4), c: '#4d6a26' }, { f: disque(x - 4, y, 16), c: '#8fb350' }, { f: disque(x - 4, y, 7), c: '#5d7c30' }] },
  { fond: '#a8437f', bord: '#ffb3dc', f: (x, y) => [
    { f: disque(x - 4, y + 8, 32), c: '#1c1830' }, { f: disque(x - 15, y - 4, 8), c: '#ffffff', a: 0.35 }, { f: rect(x + 17, y - 18, 16, 14, 4, 0.8), c: '#3a3454' },
    { f: trait([[x + 22, y - 24], [x + 31, y - 36], [x + 42, y - 33]], 3), c: '#e8d9b0' }, { f: disque(x + 44, y - 33, 8), c: '#ffcf4a', halo: 18 }, { f: disque(x + 44, y - 33, 4), c: '#ffffff' }] },
  { fond: '#2f7a35', bord: '#a6ec8a', f: (x, y) => [
    { f: trait([[x - 44, y + 30], ...arc(x - 22, y + 8, 20, 20, 160, 360, 10), ...arc(x + 16, y + 8, 18, 18, 180, 20, 9), [x + 36, y - 20]], 10), c: '#c8ff5a' },
    { f: disque(x + 36, y - 24, 14), c: '#c8ff5a' }, { f: disque(x + 31, y - 27, 4), c: '#142a10' }, { f: disque(x + 42, y - 27, 4), c: '#142a10' }, { f: disque(x - 32, y - 30, 11), c: '#ff4a4a' }, { f: trait([[x - 32, y - 40], [x - 27, y - 48]], 2.2), c: '#5a3a1a' }] },
  { fond: '#5c2418', bord: '#ff8f6b', f: (x, y) => [
    { f: disque(x, y, 50), c: '#d9b57a' }, { f: anneau(x, y, 45, 4), c: '#f3e2b8' }, { f: disque(x - 17, y, 19), c: '#3f8cff' }, { f: disque(x + 18, y, 19), c: '#ff5a4a' },
    { f: disque(x - 17, y, 8), c: '#1d1408' }, { f: disque(x + 18, y, 8), c: '#1d1408' }] },
  { fond: '#1f7a3f', bord: '#9df0b4', f: (x, y) => [
    { f: cadre(x, y, 100, 74, 3, 1.6), c: '#ffffff', a: 0.75 }, { f: trait([[x, y - 37], [x, y + 37]], 1.6), c: '#ffffff', a: 0.75 }, { f: anneau(x, y, 17, 1.6), c: '#ffffff', a: 0.75 },
    { f: disque(x + 17, y + 9, 14), c: '#ffffff' }, { f: disque(x + 17, y + 9, 5), c: '#1b1b24' }, { f: trait([[x - 26, y + 24], [x - 4, y + 16]], 2.4), c: '#ffffff', a: 0.4 }] },
  { fond: '#8c2a24', bord: '#ffd29b', f: (x, y) => [
    { f: trait([[x - 18, y + 14], [x + 14, y - 2]], 26), c: '#d79a52' }, { f: disque(x - 20, y + 4, 4), c: '#a86f2f' }, { f: disque(x + 4, y + 16, 4), c: '#a86f2f' }, { f: disque(x + 14, y - 12, 4), c: '#a86f2f' },
    { f: trait([[x + 30, y - 22], [x + 38, y - 36]], 3), c: '#f1e3c0' }, { f: disque(x + 40, y - 40, 9), c: '#ff8a2a', halo: 20 }, { f: disque(x + 40, y - 39, 4.5), c: '#fff2a8' }] },
  { fond: '#b98a52', bord: '#ffe9a8', f: (x, y) => [
    { f: cadre(x, y, 84, 52, 26, 13), c: '#3a3d4a' }, { f: cadre(x, y, 84, 52, 26, 1.2), c: '#ffffff', a: 0.6 },
    { f: rect(x - 4, y - 27, 30, 16, 5), c: '#ff4a3a' }, { f: rect(x - 1, y - 27, 9, 11, 2), c: '#cfeaff' }, { f: rect(x + 8, y + 27, 30, 16, 5), c: '#3f8cff' }, { f: rect(x + 5, y + 27, 9, 11, 2), c: '#cfeaff' }] },
  { fond: '#4c9a3c', bord: '#d8ffb8', f: (x, y) => [
    { f: disque(x + 14, y + 26, 13), c: '#ffffff', a: 0.9 }, { f: disque(x + 14, y + 26, 10.5), c: '#12100c' }, { f: trait([[x + 14, y + 26], [x + 14, y - 38]], 2.4), c: '#ffffff' },
    { f: trait([[x + 10, y - 32], [x - 14, y - 25]], 8), c: '#ff4a3a' }, { f: trait([[x - 44, y + 36], [x - 34, y + 30]], 2.4), c: '#ffffff', a: 0.45 }, { f: disque(x - 24, y + 26, 10), c: '#ffffff', halo: 10 }] },
];

/* ---------- compositions ---------- */
function manette(x, y, k) {                                           // l'icône du site : manette néon (la même que public/icone.svg)
  const F = (f, c, o) => ({ f, c, ...o });
  return [F(trait([[x - 25 * k, y - 2 * k], [x + 25 * k, y - 2 * k]], 19 * k), '#6b4dff', { halo: 12 * k }), F(trait([[x - 29 * k, y + 2 * k], [x - 33 * k, y + 15 * k]], 12 * k), '#6b4dff'), F(trait([[x + 29 * k, y + 2 * k], [x + 33 * k, y + 15 * k]], 12 * k), '#6b4dff'),
    F(trait([[x - 32 * k, y - 3 * k], [x - 16 * k, y - 3 * k]], 3.4 * k), '#7df3ff'), F(trait([[x - 24 * k, y - 11 * k], [x - 24 * k, y + 5 * k]], 3.4 * k), '#7df3ff'),
    F(disque(x + 18 * k, y + 2 * k, 4.8 * k), '#ff6fd0'), F(disque(x + 30 * k, y - 8 * k, 4.8 * k), '#ffd84a')];
}
function sceneApercu() {
  const L = [];
  // les 10 jeux, 3 + 4 + 3, à droite
  JEUX.forEach((j, i) => {
    const r = i < 3 ? 0 : i < 7 ? 1 : 2, x = r === 1 ? 712 + (i - 3) * 136 : 780 + (i - (r ? 7 : 0)) * 136, y = 178 + r * 137;
    L.push({ f: rect(x, y, 124, 124, 24), c: j.fond, halo: 14, ch: j.bord, ah: 0.35 }, ...j.f(x, y), { f: cadre(x, y, 124, 124, 24, 2.2), c: j.bord });
  });
  L.push(...manette(150, 160, 1.45));
  L.push(...texte('ON-LINE', 80, 278, 15.2, 1.75, 8, { c: '#00e5ff', c2: '#ff4fd8', x0: 80, x1: 590, halo: 22 }));
  L.push(...texte('10 JEUX À PLUSIEURS', 78, 432, 5.6, 1.7, 2.9, { c: '#ffffff' }));
  L.push(...texte('2 À 10 JOUEURS · RIEN À INSTALLER', 78, 502, 3.35, 1.75, 1.7, { c: '#b7bbdc' }));
  return { w: 1200, h: 630, L, fond(x, y) {                           // nuit violette, lueurs, grille au sol
    const g = y / 630, l1 = max(0, 1 - hypot((x - 230) / 620, (y - 240) / 380)), l2 = max(0, 1 - hypot((x - 960) / 560, (y - 560) / 420));
    let r = 13 + 9 * g + 34 * l1 * l1 + 60 * l2 * l2, v = 11 + 4 * g + 22 * l1 * l1 + 10 * l2 * l2, b = 30 + 18 * g + 66 * l1 * l1 + 58 * l2 * l2;
    if (y > 548) {
      const z = (y - 540) / 90, u = (x - 600) / z, dx = abs(((u / 120) % 1 + 1) % 1 - 0.5) * 120 * z, dy = abs(((8 / z) % 1 + 1) % 1 - 0.5) / 8 * z * z * 90;
      const e = max(0, 1 - min(dx, dy) / 1.4) * min(1, z) * 0.5; r += 170 * e; v += 50 * e; b += 210 * e;
    }
    return [r, v, b];
  } };
}
const sceneIcone = n => ({ w: n, h: n, L: manette(n / 2, n / 2, n / 104), fond: (x, y) => { const g = (x + y) / (2 * n), l = max(0, 1 - hypot(x - n / 2, y - n / 2) / (n * 0.62)); return [20 + 14 * g + 30 * l, 16 + 4 * g + 16 * l, 44 + 26 * g + 52 * l]; } });

/* ---------- rendu puis PNG ---------- */
const souffler = () => new Promise(r => setImmediate(r));
async function rendre({ w, h, L, fond }) {
  const px = new Float32Array(w * h * 3); let t0 = Date.now();
  const pause = async () => { if (Date.now() - t0 > 6) { await souffler(); t0 = Date.now(); } };
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { const c = fond(x + 0.5, y + 0.5), i = (y * w + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; } await pause(); }
  for (const { f, c, c2, x0, x1, a = 1, halo = 0, ch, ah = 0.55 } of L) {
    const A = hex(c), B = c2 ? hex(c2) : A, H = ch ? hex(ch) : null, m = halo * 2 + 1;
    const X0 = max(0, Math.floor(f.b[0] - m)), X1 = min(w, Math.ceil(f.b[2] + m)), Y0 = max(0, Math.floor(f.b[1] - m)), Y1 = min(h, Math.ceil(f.b[3] + m));
    for (let y = Y0; y < Y1; y++) {
      for (let x = X0; x < X1; x++) {
        const d = f.d(x + 0.5, y + 0.5), i = (y * w + x) * 3, k = c2 ? max(0, min(1, (x - x0) / (x1 - x0))) : 0;
        const r = A[0] + (B[0] - A[0]) * k, v = A[1] + (B[1] - A[1]) * k, b = A[2] + (B[2] - A[2]) * k;
        if (halo && d > 0 && d < halo * 2) {                          // halo additif
          const q = 1 - d / (halo * 2), g = q * q * ah * 0.6; px[i] += (H ? H[0] : r) * g; px[i + 1] += (H ? H[1] : v) * g; px[i + 2] += (H ? H[2] : b) * g;
        }
        const p = max(0, min(1, 0.5 - d)) * a;
        if (p > 0) { px[i] += (r - px[i]) * p; px[i + 1] += (v - px[i + 1]) * p; px[i + 2] += (b - px[i + 2]) * p; }
      }
      await pause();
    }
  }
  // filtre PNG « Up » : les dégradés verticaux et les aplats se compressent bien mieux
  const brut = Buffer.alloc((w * 3 + 1) * h), oct = v => v <= 0 ? 0 : v >= 255 ? 255 : v + 0.5 | 0;
  for (let y = 0; y < h; y++) {
    const o = y * (w * 3 + 1); brut[o] = y ? 2 : 0;
    for (let x = 0; x < w * 3; x++) { const v = oct(px[y * w * 3 + x]); brut[o + 1 + x] = y ? v - oct(px[(y - 1) * w * 3 + x]) : v; }
    await pause();
  }
  return png(w, h, await deflater(brut, { level: 9 }));
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function bloc(type, d) {
  const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(type, 4, 'latin1'); d.copy(b, 8);
  let c = 0xffffffff; for (let i = 4; i < 8 + d.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  b.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + d.length); return b;
}
function png(w, h, z) {
  const t = Buffer.alloc(13); t.writeUInt32BE(w, 0); t.writeUInt32BE(h, 4); t[8] = 8; t[9] = 2;      // 8 bits par couleur, RVB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', t), bloc('IDAT', z), bloc('IEND', Buffer.alloc(0))]);
}

const SCENES = { '/apercu.png': sceneApercu, '/icone-180.png': () => sceneIcone(180), '/favicon.ico': () => sceneIcone(48) };
const faites = new Map();                                            // chemin → promesse du PNG (deux demandes en même temps : un seul calcul)
export const estImage = chemin => Object.hasOwn(SCENES, chemin);
export function image(chemin) {
  if (!faites.has(chemin)) { const p = rendre(SCENES[chemin]()); p.catch(() => faites.delete(chemin)); faites.set(chemin, p); }
  return faites.get(chemin);
}
