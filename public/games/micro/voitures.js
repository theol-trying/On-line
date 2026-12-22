// VOITURES de Micro Machines (22/12) : dix modèles de petites voitures-jouets vues de dessus, un par siège — la silhouette identifie la
// voiture même sans les couleurs. Carrosserie cuite dans un sprite (tôle éclairée du haut-gauche de la voiture, vitres à reflets, ailerons,
// galeries, pilotes…) ; roues avant qui braquent, feux et ombre au sol sont dessinés par-dessus à chaque image (drawCar, client.js).
import { rr, hexRgb, mix, rgbStr } from './rendu.js';
export const MODELES = ['proto', 'mini', 'pickup', 'formule', 'fourgon', 'buggy', 'taxi', 'cabriolet', 'muscle', 'glacier'];
// empattement et taille des roues par modèle : [x avant, x arrière, y, longueur, largeur]
export const ROUES = [[0.3, -0.3, 1, 7.4, 4.4], [0.27, -0.27, 1, 7, 4], [0.29, -0.31, 1, 8, 4.4], [0.27, -0.33, -0.6, 8.4, 5.4], [0.31, -0.31, 1, 7, 4], [0.3, -0.31, -1.4, 9, 5.6], [0.3, -0.3, 1, 7, 4], [0.3, -0.29, 1, 7, 4.2], [0.3, -0.3, 0.8, 8, 5], [0.31, -0.31, 1, 7, 4]];

