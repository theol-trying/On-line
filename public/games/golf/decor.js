// Décors du MINI-GOLF : 4 ambiances (jardin, crique, banquise, station), dessinées une fois par trou dans un canvas hors écran,
// plus les éléments vivants redessinés à chaque image (eau, chevrons, moulins, chaloupe, pingouins, drapeau, champignons…).
// Tout est en unités monde (carré AR × AR) ; aucune image, aucune police. iOS 15 : ni ellipse, ni roundRect, ni filter.
import { AR, HR } from './shared.js';
import { dansZone } from './physique.js';
const TAU = Math.PI * 2;
export const THEMES = [
  { id: 'jardin', g1: '#74c556', g2: '#68b94b', ombre: 'rgba(16,40,10,.30)', mur: '#a86f3a', murC: '#dba768', murF: '#5f3a1a', fond: '#2d5a24', texte: '#fff8e2', accent: '#ffcf3f', drapeau: '#e8413a', bois: 1 },
  { id: 'pirate', g1: '#63bd74', g2: '#58b069', ombre: 'rgba(50,30,8,.30)', mur: '#8b5a34', murC: '#c08a55', murF: '#4a2c16', fond: '#e3c78e', texte: '#fff3d6', accent: '#ffb62e', drapeau: '#1d1a24', bois: 1 },
  { id: 'banquise', g1: '#9adfce', g2: '#8cd4c3', ombre: 'rgba(30,70,110,.26)', mur: '#cfe6f7', murC: '#ffffff', murF: '#7fb0d6', fond: '#e4f1fb', texte: '#ffffff', accent: '#ff8a3c', drapeau: '#ff6a3c' },
  { id: 'espace', g1: '#4b56a8', g2: '#434e9b', ombre: 'rgba(4,4,24,.42)', mur: '#8792c8', murC: '#cdd6ff', murF: '#3a4178', fond: '#0b0e2a', texte: '#eef0ff', accent: '#4fe3ff', drapeau: '#ff4fa8', neon: '#4fe3ff' },
];
const TUYAUX = ['#ff9a3c', '#5ad1ff', '#d57bff', '#8be04e'];
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function rond(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function ovale(g, x, y, rx, ry, a) { g.save(); g.translate(x, y); if (a) g.rotate(a); g.scale(rx, ry); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.restore(); }
function trace(g, P) { g.beginPath(); for (let i = 0; i < P.length; i++) { if (i) g.lineTo(P[i][0], P[i][1]); else g.moveTo(P[i][0], P[i][1]); } g.closePath(); }
function cadre(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function tracerZone(g, z) { if (z.c) rond(g, z.c[0], z.c[1], z.c[2]); else if (z.q) { g.beginPath(); g.rect(z.q[0], z.q[1], z.q[2], z.q[3]); } else trace(g, z.p); }
function boite(z) { if (z.c) return [z.c[0] - z.c[2], z.c[1] - z.c[2], z.c[2] * 2, z.c[2] * 2]; if (z.q) return z.q; const X = z.p.map(p => p[0]), Y = z.p.map(p => p[1]), x = Math.min.apply(null, X), y = Math.min.apply(null, Y); return [x, y, Math.max.apply(null, X) - x, Math.max.apply(null, Y) - y]; }
function distSeg(x, y, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); }

/* ---------- éléments posés autour du parcours ---------- */
const FLEURS = ['#ff6f91', '#ffd447', '#ffffff', '#b784ff', '#ff9a52'];
function fleur(g, x, y, r, c) { g.fillStyle = 'rgba(10,30,8,.3)'; rond(g, x + 1.5, y + 2.5, r * 1.3); g.fill(); g.fillStyle = c; for (let i = 0; i < 5; i++) { rond(g, x + Math.cos(i * 1.257) * r * 0.8, y + Math.sin(i * 1.257) * r * 0.8, r * 0.62); g.fill(); } g.fillStyle = c === '#ffd447' ? '#b86a1c' : '#ffd447'; rond(g, x, y, r * 0.5); g.fill(); }
function buisson(g, x, y, r, R) { g.fillStyle = 'rgba(8,24,6,.35)'; ovale(g, x + 5, y + 8, r * 1.1, r * 0.95); g.fill(); const C = ['#1f4d1a', '#2f6b25', '#418a33', '#5aa544']; for (let k = 0; k < 4; k++) { g.fillStyle = C[k]; const q = r * (1 - k * 0.2); for (let i = 0; i < 7; i++) { const a = i * 0.9 + k * 0.5; rond(g, x - k * 1.5 + Math.cos(a) * q * 0.6, y - k * 2.4 + Math.sin(a) * q * 0.6, q * 0.42); g.fill(); } } if (R() < 0.6) for (let i = 0; i < 4; i++) { g.fillStyle = FLEURS[(R() * 5) | 0]; rond(g, x + (R() - 0.5) * r * 1.2, y + (R() - 0.6) * r * 1.2, 2.6); g.fill(); } }
function palmier(g, x, y, r) { g.fillStyle = 'rgba(70,44,12,.3)'; ovale(g, x + 12, y + 16, r * 0.95, r * 0.8); g.fill(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = i % 2 ? '#2f8a4a' : '#3fa65a'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.5, -r * 0.3, r, 0); g.quadraticCurveTo(r * 0.5, r * 0.2, 0, 0); g.fill(); g.strokeStyle = 'rgba(10,50,24,.5)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(3, 0); g.lineTo(r * 0.92, 0); g.stroke(); g.restore(); } g.fillStyle = '#7a4a22'; for (let i = 0; i < 3; i++) { rond(g, x + Math.cos(i * 2.1) * 5, y + Math.sin(i * 2.1) * 5, 5); g.fill(); } }
function etoileMer(g, x, y, r, c) { g.fillStyle = 'rgba(80,50,14,.25)'; rond(g, x + 2, y + 3, r); g.fill(); g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? r * 0.45 : r * 1.2; if (i) g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else g.moveTo(x + q, y); } g.closePath(); g.fill(); }
function caillou(g, x, y, r, a, b) { g.fillStyle = 'rgba(0,0,0,.22)'; ovale(g, x + 4, y + 6, r * 1.05, r * 0.85); g.fill(); g.fillStyle = a; ovale(g, x, y, r, r * 0.82); g.fill(); g.fillStyle = b; ovale(g, x - r * 0.2, y - r * 0.25, r * 0.6, r * 0.42); g.fill(); }
function sapin(g, x, y, r) { g.fillStyle = 'rgba(60,100,150,.28)'; ovale(g, x + 9, y + 12, r, r * 0.9); g.fill(); for (let k = 0; k < 3; k++) { const q = r * (1 - k * 0.3); g.fillStyle = ['#2c6e63', '#3f8d7d', '#ffffff'][k]; g.beginPath(); for (let i = 0; i < 18; i++) { const a = i * TAU / 18 + k * 0.17, d = i % 2 ? q * 0.68 : q; if (i) g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill(); } }
function planete(g, x, y, r, c1, c2, anneau) { const G = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05); G.addColorStop(0, c1); G.addColorStop(1, c2); g.fillStyle = G; rond(g, x, y, r); g.fill(); g.save(); rond(g, x, y, r); g.clip(); g.globalAlpha = 0.22; g.fillStyle = '#fff'; for (let i = -2; i < 3; i++) g.fillRect(x - r, y + i * r * 0.42, r * 2, r * 0.13); g.restore(); if (anneau) { g.strokeStyle = 'rgba(255,230,190,.7)'; g.lineWidth = r * 0.12; g.save(); g.translate(x, y); g.rotate(-0.4); g.scale(1.65, 0.42); g.beginPath(); g.arc(0, 0, r, 0.15, Math.PI - 0.15); g.restore(); g.stroke(); } }
export function pingouin(g, x, y, a, s) {                  // vu de dessus, bec vers a
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = '#1c2436'; ovale(g, 0, 0, 1.25, 0.86); g.fill(); g.fillStyle = '#29344d'; ovale(g, -0.2, -0.78, 0.62, 0.24, 0.35); g.fill(); ovale(g, -0.2, 0.78, 0.62, 0.24, -0.35); g.fill();
  g.fillStyle = '#ffffff'; ovale(g, 0.16, 0, 0.72, 0.5); g.fill(); g.fillStyle = '#1c2436'; rond(g, 0.92, 0, 0.52); g.fill(); g.fillStyle = '#ffa23c'; g.beginPath(); g.moveTo(1.34, -0.2); g.lineTo(1.86, 0); g.lineTo(1.34, 0.2); g.closePath(); g.fill();
  g.fillStyle = '#fff'; rond(g, 1.06, -0.24, 0.13); g.fill(); rond(g, 1.06, 0.24, 0.13); g.fill(); g.restore();
}
function alentours(g, th, libre, R) {
  const pose = [];                                        // éléments déjà posés : rien ne se chevauche
  const essais = (n, m, fn) => { for (let i = 0, k = 0; i < n * 14 && k < n; i++) { const x = R() * AR, y = R() * AR; if (libre(x, y, m) && !pose.some(q => Math.hypot(q[0] - x, q[1] - y) < (q[2] + m) * 0.72)) { fn(x, y); pose.push([x, y, m]); k++; } } };
  if (th === 0) {
    g.globalAlpha = 0.5; for (let i = 0; i < 1500; i++) { g.strokeStyle = R() < 0.5 ? '#3d7430' : '#23491b'; g.lineWidth = 1.3; const x = R() * AR, y = R() * AR; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 5, y - 4 - R() * 5); g.stroke(); } g.globalAlpha = 1;
    essais(15, 44, (x, y) => buisson(g, x, y, 22 + R() * 15, R)); essais(9, 30, (x, y) => caillou(g, x, y, 7 + R() * 9, '#8d938b', '#b9beb4')); essais(64, 24, (x, y) => fleur(g, x, y, 4.5 + R() * 3, FLEURS[(R() * 5) | 0]));
  } else if (th === 1) {
    for (let i = 0; i < 1700; i++) { g.fillStyle = R() < 0.5 ? 'rgba(170,126,60,.28)' : 'rgba(255,244,210,.4)'; g.fillRect(R() * AR, R() * AR, 2, 2); }
    g.strokeStyle = 'rgba(170,126,60,.22)'; g.lineWidth = 3; for (let i = 0; i < 17; i++) { const y = i * 52 + 10; g.beginPath(); for (let x = -10; x <= AR + 10; x += 30) g.lineTo(x, y + Math.sin(x / 70 + i * 1.7) * 9); g.stroke(); }
    // la mer lèche deux coins
    for (const c of [[-30, AR + 30], [AR + 40, -40]]) for (let k = 0; k < 4; k++) { g.fillStyle = ['rgba(255,255,255,.75)', '#79d3d6', '#3fb2c6', '#1f8fb0'][k]; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, d = 172 - k * 17 + Math.sin(a * 7 + k) * 6; g.lineTo(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d); } g.closePath(); g.fill(); }
    essais(8, 56, (x, y) => palmier(g, x, y, 38 + R() * 14)); essais(11, 34, (x, y) => caillou(g, x, y, 9 + R() * 11, '#9a8468', '#c9b594')); essais(16, 26, (x, y) => etoileMer(g, x, y, 7 + R() * 3, R() < 0.5 ? '#ff8a5c' : '#e8607a')); essais(24, 22, (x, y) => { g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(x, y, 5, Math.PI, 0); g.closePath(); g.fill(); g.strokeStyle = '#d99a86'; g.lineWidth = 1; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + i * 3, y - 4.4); g.stroke(); } });
  } else if (th === 2) {
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(150,190,225,' + (0.1 + R() * 0.14) + ')'; ovale(g, R() * AR, R() * AR, 40 + R() * 70, 14 + R() * 20, R()); g.fill(); }
    g.strokeStyle = 'rgba(110,165,210,.5)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { let x = R() * AR, y = R() * AR, a = R() * TAU; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 1.3; x += Math.cos(a) * 24; y += Math.sin(a) * 24; g.lineTo(x, y); } g.stroke(); }
    essais(15, 46, (x, y) => sapin(g, x, y, 27 + R() * 14)); essais(8, 40, (x, y) => { caillou(g, x, y, 15 + R() * 10, '#a9d3f0', '#e9f7ff'); }); essais(7, 36, (x, y) => { const a = Math.atan2(AR / 2 - y, AR / 2 - x); g.fillStyle = 'rgba(60,100,150,.3)'; ovale(g, x + 4, y + 6, 15, 11); g.fill(); pingouin(g, x, y, a, 11); });
    for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(255,255,255,.9)'; rond(g, R() * AR, R() * AR, 1 + R() * 1.6); g.fill(); }
  } else {
    for (let i = 0; i < 5; i++) { const x = R() * AR, y = R() * AR, r = 150 + R() * 170, G = g.createRadialGradient(x, y, 0, x, y, r), c = ['120,60,200', '30,110,200', '200,50,140'][i % 3]; G.addColorStop(0, 'rgba(' + c + ',.42)'); G.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = G; g.fillRect(0, 0, AR, AR); }
    for (let i = 0; i < 620; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.25 + R() * 0.7).toFixed(2) + ')'; const q = R() < 0.07 ? 2.6 : 1.2; g.fillRect(R() * AR, R() * AR, q, q); }
    essais(4, 52, (x, y) => { const k = (R() * 4) | 0; planete(g, x, y, 17 + R() * 22, ['#ffd9a0', '#a8f0ff', '#ffb0d8', '#d6c2ff'][k], ['#b5541c', '#1c6fb0', '#a02a70', '#4a34a0'][k], R() < 0.5); });
    essais(12, 26, (x, y) => caillou(g, x, y, 5 + R() * 9, '#5c6188', '#8a90b8'));
  }
}
/* ---------- îlots ---------- */
function ilotRond(g, th, x, y, r, T) {
  g.fillStyle = T.ombre; ovale(g, x + 8, y + 11, r * 1.04, r); g.fill();
  if (th === 3) { planete(g, x, y, r, '#ffe0b0', '#b0521f', false); g.strokeStyle = 'rgba(255,240,220,.55)'; g.lineWidth = 2; rond(g, x, y, r - 1); g.stroke(); return; }
  if (th === 0) { g.fillStyle = '#7d4a2a'; rond(g, x, y, r); g.fill(); g.fillStyle = '#b06a3e'; rond(g, x - 1, y - 2, r * 0.93); g.fill(); g.fillStyle = '#4a2a16'; rond(g, x, y - 1, r * 0.8); g.fill(); const R = rng(x * 7 + y); for (let i = 0; i < 15; i++) { const a = i * 2.4, d = r * 0.66 * Math.sqrt((i + 0.5) / 15); g.fillStyle = i % 2 ? '#3f8a33' : '#57a544'; rond(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.2); g.fill(); } for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.6, d = r * 0.6 * Math.sqrt((i + 0.5) / 9); fleur(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.11 + 1.6, FLEURS[(R() * 5) | 0]); } return; }
  const c = th === 1 ? ['#5e4c3a', '#8f7a60', '#b9a586'] : ['#6fa9d4', '#b5dcf5', '#f2fbff'];
  for (let k = 0; k < 3; k++) { g.fillStyle = c[k]; g.beginPath(); for (let i = 0; i < 11; i++) { const a = i * TAU / 11, d = r * (1 - k * 0.24) * (0.94 + 0.06 * Math.sin(i * 5 + k)); g.lineTo(x - k * 1.6 + Math.cos(a) * d, y - k * 3 + Math.sin(a) * d); } g.closePath(); g.fill(); }
}
function ilotPlein(g, P, T) {
  g.save(); g.translate(7, 10); g.fillStyle = T.ombre; trace(g, P); g.fill(); g.restore();
  g.fillStyle = T.murF; trace(g, P); g.fill(); g.save(); trace(g, P); g.clip(); g.translate(0, -3); g.fillStyle = T.mur; trace(g, P); g.fill(); g.lineWidth = 5; g.strokeStyle = T.murC; trace(g, P); g.stroke(); g.restore();
  if (T.neon) { g.strokeStyle = T.neon; g.lineWidth = 1.6; trace(g, P); g.stroke(); }
}

/* ---------- le trou entier, une fois ---------- */
export function peindreTrou(H, th, taille, o) {
  o = o || {}; const T = THEMES[th] || THEMES[0], cv = document.createElement('canvas'); cv.width = cv.height = taille; const g = cv.getContext('2d'), s = taille / AR; g.setTransform(s, 0, 0, s, 0, 0);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.fillStyle = T.fond; g.fillRect(0, 0, AR, AR);
  const P = H.bord, R = rng(1000 + H.def.d[0] * 31 + H.def.h[0] * 17 + H.def.h[1]), n = P.length;
  const libre = (x, y, m) => { if (dansZone({ p: P }, x, y)) return false; for (let i = 0; i < n; i++) if (distSeg(x, y, P[i], P[(i + 1) % n]) < m) return false; return true; };
  if (!o.contrast) alentours(g, th, libre, R);
  // muret : ombre portée, flanc, dessus, arête claire
  g.save(); g.translate(9, 13); g.strokeStyle = T.ombre; g.lineWidth = 34; trace(g, P); g.stroke(); g.restore();
  g.save(); g.translate(0, 4); g.strokeStyle = T.murF; g.lineWidth = 32; trace(g, P); g.stroke(); g.restore();
  g.strokeStyle = T.mur; g.lineWidth = 29; trace(g, P); g.stroke(); g.strokeStyle = T.murC; g.lineWidth = 19; g.globalAlpha = 0.55; trace(g, P); g.stroke(); g.globalAlpha = 1;
  { let L = 0; g.strokeStyle = T.murF; g.lineWidth = 1.8; g.globalAlpha = 0.65; const pas = T.bois ? 46 : 62; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; for (let d = pas - (L % pas); d < l; d += pas) { const x = a[0] + ux * d, y = a[1] + uy * d; g.beginPath(); g.moveTo(x - uy * 14, y + ux * 14); g.lineTo(x + uy * 14, y - ux * 14); g.stroke(); } L += l; } g.globalAlpha = 1; }
  if (T.neon) { g.strokeStyle = T.neon; g.globalAlpha = 0.25; g.lineWidth = 9; trace(g, P); g.stroke(); g.globalAlpha = 1; }
  // gazon tondu en bandes
  g.save(); trace(g, P); g.clip(); g.fillStyle = T.g1; g.fillRect(0, 0, AR, AR); g.fillStyle = T.g2;
  g.save(); g.translate(AR / 2, AR / 2); g.rotate(-0.5); for (let i = -14; i < 14; i++) if (i & 1) g.fillRect(-AR, i * 44, AR * 2, 44); g.restore();
  if (th === 3) { g.strokeStyle = 'rgba(160,180,255,.13)'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i <= AR; i += 42) { g.moveTo(i, 0); g.lineTo(i, AR); g.moveTo(0, i); g.lineTo(AR, i); } g.stroke(); }
  else if (!o.contrast) for (let i = 0; i < 2600; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,30,0,.09)'; g.fillRect(R() * AR, R() * AR, 1.6, 3.2); }
  for (const a of H.g) { const c = a[3] > 0 ? '150,120,255' : '255,110,140'; const G = g.createRadialGradient(a[0], a[1], 0, a[0], a[1], a[2]); G.addColorStop(0, 'rgba(' + c + ',.42)'); G.addColorStop(1, 'rgba(' + c + ',.03)'); g.fillStyle = G; rond(g, a[0], a[1], a[2]); g.fill(); g.strokeStyle = 'rgba(' + c + ',.55)'; g.lineWidth = 1.6; g.setLineDash([7, 8]); rond(g, a[0], a[1], a[2] - 1); g.stroke(); g.setLineDash([]); }
  for (const z of H.z) {
    const B = boite(z);
    if (z.k === 'sable') { g.fillStyle = 'rgba(90,60,14,.35)'; g.save(); g.translate(2, 3); tracerZone(g, z); g.fill(); g.restore(); g.fillStyle = th === 2 ? '#f6fbff' : th === 3 ? '#a9a3c9' : '#f0d998'; tracerZone(g, z); g.fill(); g.save(); tracerZone(g, z); g.clip(); g.strokeStyle = th === 2 ? 'rgba(120,170,210,.45)' : 'rgba(150,110,40,.38)'; g.lineWidth = 1.6; for (let y = B[1] - 6; y < B[1] + B[3] + 8; y += 8) { g.beginPath(); for (let x = B[0]; x <= B[0] + B[2]; x += 10) g.lineTo(x, y + Math.sin(x / 13 + y) * 2.4); g.stroke(); } g.restore(); g.strokeStyle = 'rgba(120,84,26,.45)'; g.lineWidth = 2.4; tracerZone(g, z); g.stroke(); }
    else if (z.k === 'glace') { g.fillStyle = th === 3 ? 'rgba(120,220,255,.42)' : 'rgba(214,241,255,.88)'; tracerZone(g, z); g.fill(); g.save(); tracerZone(g, z); g.clip(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 7; for (let i = 0; i < 9; i++) { const x = B[0] + R() * B[2], y = B[1] + R() * B[3], l = 30 + R() * 60; g.globalAlpha = 0.25 + R() * 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.7); g.stroke(); } g.globalAlpha = 1; g.strokeStyle = 'rgba(90,160,210,.45)'; g.lineWidth = 1.2; for (let i = 0; i < 7; i++) { let x = B[0] + R() * B[2], y = B[1] + R() * B[3], a = R() * TAU; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { a += (R() - 0.5) * 1.6; x += Math.cos(a) * 18; y += Math.sin(a) * 18; g.lineTo(x, y); } g.stroke(); } g.restore(); g.strokeStyle = 'rgba(120,190,230,.7)'; g.lineWidth = 2; tracerZone(g, z); g.stroke(); }
    else if (z.k === 'eau') { g.fillStyle = '#e9d3a0'; if (th === 2) g.fillStyle = '#f4fbff'; g.save(); tracerZone(g, z); g.lineWidth = 9; g.strokeStyle = g.fillStyle; g.stroke(); g.restore(); const G = g.createLinearGradient(0, B[1], 0, B[1] + B[3]); G.addColorStop(0, '#1b7fae'); G.addColorStop(1, '#2fa9cf'); g.fillStyle = G; tracerZone(g, z); g.fill(); g.save(); tracerZone(g, z); g.clip(); g.strokeStyle = 'rgba(6,40,70,.4)'; g.lineWidth = 12; g.translate(2, 5); tracerZone(g, z); g.stroke(); g.restore(); }
    else if (z.k === 'vide') { const c = z.c, G = g.createRadialGradient(c[0], c[1], c[2] * 0.3, c[0], c[1], c[2] * 2.3); G.addColorStop(0, '#000'); G.addColorStop(0.42, '#05030f'); G.addColorStop(0.5, 'rgba(255,150,60,.85)'); G.addColorStop(1, 'rgba(160,60,220,0)'); g.fillStyle = G; rond(g, c[0], c[1], c[2] * 2.3); g.fill(); }
    else if (z.k === 'pont') {
      if (z.c) { g.fillStyle = th === 2 ? '#f4fbff' : '#efd9a4'; rond(g, z.c[0], z.c[1], z.c[2] + 5); g.fill(); g.fillStyle = T.g1; rond(g, z.c[0], z.c[1], z.c[2] - 5); g.fill(); g.save(); rond(g, z.c[0], z.c[1], z.c[2] - 5); g.clip(); g.fillStyle = T.g2; for (let i = -6; i < 6; i += 2) g.fillRect(z.c[0] - z.c[2], z.c[1] + i * 20, z.c[2] * 2, 20); g.restore(); }
      else { const h = B[2] > B[3], q = z.q, b = th === 2 ? ['#dff1fd', '#bcdcf2', '#8fbede'] : ['#c08a55', '#a87343', '#5f3a1c']; g.fillStyle = 'rgba(0,20,40,.35)'; g.fillRect(q[0] + (h ? 0 : 6), q[1] + (h ? 8 : 0), q[2], q[3]); const N = Math.round((h ? q[2] : q[3]) / 15), w = (h ? q[2] : q[3]) / N; for (let i = 0; i < N; i++) { g.fillStyle = b[i & 1]; if (h) g.fillRect(q[0] + i * w, q[1], w - 1.4, q[3]); else g.fillRect(q[0], q[1] + i * w, q[2], w - 1.4); } g.fillStyle = b[2]; if (h) { g.fillRect(q[0], q[1] - 2, q[2], 4); g.fillRect(q[0], q[1] + q[3] - 2, q[2], 4); } else { g.fillRect(q[0] - 2, q[1], 4, q[3]); g.fillRect(q[0] + q[2] - 2, q[1], 4, q[3]); } }
    }
    else if (z.k === 'pente') { const cx = B[0] + B[2] / 2, cy = B[1] + B[3] / 2, c = Math.cos(z.a), k = Math.sin(z.a), d = Math.abs(c) * B[2] / 2 + Math.abs(k) * B[3] / 2, G = g.createLinearGradient(cx - c * d, cy - k * d, cx + c * d, cy + k * d); G.addColorStop(0, 'rgba(255,255,220,.38)'); G.addColorStop(0.5, 'rgba(255,255,220,.05)'); G.addColorStop(1, 'rgba(0,40,0,.32)'); g.fillStyle = G; tracerZone(g, z); g.fill(); }
    else if (z.k === 'turbo') { g.fillStyle = 'rgba(20,16,40,.72)'; tracerZone(g, z); g.fill(); g.strokeStyle = '#ffb02e'; g.lineWidth = 3; tracerZone(g, z); g.stroke(); }
  }
  g.save(); g.translate(5, 8); g.strokeStyle = T.ombre; g.lineWidth = 15; trace(g, P); g.stroke(); g.restore();             // ombre du muret sur le gazon
  (H.def.i || []).forEach((d, i) => { if (d.c) ilotRond(g, th, d.c[0], d.c[1], d.c[2], T); else ilotPlein(g, H.ilots[i], T); });
  { const d = H.def.d; g.fillStyle = 'rgba(0,0,0,.2)'; cadre(g, d[0] - 25, d[1] - 17, 54, 40, 7); g.fill(); g.fillStyle = th === 3 ? '#2b3170' : '#3f7d3a'; cadre(g, d[0] - 27, d[1] - 20, 54, 40, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; cadre(g, d[0] - 24, d[1] - 17, 48, 34, 5); g.stroke(); g.fillStyle = '#fff'; for (const q of [-1, 1]) { rond(g, d[0], d[1] + q * 12, 2.4); g.fill(); } }   // tapis de départ
  H.t.forEach((t, i) => { const c = TUYAUX[i % 4]; for (const k of [0, 1]) { const x = t[k * 2], y = t[k * 2 + 1]; g.fillStyle = 'rgba(0,0,0,.3)'; rond(g, x + 3, y + 5, 24); g.fill(); g.fillStyle = c; rond(g, x, y, 22); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; rond(g, x, y, 20); g.stroke(); g.fillStyle = k ? 'rgba(20,16,34,.75)' : '#0b0812'; rond(g, x, y, k ? 13 : 16); g.fill(); if (k) { g.save(); g.translate(x, y); g.rotate(t[4]); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(10, 0); g.lineTo(-5, -8); g.lineTo(-5, 8); g.closePath(); g.fill(); g.restore(); } } });
  { const h = H.def.h; g.fillStyle = 'rgba(255,255,255,.22)'; rond(g, h[0], h[1], HR + 13); g.fill(); g.fillStyle = 'rgba(255,255,255,.95)'; rond(g, h[0], h[1], HR + 2.6); g.fill(); const G = g.createRadialGradient(h[0], h[1] + 5, 2, h[0], h[1], HR); G.addColorStop(0, '#2c2620'); G.addColorStop(1, '#070504'); g.fillStyle = G; rond(g, h[0], h[1], HR); g.fill(); }
  g.restore();
  if (T.neon || o.contrast) { g.strokeStyle = o.contrast ? '#fff' : T.neon; g.lineWidth = o.contrast ? 4 : 2.4; trace(g, P); g.stroke(); }
  else { g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; trace(g, P); g.stroke(); }
  return cv;
}