export function dessinerCarrosserie(g, modele, col, o) {
  const L = o.L, W = o.W, n = o.contraste, b = hexRgb(col), H = L / 2, D = W / 2;
  const C = { base: col, fonce: rgbStr(mix(b, [10, 8, 16], 0.46)), nuit: rgbStr(mix(b, [10, 8, 16], 0.72)), clair: rgbStr(mix(b, [255, 255, 255], 0.5)), blanc: rgbStr(mix(b, [255, 255, 255], 0.86)) };
  const tole = g.createLinearGradient(0, -D, 0, D); tole.addColorStop(0, C.clair); tole.addColorStop(0.24, C.base); tole.addColorStop(0.7, C.base); tole.addColorStop(1, C.fonce);
  const caisse = (f, c) => { g.beginPath(); f(); g.closePath(); g.fillStyle = c || tole; g.fill(); g.strokeStyle = n ? '#ffffff' : C.nuit; g.lineWidth = n ? 1.8 : 1.1; g.stroke(); };
  const boite = (x, y, w, h, r, c, bord) => { g.beginPath(); rr(g, x, y, w, h, r); g.fillStyle = c; g.fill(); if (bord) { g.strokeStyle = bord; g.lineWidth = 0.7; g.stroke(); } };
  const vitre = (x, y, w, h, r) => { boite(x, y, w, h, r, '#182338'); g.fillStyle = 'rgba(150,205,240,0.55)'; g.beginPath(); g.moveTo(x + w * 0.15, y + 0.7); g.lineTo(x + w * 0.85, y + 0.7); g.lineTo(x + w * 0.45, y + h * 0.42); g.lineTo(x + w * 0.05, y + h * 0.42); g.closePath(); g.fill(); };
  const trait = (c, w, pts) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const p of pts) { g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); } g.stroke(); };
  const phares = (x, y) => { for (const s of [-1, 1]) { boite(x - 1.5, s * y - 1.6, 3, 3.2, 1.2, '#fffbe2', 'rgba(60,60,70,0.6)'); } };
  const feux = (x, y) => { for (const s of [-1, 1]) boite(x - 0.8, s * y - 1.5, 1.8, 3, 0.6, '#a81616'); };
  const pilote = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fillStyle = C.blanc; g.fill(); g.strokeStyle = C.nuit; g.lineWidth = 0.8; g.stroke(); g.fillStyle = '#182338'; g.beginPath(); g.arc(x, y, r * 0.78, -0.75, 0.75); g.lineTo(x, y); g.closePath(); g.fill(); g.fillStyle = C.base; g.fillRect(x - r * 0.85, y - 0.7, r * 1.05, 1.4); };
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (modele === 0) {                                     // proto d'endurance : nez en obus, bulle, dérive, aileron
    caisse(() => { g.moveTo(H, -D * 0.34); g.quadraticCurveTo(H + 2.4, 0, H, D * 0.34); g.quadraticCurveTo(H * 0.55, D * 1.02, H * 0.1, D * 0.8); g.lineTo(-H + 4, D * 0.96); g.lineTo(-H + 4, -D * 0.96); g.lineTo(H * 0.1, -D * 0.8); g.quadraticCurveTo(H * 0.55, -D * 1.02, H, -D * 0.34); });
    trait(C.fonce, 1, [[H * 0.62, -D * 0.4, H * 0.1, -D * 0.52], [H * 0.62, D * 0.4, H * 0.1, D * 0.52]]); boite(-H + 5, -1, H * 0.7, 2, 1, C.nuit); vitre(-5, -D * 0.46, 12, D * 0.92, 5); boite(-H - 0.5, -D - 1, 4.6, W + 2, 1.2, C.nuit); boite(-H + 0.2, -D - 1, 1.4, W + 2, 0.7, C.clair); phares(H * 0.72, D * 0.56);
  } else if (modele === 1) {                              // mini : trapue, toit blanc à damier
    caisse(() => rr(g, -H + 3, -D, L - 6, W, 7)); trait(C.fonce, 0.8, [[H * 0.42, -D * 0.8, H * 0.42, D * 0.8]]); trait(C.blanc, 1.6, [[H * 0.45, -2.6, H - 4.5, -2.6], [H * 0.45, 2.6, H - 4.5, 2.6]]);
    vitre(3.4, -D * 0.72, 5.4, D * 1.44, 2); vitre(-11.4, -D * 0.68, 4.4, D * 1.36, 2); boite(-7.4, -D * 0.72, 11, D * 1.44, 3, C.blanc, C.fonce); g.fillStyle = C.nuit; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) g.fillRect(-6 + i * 2.1, -2.1 + j * 2.1, 2.1, 2.1); phares(H - 4.4, D * 0.6); feux(-H + 3.6, D * 0.62);
  } else if (modele === 2) {                              // pick-up : cabine, benne nervurée, arceau et roue de secours
    caisse(() => rr(g, -H + 1, -D, L - 2, W, 3)); boite(-H + 3, -D + 2.4, L * 0.46, W - 4.8, 1.6, '#23232b', C.nuit); trait('#3d3d49', 1, [-1, 0, 1].map(k => [-H + 5, k * 4, -H + L * 0.44, k * 4]));
    g.fillStyle = '#101015'; g.beginPath(); g.arc(-H + 9, 0, 4.4, 0, 6.283); g.fill(); g.fillStyle = '#8d93a0'; g.beginPath(); g.arc(-H + 9, 0, 1.9, 0, 6.283); g.fill(); trait('#d8dde6', 1.5, [[0.4, -D + 1.6, 0.4, D - 1.6]]); vitre(2.6, -D * 0.74, 7.4, D * 1.48, 2.4); trait(C.fonce, 0.9, [[H * 0.62, -D * 0.62, H - 3, -D * 0.5], [H * 0.62, D * 0.62, H - 3, D * 0.5]]); boite(H - 2, -D * 0.72, 2, D * 1.44, 0.8, '#c9ced8'); phares(H - 3.4, D * 0.74);
  } else if (modele === 3) {                              // monoplace : ailerons, pontons, triangles de suspension, casque
    trait('#2a2a33', 1.3, [[L * 0.25, -D, L * 0.12, -2], [L * 0.29, -D, L * 0.32, -2], [L * 0.25, D, L * 0.12, 2], [L * 0.29, D, L * 0.32, 2], [-L * 0.3, -D, -L * 0.2, -3], [-L * 0.3, D, -L * 0.2, 3]]);
    boite(H - 4.4, -D - 0.6, 4.4, W + 1.2, 1.2, C.nuit); boite(H - 1.6, -D - 0.6, 1.5, W + 1.2, 0.6, C.base); boite(-H, -D + 0.6, 4.6, W - 1.2, 1, C.nuit); boite(-H, -D + 0.6, 1.4, W - 1.2, 0.6, C.clair); caisse(() => rr(g, -L * 0.24, -D * 0.72, L * 0.36, D * 1.44, 4)); caisse(() => { g.moveTo(H - 1, -2); g.lineTo(H - 1, 2); g.lineTo(-H + 5, D * 0.42); g.lineTo(-H + 5, -D * 0.42); }); boite(-4.6, -3.4, 8.4, 6.8, 3, '#15151c'); pilote(-1.6, 0, 2.9); boite(-9.4, -1.3, 5, 2.6, 1.2, C.nuit);
  } else if (modele === 4) {                              // fourgon : galerie de toit, valise et planche ficelées
    caisse(() => rr(g, -H, -D, L, W, 3.4)); vitre(H - 8.4, -D * 0.78, 5, D * 1.56, 1.8); boite(-H + 3, -D * 0.76, L * 0.62, D * 1.52, 1.6, C.fonce, C.nuit); trait('#c6ccd6', 1.1, [0, 1, 2, 3, 4].map(k => [-H + 5 + k * 4.6, -D * 0.74, -H + 5 + k * 4.6, D * 0.74])); boite(-H + 5, -D * 0.6, 9, 6, 1, '#a8703a', '#5e3a1a'); boite(-H + 4, D * 0.12, 18, 4.4, 2.2, '#f2e6c8', '#8a7a5a'); trait('#d8453a', 1, [[-H + 6, D * 0.12 + 2.2, -H + 20, D * 0.12 + 2.2]]); phares(H - 1.6, D * 0.7); feux(-H + 0.6, D * 0.72);
  } else if (modele === 5) {                              // buggy des dunes : châssis tubulaire, deux sièges, moteur à l'air, fanion
    trait('#b9bfcb', 1.5, [[-H + 3, -D * 0.7, H - 4, -D * 0.52], [-H + 3, D * 0.7, H - 4, D * 0.52], [-6, -D * 0.72, -6, D * 0.72], [7, -D * 0.6, 7, D * 0.6]]); caisse(() => { g.moveTo(H, -D * 0.3); g.quadraticCurveTo(H + 1.6, 0, H, D * 0.3); g.lineTo(5, D * 0.6); g.lineTo(-8, D * 0.6); g.lineTo(-8, -D * 0.6); g.lineTo(5, -D * 0.6); });
    boite(-7, -D * 0.5, 11, D, 2.6, '#1b1b23'); pilote(-1.4, -2.7, 2.6); boite(-4.4, 1.2, 4.6, 3.6, 1.2, '#4a4a58'); boite(-H + 1.4, -D * 0.36, 8, D * 0.72, 1.4, '#6d7380', '#2c2f38'); trait('#20232b', 1, [[-H + 3.6, -D * 0.3, -H + 3.6, D * 0.3], [-H + 6, -D * 0.3, -H + 6, D * 0.3]]); boite(H - 9, -1.2, 6, 2.4, 1, C.blanc); phares(H - 1.4, D * 0.42);
  } else if (modele === 6) {                              // taxi : berline à damier, enseigne lumineuse
    caisse(() => rr(g, -H + 1, -D, L - 2, W, 4.6)); for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#15151c' : '#ffffff'; g.fillRect(-H + 6 + k * 2.6, s * (D - 2) - 1, 2.6, 2); }
    vitre(5, -D * 0.72, 5.6, D * 1.44, 2); vitre(-12.6, -D * 0.68, 4.4, D * 1.36, 2); boite(-8, -D * 0.72, 13, D * 1.44, 2.6, C.base, C.fonce); boite(-4, -4, 4.4, 8, 1.4, '#fff3b0', '#8a6a10'); trait('#15151c', 0.9, [[-1.8, -2.6, -1.8, 2.6]]); phares(H - 2.6, D * 0.66); feux(-H + 1.6, D * 0.66);
  } else if (modele === 7) {                              // cabriolet : capot long, deux sièges cuir, pilote à l'air
    caisse(() => { g.moveTo(H - 5, -D * 0.86); g.quadraticCurveTo(H + 2, -D * 0.7, H, 0); g.quadraticCurveTo(H + 2, D * 0.7, H - 5, D * 0.86); g.lineTo(-H + 6, D); g.quadraticCurveTo(-H, D * 0.9, -H + 0.6, 0); g.quadraticCurveTo(-H, -D * 0.9, -H + 6, -D); });
    trait(C.fonce, 0.9, [[6, -D * 0.4, H - 5, -D * 0.32], [6, D * 0.4, H - 5, D * 0.32]]); boite(-11, -D * 0.68, 13, D * 1.36, 3.4, '#1c1410'); for (const s of [-1, 1]) boite(-8.4, s * D * 0.34 - 2.8, 6, 5.6, 2, '#b06a3c', '#5e3216'); trait('rgba(180,225,250,0.9)', 1.7, [[3, -D * 0.66, 3, D * 0.66]]); pilote(-4.4, -D * 0.34, 2.8); boite(-H + 1.6, -D * 0.5, 4, D, 1.4, C.fonce); phares(H - 4, D * 0.6);
  } else if (modele === 8) {                              // muscle car : double bande, prise d'air chromée, becquet
    caisse(() => rr(g, -H, -D, L, W, 3.6)); g.fillStyle = C.blanc; g.fillRect(-H + 2.4, -3.6, L - 4, 2.4); g.fillRect(-H + 2.4, 1.2, L - 4, 2.4); vitre(-1, -D * 0.74, 5.4, D * 1.48, 2); vitre(-14, -D * 0.7, 4.2, D * 1.4, 1.8); boite(H * 0.42, -3.6, 7, 7.2, 1.4, '#c3c9d4', '#4a4f5a'); trait('#4a4f5a', 1, [[H * 0.42 + 2.2, -2.6, H * 0.42 + 2.2, 2.6], [H * 0.42 + 4.6, -2.6, H * 0.42 + 4.6, 2.6]]); boite(-H - 0.6, -D * 0.92, 3, D * 1.84, 1, C.nuit); phares(H - 2, D * 0.72); feux(-H + 3.2, D * 0.7);
  } else {                                                // camion du glacier : auvent rayé, cornet géant sur le toit
    caisse(() => rr(g, -H, -D, L, W, 3)); boite(-H + 2.4, -D + 2.2, L * 0.62, W - 4.4, 1.6, C.blanc, C.fonce); for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#ffffff' : '#ff6f91'; g.fillRect(-H + 3 + k * 3.4, D - 3.4, 3.4, 3.4); } vitre(H - 8, -D * 0.78, 4.8, D * 1.56, 1.8);
    g.fillStyle = '#d99a4e'; g.beginPath(); g.moveTo(-H + 4.4, -0.8); g.lineTo(-H + 13, -5); g.lineTo(-H + 13, 3.4); g.closePath(); g.fill(); g.strokeStyle = '#9a6224'; g.lineWidth = 0.7; g.stroke(); for (const [x, y, c] of [[14.4, -2.8, '#ff9ec2'], [14.4, 1.4, '#fff4dc'], [17.4, -0.7, '#a8e6c8']]) { g.fillStyle = c; g.beginPath(); g.arc(-H + x, y, 2.9, 0, 6.283); g.fill(); g.stroke(); } phares(H - 1.6, D * 0.7); feux(-H + 0.6, D * 0.7);
  }
  // rétroviseurs et reflet du soleil sur la tôle
  if (modele !== 3 && modele !== 5) for (const s of [-1, 1]) boite(modele === 0 ? 5 : 6, s * (D + 0.7) - 0.9, 2.2, 1.8, 0.8, C.fonce);
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-H * 0.55, -D + 1.5); g.lineTo(H * 0.42, -D + 1.5); if (modele !== 3 && modele !== 5) g.stroke();
}