/* ---------- éléments vivants ---------- */
function chevrons(g, z, now, col, pas, ep, v) {
  const B = boite(z), cx = B[0] + B[2] / 2, cy = B[1] + B[3] / 2, L = Math.abs(Math.cos(z.a)) * B[2] / 2 + Math.abs(Math.sin(z.a)) * B[3] / 2, W = (Math.abs(Math.sin(z.a)) * B[2] / 2 + Math.abs(Math.cos(z.a)) * B[3] / 2) * 0.55, d0 = (now * v) % pas;
  g.save(); tracerZone(g, z); g.clip(); g.translate(cx, cy); g.rotate(z.a); g.strokeStyle = col; g.lineWidth = ep; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let d = -L - pas + d0; d < L + pas; d += pas) { g.globalAlpha = 0.35 + 0.5 * Math.max(0, 1 - Math.abs(d) / L); g.beginPath(); g.moveTo(d - W * 0.4, -W); g.lineTo(d + W * 0.4, 0); g.lineTo(d - W * 0.4, W); g.stroke(); }
  g.restore();
}
export function vieSol(g, H, th, now, flat) {              // sous les balles : eau, pentes, turbos, attraction
  for (const z of H.z) {
    if (z.k === 'eau') { const B = boite(z); g.save(); tracerZone(g, z); g.clip(); for (const q of H.z) if (q.k === 'pont') { /* les ponts couvrent l'eau : on ne dessine pas de reflet dessus */ g.beginPath(); g.rect(-9, -9, AR + 18, AR + 18); if (q.c) g.arc(q.c[0], q.c[1], q.c[2] + 5, 0, TAU, true); else { const b = q.q; g.moveTo(b[0], b[1]); g.lineTo(b[0], b[1] + b[3]); g.lineTo(b[0] + b[2], b[1] + b[3]); g.lineTo(b[0] + b[2], b[1]); g.closePath(); } g.clip(); } g.strokeStyle = 'rgba(214,247,255,.5)'; g.lineWidth = 2.2; g.lineCap = 'round'; for (let i = 0, y = B[1] + 14; y < B[1] + B[3]; y += 24, i++) { const w = 26, x0 = B[0] - 40 + ((now * 0.012 + i * 47) % 78); for (let x = x0; x < B[0] + B[2]; x += 78) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 4, y - 5, x + w / 2, y); g.quadraticCurveTo(x + w * 0.75, y + 5, x + w, y); g.stroke(); } } g.restore(); }
    else if (z.k === 'turbo') chevrons(g, z, now, '#ffcf4a', 34, 6, 0.09); else if (z.k === 'pente') chevrons(g, z, now, 'rgba(255,255,255,.55)', 62, 4, 0.02);
    else if (z.k === 'vide') { const c = z.c; g.save(); g.translate(c[0], c[1]); g.rotate(now / 700); g.strokeStyle = 'rgba(255,190,110,.8)'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.rotate(TAU / 3); g.beginPath(); for (let k = 0; k < 14; k++) { const r = c[2] * (0.9 + k * 0.09), a = k * 0.17; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); } g.restore(); }
  }
  if (!flat) for (const a of H.g) for (let i = 0; i < 3; i++) { const t = (now / 2600 + i / 3) % 1, r = a[2] * (a[3] > 0 ? 1 - t : t); g.strokeStyle = 'rgba(' + (a[3] > 0 ? '190,170,255,' : '255,150,170,') + (0.5 * (1 - Math.abs(t * 2 - 1))).toFixed(2) + ')'; g.lineWidth = 2; rond(g, a[0], a[1], Math.max(1, r)); g.stroke(); }
}
export function dessinerChampi(g, th, o, k) {              // k : 0..1 rebond récent
  const x = o[0], y = o[1], r = o[2] * (1 + 0.22 * k);
  g.fillStyle = 'rgba(0,20,0,.3)'; ovale(g, x + 6, y + 9, r * 1.02, r * 0.95); g.fill();
  if (th === 1) { g.fillStyle = '#6b4020'; rond(g, x, y, r); g.fill(); g.fillStyle = '#a8703e'; rond(g, x, y - 2, r * 0.86); g.fill(); g.strokeStyle = '#6b4020'; g.lineWidth = 1.6; for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(x + i * r * 0.32, y - r * 0.74); g.lineTo(x + i * r * 0.32, y + r * 0.68); g.stroke(); } g.strokeStyle = '#d6dae0'; g.lineWidth = 3; rond(g, x, y - 1, r * 0.93); g.stroke(); return; }
  g.fillStyle = '#8f1d1a'; rond(g, x, y + 2, r); g.fill(); g.fillStyle = k > 0.05 ? '#ff6a55' : '#e63f35'; rond(g, x, y - 1, r * 0.96); g.fill(); g.fillStyle = '#fff6e8'; rond(g, x, y - 2, r * 0.26); g.fill(); for (let i = 0; i < 6; i++) { rond(g, x + Math.cos(i * TAU / 6 + 0.4) * r * 0.62, y - 1 + Math.sin(i * TAU / 6 + 0.4) * r * 0.62, r * 0.15); g.fill(); } g.fillStyle = 'rgba(255,255,255,.28)'; ovale(g, x - r * 0.35, y - r * 0.45, r * 0.34, r * 0.2, -0.6); g.fill();
}
export function dessinerMobiles(g, H, th, t, M) {          // t : ticks du trou (fractionnaires) ; M : capsules de mobiles(H, t)
  let i = 0;
  for (const o of H.m) {
    if (o.k === 'moulin') {
      for (const omb of [1, 0]) for (let k = 0; k < o.n; k++) { const a = o.w * t + k * TAU / o.n; g.save(); g.translate(o.x + (omb ? 7 : 0), o.y + (omb ? 10 : 0)); g.rotate(a); if (omb) { g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(6, -9, o.L, 18); } else if (th === 3) { g.fillStyle = '#c9d2ee'; g.fillRect(0, -2.5, o.L, 5); g.fillStyle = '#2a58c8'; g.fillRect(o.L * 0.3, -8, o.L * 0.74, 16); g.strokeStyle = '#a9c4ff'; g.lineWidth = 1.2; for (let q = 0; q <= 4; q++) { const x = o.L * (0.3 + q * 0.185); g.beginPath(); g.moveTo(x, -8); g.lineTo(x, 8); g.stroke(); } g.strokeRect(o.L * 0.3, -8, o.L * 0.74, 16); g.beginPath(); g.moveTo(o.L * 0.3, 0); g.lineTo(o.L * 1.04, 0); g.stroke(); } else { g.fillStyle = '#6b4220'; g.fillRect(0, -3, o.L + 5, 6); g.fillStyle = k % 2 ? '#fff6e2' : '#e8574a'; g.fillRect(o.L * 0.24, -9, o.L * 0.8, 18); g.strokeStyle = 'rgba(90,50,20,.6)'; g.lineWidth = 1.5; g.strokeRect(o.L * 0.24, -9, o.L * 0.8, 18); for (let q = 1; q < 5; q++) { const x = o.L * (0.24 + q * 0.16); g.beginPath(); g.moveTo(x, -9); g.lineTo(x, 9); g.stroke(); } g.fillStyle = '#6b4220'; g.fillRect(0, -2, o.L + 5, 4); } g.restore(); }
      g.fillStyle = th === 3 ? '#8792c8' : '#7a4a24'; rond(g, o.x, o.y, 14); g.fill(); g.fillStyle = th === 3 ? '#e8ecff' : '#d79a58'; rond(g, o.x - 1, o.y - 2, 10); g.fill(); g.fillStyle = th === 3 ? '#ff4fa8' : '#7a4a24'; rond(g, o.x - 1, o.y - 2, 3.6); g.fill(); i += o.n;
    } else {
      const m = M[i++], x = m[5], y = m[6]; g.fillStyle = 'rgba(0,30,60,.28)'; ovale(g, x + 6, y + 9, o.L + 13, 16, o.a); g.fill();
      if (th === 2) { const s = m[7] >= 0 ? 0 : Math.PI; pingouin(g, x, y, s, 17); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.lineCap = 'round'; for (const q of [-7, 7]) { g.beginPath(); g.moveTo(x - Math.cos(s) * 27, y + q); g.lineTo(x - Math.cos(s) * (30 + Math.abs(m[7]) * 4), y + q); g.stroke(); } }
      else { g.save(); g.translate(x, y); g.rotate(o.a); const L = o.L + 15; g.fillStyle = '#5a3418'; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.7, -17, 0, -16); g.quadraticCurveTo(L * 0.7, -17, L, 0); g.quadraticCurveTo(L * 0.7, 17, 0, 16); g.quadraticCurveTo(-L * 0.7, 17, -L, 0); g.fill(); g.fillStyle = '#b57c46'; g.beginPath(); g.moveTo(-L * 0.86, 0); g.quadraticCurveTo(-L * 0.6, -12, 0, -11.5); g.quadraticCurveTo(L * 0.6, -12, L * 0.86, 0); g.quadraticCurveTo(L * 0.6, 12, 0, 11.5); g.quadraticCurveTo(-L * 0.6, 12, -L * 0.86, 0); g.fill(); g.fillStyle = '#7a4a24'; for (const q of [-0.4, 0.05, 0.5]) g.fillRect(L * q - 3, -11, 6, 22); g.strokeStyle = '#e9d3a0'; g.lineWidth = 3; g.lineCap = 'round'; g.save(); g.rotate(0.5 * Math.sin(t / 9)); g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 26); g.stroke(); g.restore(); g.restore(); }
    }
  }
}
export function drapeau(g, H, th, now, alpha, couleur) {
  const x = H.h[0], y = H.h[1], T = THEMES[th], h = 70, w = th === 3 ? 0 : 1; g.save(); g.globalAlpha = alpha;
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 34, y + 16); g.stroke();
  g.strokeStyle = '#f4f4f4'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke(); g.fillStyle = couleur || T.drapeau; g.beginPath(); g.moveTo(x, y - h);
  const N = 8, L = 40; for (let i = 0; i <= N; i++) g.lineTo(x + L * i / N, y - h + 4 * (i / N) + w * Math.sin(now / 190 - i * 0.8) * 3.4 * i / N); for (let i = N; i >= 0; i--) g.lineTo(x + L * i / N, y - h + 26 - 5 * (i / N) + w * Math.sin(now / 190 - i * 0.8) * 3.4 * i / N); g.closePath(); g.fill();
  if (th === 1) { g.fillStyle = '#fff'; rond(g, x + 18, y - h + 12, 5); g.fill(); g.fillRect(x + 15.5, y - h + 15, 5, 4); g.fillStyle = '#1d1a24'; rond(g, x + 16.2, y - h + 12, 1.3); g.fill(); rond(g, x + 19.8, y - h + 12, 1.3); g.fill(); }
  g.restore();
}
export { cadre, ovale, rond };
