// DÉCORS de Tanks (22/12) : neige, ville de nuit et jungle, en plus du désert d'origine (qui reste peint dans client.js).
// Un décor change l'ALLURE, jamais les règles : partout, le bloc GRIS résiste, le bloc BRUN / ROUGE se casse, la case claire ou
// mouillée au contour net ralentit. Le serveur annonce le décor de la manche (`dec`, indice dans DECORS de shared.js).
// Une fiche : lo / hi = teintes du sol dans l'ombre et dans la lumière ; cadre / nuit = liseré et vignette ; poussiere, motte, trace…
// = couleurs (« r,g,b ») des particules et des empreintes ; sol / mur / caisse / boue = peinture pré-rendue ; ambiance = par image.
const TAU = Math.PI * 2;
// mêmes noms et mêmes indices que DECORS (shared.js)
export const FICHES = {
  desert: { nom: 'Désert', i: '🏜', fond: '#14100a' },
  neige:  { nom: 'Neige', i: '❄', fond: '#0d141d', lo: [58, 74, 98], hi: [146, 166, 192], cadre: '170,215,245', nuit: '8,16,30', ombre: '10,20,40',
            poussiere: '226,238,250', motte: '236,244,252', trace: '30,46,74', eclats: ['214,228,242', '122,86,44', '158,116,64'], lisse: 0.55 },
  ville:  { nom: 'Ville', i: '🏙', fond: '#0a0b0f', lo: [27, 29, 36], hi: [58, 61, 72], cadre: '255,196,84', nuit: '4,4,10', ombre: '2,2,8',
            poussiere: '150,150,158', motte: '70,74,84', trace: '6,7,10', eclats: ['172,86,60', '120,56,40', '204,128,98'], lisse: 0.35 },
  jungle: { nom: 'Jungle', i: '🌴', fond: '#0a0f07', lo: [28, 38, 19], hi: [82, 94, 47], cadre: '176,214,96', nuit: '4,10,2', ombre: '4,10,2',
            poussiere: '132,122,78', motte: '58,66,30', trace: '14,17,6', eclats: ['120,84,48', '150,110,66', '74,104,42'], lisse: 0.6 },
};

export function creerDecors({ oval, rr, bevel, mix, rgbStr, lumiere }) {
  const bouches = [];                                   // bouches d'égout de la ville : la vapeur en sort (posées par sol())
  const flocons = Array.from({ length: 96 }, (_, k) => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.9, r: k % 4 ? 0.9 + Math.random() * 0.6 : 1.6 + Math.random() * 0.9, ph: Math.random() * TAU }));
  const papillons = ['#ff9a3c', '#6fd0ff', '#ffe25a', '#ff7ac0'].map((c, k) => ({ c, ph: k * 1.7 + 0.4, x: 0.2 + k * 0.21, y: 0.3 + (k % 2) * 0.35 }));
  const feuilles = Array.from({ length: 14 }, (_, k) => ({ x: Math.random(), ph: Math.random(), v: 0.03 + Math.random() * 0.03, c: k % 3 ? '#8a9a3a' : '#b9793a' }));
  const galet = (g, x, y, rx, ry, c, haut) => {
    g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); oval(g, x + 0.9, y + 1.2, rx, ry); g.fill();
    g.fillStyle = rgbStr(c); g.beginPath(); oval(g, x, y, rx, ry); g.fill();
    g.fillStyle = haut; g.beginPath(); oval(g, x - rx * 0.15, y - ry * 0.35, rx * 0.75, ry * 0.5); g.fill();
  };
  const tache = (g, x, y, R, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(' + col + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, 2 * R, 2 * R); };
  // contour irrégulier fermé (plaque de glace, mousse, neige posée)
  const patate = (g, x, y, R, r, n, creux) => { g.beginPath(); const p0 = r() * TAU; for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = R * (1 - creux * (0.5 + 0.5 * Math.sin(a * 3 + p0) * Math.cos(a * 2 - p0))); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.78); } g.closePath(); };

  /* ================= NEIGE ================= */
  FICHES.neige.sol = (g, W, G, BLK, r) => {
    for (let k = 0; k < 5; k++) {                        // plaques de glace fendues, à fleur de neige
      const x = r() * W, y = r() * W, R = 26 + r() * 34;
      g.save(); patate(g, x, y, R, r, 26, 0.4); g.fillStyle = 'rgba(70,112,146,0.4)'; g.fill(); g.strokeStyle = 'rgba(224,240,252,0.34)'; g.lineWidth = 1.6; g.stroke(); g.clip();
      g.strokeStyle = 'rgba(230,246,255,0.34)'; g.lineWidth = 0.8; g.beginPath();
      for (let j = 0; j < 5; j++) { let a = r() * TAU, px = x, py = y; g.moveTo(px, py); for (let s = 0; s < 5; s++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * R * 0.3; py += Math.sin(a) * R * 0.3; g.lineTo(px, py); } } g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - R, y - R * 0.1); g.lineTo(x + R * 0.2, y - R); g.stroke(); g.restore();
    }
    g.lineCap = 'round';
    for (const off of [-7, 7]) { g.strokeStyle = 'rgba(40,58,90,0.2)'; g.lineWidth = 4.5; g.beginPath(); for (let s = 0; s <= 40; s++) { const x = s / 40 * W, y = W * 0.4 + Math.sin(s / 40 * 4.6 + 1.2) * W * 0.16 + off; s ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    for (let k = 0; k < 70; k++) {                       // congères : crête claire, creux bleuté
      const x = r() * W, y = r() * W, l = 14 + r() * 26; g.beginPath(); g.moveTo(x - l / 2, y); g.quadraticCurveTo(x, y - 4 - r() * 4, x + l / 2, y + 1);
      g.strokeStyle = 'rgba(28,44,76,0.2)'; g.lineWidth = 2.2; g.stroke(); g.save(); g.translate(0, -1.6); g.strokeStyle = 'rgba(244,250,255,0.24)'; g.lineWidth = 1.3; g.stroke(); g.restore();
    }
    for (let q = 0; q < 3; q++) {                        // traces de pas d'une patrouille
      let x = r() * W, y = r() * W, a = r() * TAU; g.fillStyle = 'rgba(30,46,78,0.34)';
      for (let k = 0; k < 22; k++) { a += (r() - 0.5) * 0.25; x += Math.cos(a) * 9; y += Math.sin(a) * 9; const o = k % 2 ? 3 : -3; g.beginPath(); oval(g, x - Math.sin(a) * o, y + Math.cos(a) * o, 1.9, 1.3); g.fill(); }
    }
    for (let k = 0; k < 2600; k++) { const t = r(); g.fillStyle = t < 0.45 ? 'rgba(40,58,92,0.16)' : t < 0.93 ? 'rgba(236,246,255,0.2)' : 'rgba(255,255,255,0.75)'; g.fillRect(r() * W, r() * W, 0.9 + r() * 0.8, 0.9 + r() * 0.8); }
    for (let k = 0; k < 34; k++) { const rx = 1.6 + r() * 2.8; galet(g, r() * W, r() * W, rx, rx * 0.75, mix([66, 72, 84], [96, 102, 114], r()), 'rgba(240,248,255,0.92)'); }
    g.strokeStyle = 'rgba(52,44,40,0.7)'; g.lineWidth = 0.9;                                          // brindilles qui percent la neige
    for (let k = 0; k < 16; k++) { const x = r() * W, y = r() * W; g.beginPath(); for (let j = 0; j < 4; j++) { const a = -Math.PI * 0.85 + j * 0.5 + (r() - 0.5) * 0.3, l = 4 + r() * 5; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); } g.stroke(); }
  };
  const neigeSur = (g, B, r, fort) => {                  // neige tassée sur le dessus du bloc, bord inférieur ondulé
    const h = fort ? 9 : 6.5; g.fillStyle = 'rgba(20,34,62,0.35)'; g.beginPath(); g.moveTo(1.5, 1.5);
    const bas = []; for (let i = 0; i <= 8; i++) bas.push([1.5 + (B - 3) * i / 8, h + Math.sin(i * 1.9 + r() * 2) * 2.6 + r() * 2]);
    g.lineTo(B - 1.5, 1.5); for (let i = 8; i >= 0; i--) g.lineTo(bas[i][0], bas[i][1] + 1.4); g.closePath(); g.fill();
    g.fillStyle = '#e9f2fb'; g.beginPath(); g.moveTo(1.2, 1.2); g.lineTo(B - 1.2, 1.2); for (let i = 8; i >= 0; i--) g.lineTo(bas[i][0], bas[i][1]); g.closePath(); g.fill();
    g.fillStyle = 'rgba(150,182,214,0.5)'; for (let i = 0; i < 8; i++) g.fillRect(bas[i][0], (bas[i][1] + bas[i + 1][1]) / 2 - 1.4, (B - 3) / 8, 1.1);
    for (let k = 0; k < 3; k++) { const x = 5 + r() * (B - 10), y = B - 5 - r() * 9; g.fillStyle = 'rgba(233,242,251,0.92)'; g.beginPath(); oval(g, x, y, 2 + r() * 3, 1.4 + r() * 1.6); g.fill(); }
  };
  FICHES.neige.surMur = (g, B, v, r) => { g.fillStyle = 'rgba(120,170,214,0.16)'; g.fillRect(1, 1, B - 2, B - 2); neigeSur(g, B, r, true); };
  FICHES.neige.surCaisse = (g, B, v, r) => neigeSur(g, B, r, false);
  FICHES.neige.boue = (g, x, y, B, r) => {               // poudreuse profonde : coussin blanc bombé
    g.fillStyle = 'rgba(28,44,78,0.35)'; g.beginPath(); rr(g, x + 3, y + 4, B - 4, B - 5, 12); g.fill();
    g.fillStyle = '#d3e1ef'; g.beginPath(); rr(g, x + 2, y + 2, B - 4, B - 5, 12); g.fill();
    for (let k = 0; k < 5; k++) { const bx = x + 9 + r() * (B - 18), by = y + 9 + r() * (B - 20), br = 5 + r() * 5; g.fillStyle = 'rgba(126,156,192,0.5)'; g.beginPath(); g.arc(bx + 1, by + 1.6, br, 0, TAU); g.fill(); g.fillStyle = '#f1f7fd'; g.beginPath(); g.arc(bx - 0.6, by - 0.8, br * 0.9, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(80,112,156,0.6)'; g.lineWidth = 1.2; g.beginPath(); rr(g, x + 2.5, y + 2.5, B - 5, B - 6, 12); g.stroke();
  };
  FICHES.neige.ambiance = (ctx, now, W) => {
    const t = now / 1000; ctx.save(); ctx.fillStyle = '#f4faff';
    for (let l = 0; l < 2; l++) { ctx.globalAlpha = l ? 0.85 : 0.5; ctx.beginPath(); for (let k = l; k < flocons.length; k += 2) { const f = flocons[k], y = ((f.y + t * f.v * 0.075) % 1) * (W + 20) - 10, x = ((f.x + t * f.v * 0.028) % 1) * (W + 20) - 10 + Math.sin(t * f.v + f.ph) * 9; ctx.moveTo(x + f.r, y); ctx.arc(x, y, f.r, 0, TAU); } ctx.fill(); }
    ctx.globalAlpha = 0.11; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath();          // neige soulevée par le vent, au ras du sol
    for (let k = 0; k < 9; k++) { const x = ((k * 0.137 + t * (0.05 + k % 3 * 0.02)) % 1.2) * W - 40, y = ((k * 0.381) % 1) * W + Math.sin(t * 0.8 + k) * 8; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 24, y - 6 + Math.sin(t * 2 + k) * 4, x + 52, y + 2); }
    ctx.stroke(); ctx.restore();
  };

  /* ================= VILLE ================= */
  FICHES.ville.sol = (g, W, G, BLK, r) => {
    const m = W / 2, L = BLK * 1.5;                       // carrefour central : deux avenues de trois blocs de large, trottoirs dallés autour
    g.fillStyle = 'rgba(112,116,130,0.2)'; for (const [x, y] of [[0, 0], [m + L, 0], [0, m + L], [m + L, m + L]]) g.fillRect(x, y, m - L, m - L);
    g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 0.9; g.beginPath();
    for (let q = 0; q < 4; q++) { const x0 = q % 2 ? m + L : 0, y0 = q > 1 ? m + L : 0, n = m - L; for (let a = 0; a <= n + 0.1; a += BLK / 2) { g.moveTo(x0 + a, y0); g.lineTo(x0 + a, y0 + n); g.moveTo(x0, y0 + a); g.lineTo(x0 + n, y0 + a); } } g.stroke();
    for (const [x, y, sx, sy] of [[m - L, m - L, -1, -1], [m + L, m - L, 1, -1], [m - L, m + L, -1, 1], [m + L, m + L, 1, 1]]) {       // bordures
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 4; g.beginPath(); g.moveTo(sx < 0 ? 0 : W, y); g.lineTo(x, y); g.lineTo(x, sy < 0 ? 0 : W); g.stroke();
      g.strokeStyle = 'rgba(176,180,194,0.42)'; g.lineWidth = 1.8; g.stroke();
    }
    g.fillStyle = 'rgba(236,190,72,0.3)';                 // axes jaunes interrompus au carrefour
    for (let a = 6; a < m - L - BLK; a += 24) { for (const [x, y, w, h] of [[a, m - 1.2, 13, 2.4], [W - a - 13, m - 1.2, 13, 2.4], [m - 1.2, a, 2.4, 13], [m - 1.2, W - a - 13, 2.4, 13]]) g.fillRect(x, y, w, h); }
    g.fillStyle = 'rgba(226,230,240,0.2)';                // passages piétons
    for (let k = 0; k < 8; k++) { const o = m - L + 7 + k * (2 * L - 14) / 7.6; for (const p of [m - L - 23, m + L + 5]) { g.fillRect(o, p, 6.5, 18); g.fillRect(p, o, 18, 6.5); } }
    bouches.length = 0;
    for (const [x, y] of [[m - L * 0.5, BLK * 2.5], [W - BLK * 2.5, m + L * 0.5], [m + L * 0.45, W - BLK * 3.2]]) {   // plaques d'égout
      bouches.push([x, y]); g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); g.fillStyle = '#3d4048'; g.beginPath(); g.arc(x, y, 6.8, 0, TAU); g.fill();
      g.strokeStyle = '#22242a'; g.lineWidth = 1.1; g.beginPath(); for (let k = -4; k <= 4; k += 2.6) { g.moveTo(x - 5, y + k); g.lineTo(x + 5, y + k); } g.stroke();
    }
    for (let k = 0; k < 12; k++) tache(g, r() * W, r() * W, 8 + r() * 16, '0,0,0', 0.3);                 // huile
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.9;                                             // bitume fendu
    for (let k = 0; k < 14; k++) { let x = r() * W, y = r() * W, a = r() * TAU; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); } g.stroke(); }
    for (let k = 0; k < 2600; k++) { const t = r(); g.fillStyle = t < 0.6 ? 'rgba(0,0,0,0.2)' : 'rgba(190,196,214,0.13)'; g.fillRect(r() * W, r() * W, 0.9 + r() * 0.7, 0.9 + r() * 0.7); }
    for (let k = 0; k < 16; k++) { g.save(); g.translate(r() * W, r() * W); g.rotate(r() * TAU); g.fillStyle = ['rgba(222,224,230,0.4)', 'rgba(196,164,110,0.4)', 'rgba(150,160,180,0.35)'][k % 3]; g.fillRect(-2.5, -1.8, 5, 3.6); g.restore(); }   // papiers
    g.save(); g.globalCompositeOperation = 'lighter';     // lampadaires (chauds) et enseignes (néon) : flaques de lumière fixes
    for (const [x, y] of [[m - L - 10, m - L - 10], [m + L + 10, m + L + 10], [BLK, m - L - 8], [W - BLK, m + L + 8], [m + L + 8, BLK], [m - L - 8, W - BLK]]) tache(g, x, y, BLK * 2.3, '255,190,104', 0.2);
    tache(g, BLK * 0.6, W - BLK * 3, BLK * 2.2, '255,60,170', 0.17); tache(g, W - BLK * 0.6, BLK * 3, BLK * 2.2, '40,190,255', 0.17); g.restore();
  };
  FICHES.ville.mur = (g, B, v, r, contraste) => {        // toit d'immeuble : acrotère, gravier, machinerie
    const gr = g.createLinearGradient(0, 0, B, B); gr.addColorStop(0, '#9aa0ae'); gr.addColorStop(1, '#5b606d');
    g.fillStyle = '#14161b'; g.fillRect(0, 0, B, B); g.fillStyle = gr; g.fillRect(1, 1, B - 2, B - 2); bevel(g, 1, 1, B - 2, B - 2, 2.4, 'rgba(255,255,255,0.3)', 'rgba(0,0,0,0.4)');
    g.fillStyle = '#4c515d'; g.fillRect(5.5, 5.5, B - 11, B - 11); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(5.5, 5.5, B - 11, 2.4); g.fillRect(5.5, 5.5, 2.4, B - 11);
    for (let k = 0; k < 70; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.16)'; g.fillRect(6 + r() * (B - 13), 6 + r() * (B - 13), 1.2, 1.2); }
    if (v === 0) {                                       // climatiseur et gaine
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(11, 12, 18, 17); g.fillStyle = '#aab0bd'; g.fillRect(9.5, 10, 18, 17); g.fillStyle = '#2b2f38'; g.beginPath(); g.arc(18.5, 18.5, 6.6, 0, TAU); g.fill();
      g.strokeStyle = '#8b92a0'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.4; g.moveTo(18.5, 18.5); g.lineTo(18.5 + Math.cos(a) * 5.6, 18.5 + Math.sin(a) * 5.6); } g.stroke();
      g.fillStyle = '#8b92a0'; g.fillRect(27, 15, B - 34, 4); g.fillStyle = '#ff5a4a'; g.fillRect(B - 10, B - 10, 2.2, 2.2);
    } else if (v === 1) {                                // verrière allumée
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(11, 11, B - 20, B - 20); g.fillStyle = '#ffd98a'; g.fillRect(10, 10, B - 20, B - 20); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(10, 10, (B - 20) / 2, (B - 20) / 2);
      g.strokeStyle = '#3a3f4a'; g.lineWidth = 1.7; g.strokeRect(10, 10, B - 20, B - 20); g.beginPath(); g.moveTo(B / 2, 10); g.lineTo(B / 2, B - 10); g.moveTo(10, B / 2); g.lineTo(B - 10, B / 2); g.stroke();
    } else {                                             // château d'eau
      g.fillStyle = 'rgba(0,0,0,0.42)'; g.beginPath(); g.arc(B / 2 + 2.4, B / 2 + 3.2, 10.5, 0, TAU); g.fill(); g.fillStyle = '#7d8493'; g.beginPath(); g.arc(B / 2, B / 2, 10.5, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < 8; k++) { g.moveTo(B / 2, B / 2); g.lineTo(B / 2 + Math.cos(k * TAU / 8) * 10.5, B / 2 + Math.sin(k * TAU / 8) * 10.5); } g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(B / 2 - 3, B / 2 - 3, 4.5, 0, TAU); g.fill(); g.fillStyle = '#3a3f4a'; g.beginPath(); g.arc(B / 2, B / 2, 2, 0, TAU); g.fill();
    }
    g.strokeStyle = contraste ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.6)'; g.lineWidth = contraste ? 1.6 : 1; g.strokeRect(0.8, 0.8, B - 1.6, B - 1.6);
  };
  FICHES.ville.caisse = (g, B, v, r, contraste) => {     // muret de briques
    g.fillStyle = '#33201a'; g.fillRect(2, 2, B - 4, B - 4); const n = 6, h = (B - 5) / n, w = (B - 5) / 3;
    for (let j = 0; j < n; j++) for (let i = -1; i < 4; i++) {
      const x0 = 2.5 + (i + ((j + v) % 2) / 2) * w, x = Math.max(2.5, x0), x1 = Math.min(B - 2.5, x0 + w - 1); if (x1 - x < 1.5) continue;
      const c = mix([142, 66, 46], [192, 102, 72], r()), y = 2.5 + j * h; if (r() < 0.04) continue;                  // une brique manque de temps en temps
      g.fillStyle = rgbStr(contraste ? mix(c, [255, 220, 200], 0.2) : c); g.fillRect(x, y, x1 - x, h - 1); g.fillStyle = 'rgba(255,214,190,0.24)'; g.fillRect(x, y, x1 - x, 1); g.fillStyle = 'rgba(0,0,0,0.24)'; g.fillRect(x, y + h - 2, x1 - x, 1);
    }
    if (v === 2) { g.strokeStyle = 'rgba(120,220,255,0.6)'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(9, B - 12); g.quadraticCurveTo(14, B - 26, 20, B - 14); g.quadraticCurveTo(25, B - 4, B - 9, B - 20); g.stroke(); }   // graffiti
    bevel(g, 2, 2, B - 4, B - 4, 1.4, 'rgba(255,220,200,0.24)', 'rgba(0,0,0,0.4)'); g.strokeStyle = contraste ? '#000' : 'rgba(20,8,4,0.85)'; g.lineWidth = contraste ? 2 : 1.1; g.strokeRect(2.4, 2.4, B - 4.8, B - 4.8);
  };
  FICHES.ville.boue = (g, x, y, B, r) => {               // chaussée défoncée et inondée : gravats au bord, reflets de néon
    g.fillStyle = '#0d1420'; g.beginPath(); rr(g, x + 2, y + 2, B - 4, B - 4, 9); g.fill();
    g.save(); g.beginPath(); rr(g, x + 3, y + 3, B - 6, B - 6, 8); g.clip(); g.globalCompositeOperation = 'lighter';
    for (const [c, q] of [['255,70,170', 0.3], ['60,190,255', 0.68]]) { const gx = x + B * q + (r() - 0.5) * 6, gr = g.createLinearGradient(gx - 6, 0, gx + 6, 0); gr.addColorStop(0, 'rgba(' + c + ',0)'); gr.addColorStop(0.5, 'rgba(' + c + ',0.36)'); gr.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr; g.fillRect(gx - 6, y + 4, 12, B - 8); }
    g.restore(); g.strokeStyle = 'rgba(190,214,240,0.35)'; g.lineWidth = 0.9; g.beginPath(); for (let k = 0; k < 3; k++) { const px = x + 10 + r() * 18, py = y + 10 + r() * 20; g.moveTo(px, py); g.lineTo(px + 8, py); } g.stroke();
    for (let k = 0; k < 13; k++) { const a = k / 13 * TAU + r() * 0.3, px = x + B / 2 + Math.cos(a) * (B / 2 - 4.5), py = y + B / 2 + Math.sin(a) * (B / 2 - 4.5), s = 1.8 + r() * 2.4; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(px - s / 2 + 0.8, py - s / 2 + 1, s, s); g.fillStyle = rgbStr(mix([104, 108, 120], [160, 164, 176], r())); g.fillRect(px - s / 2, py - s / 2, s, s * 0.85); }
  };
  FICHES.ville.ambiance = (ctx, now, W) => {
    const t = now / 1000, x = W * (0.5 + 0.4 * Math.sin(t * 0.21)), y = W * (0.5 + 0.38 * Math.sin(t * 0.29 + 1.1));       // projecteur de l'hélicoptère
    lumiere(ctx, x, y, W * 0.15, '#dfeaff', 0.2); lumiere(ctx, x, y, W * 0.075, '#ffffff', 0.14);
    ctx.save(); const hx = x - W * 0.07, hy = y - W * 0.1; ctx.translate(hx, hy); ctx.rotate(Math.atan2(Math.cos(t * 0.29 + 1.1) * 0.29, Math.cos(t * 0.21) * 0.21)); ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); oval(ctx, 0, 0, 15, 6.5); ctx.fill(); ctx.fillRect(-32, -1.6, 24, 3.2); ctx.fillRect(-34, -5, 3.4, 10); ctx.rotate(now / 34 % TAU); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-25, -1.3, 50, 2.6); ctx.fillRect(-1.3, -25, 2.6, 50); ctx.restore();
    ctx.save(); ctx.fillStyle = '#c9d2e2';                // vapeur des bouches d'égout
    for (const b of bouches) for (let k = 0; k < 4; k++) { const p = (t * 0.32 + k / 4 + b[0]) % 1; ctx.globalAlpha = 0.13 * Math.sin(p * Math.PI); ctx.beginPath(); ctx.arc(b[0] + p * 16 + Math.sin(t * 1.7 + k * 2) * 3, b[1] - p * 26, 4 + p * 11, 0, TAU); ctx.fill(); }
    ctx.restore();
  };

  /* ================= JUNGLE ================= */
  const fougere = (g, x, y, R, r, c0, c1) => {
    for (let k = 0, n = 7 + (r() * 3 | 0), a0 = r() * TAU; k < n; k++) {
      const a = a0 + k / n * TAU, L = R * (0.75 + r() * 0.35); g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = k % 2 ? c0 : c1; g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, -L * 0.1, L, L * 0.08); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); for (let q = 2; q < 9; q++) { const u = q / 9, l = R * 0.3 * Math.sin(u * Math.PI) + 1; g.moveTo(L * u, 0); g.lineTo(L * u + l * 0.6, -l); g.moveTo(L * u, 0); g.lineTo(L * u + l * 0.6, l); } g.stroke(); g.restore();
    }
  };
  FICHES.jungle.sol = (g, W, G, BLK, r) => {
    for (let k = 0; k < 26; k++) tache(g, r() * W, r() * W, 20 + r() * 44, k % 3 ? '70,112,38' : '96,70,36', 0.2 + r() * 0.14);      // mousse et terre nue
    g.lineCap = 'round'; for (const off of [-7, 7]) { g.strokeStyle = 'rgba(54,40,20,0.42)'; g.lineWidth = 5; g.beginPath(); for (let s = 0; s <= 40; s++) { const x = W * 0.55 + Math.sin(s / 40 * 5 + 0.4) * W * 0.14 + off, y = s / 40 * W; s ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    for (let k = 0; k < 12; k++) {                       // racines
      let x = r() * W, y = r() * W, a = r() * TAU, w = 3.6; for (let j = 0; j < 9; j++) { const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9; g.lineWidth = w; g.strokeStyle = 'rgba(12,12,4,0.4)'; g.beginPath(); g.moveTo(x + 1, y + 1.4); g.lineTo(nx + 1, ny + 1.4); g.stroke(); g.strokeStyle = 'rgba(98,76,44,0.75)'; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (r() - 0.5) * 0.9; w *= 0.86; }
    }
    const F = ['rgba(108,128,44,0.5)', 'rgba(150,104,48,0.5)', 'rgba(70,92,34,0.6)', 'rgba(180,140,60,0.4)'];
    for (let k = 0; k < 620; k++) { g.save(); g.translate(r() * W, r() * W); g.rotate(r() * TAU); g.fillStyle = F[k % 4]; g.beginPath(); g.moveTo(-3.4, 0); g.quadraticCurveTo(0, -2.4, 3.4, 0); g.quadraticCurveTo(0, 2.4, -3.4, 0); g.fill(); g.restore(); }   // litière de feuilles
    for (let k = 0; k < 15; k++) { const x = r() * W, y = r() * W, R = 11 + r() * 9; tache(g, x + 2, y + 3, R * 1.1, '4,10,2', 0.34); fougere(g, x, y, R, r, 'rgba(74,122,44,0.8)', 'rgba(104,154,58,0.8)'); }
    for (let k = 0; k < 22; k++) { const rx = 1.8 + r() * 2.6; galet(g, r() * W, r() * W, rx, rx * 0.8, mix([82, 86, 74], [118, 122, 104], r()), 'rgba(110,150,62,0.6)'); }
    for (let k = 0; k < 18; k++) { const x = r() * W, y = r() * W; g.fillStyle = ['#e8604a', '#f2c94a', '#d98ae0'][k % 3]; g.globalAlpha = 0.75; g.beginPath(); for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; g.moveTo(x + Math.cos(a) * 1.7 + 1.1, y + Math.sin(a) * 1.7); g.arc(x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7, 1.1, 0, TAU); } g.fill(); g.globalAlpha = 1; }
    for (let k = 0; k < 1500; k++) { g.fillStyle = r() < 0.6 ? 'rgba(6,12,2,0.24)' : 'rgba(190,206,110,0.14)'; g.fillRect(r() * W, r() * W, 1 + r() * 0.8, 1 + r() * 0.8); }
  };
  const mousse = (g, B, r, n) => { for (let k = 0; k < n; k++) { const c = k % 4, x = (c & 1 ? B - 6 : 6) + (r() - 0.5) * 12, y = (c & 2 ? B - 6 : 6) + (r() - 0.5) * 12; g.fillStyle = 'rgba(' + (k % 2 ? '86,128,44' : '112,152,58') + ',0.82)'; g.beginPath(); for (let j = 0; j < 5; j++) { const px = x + (r() - 0.5) * 9, py = y + (r() - 0.5) * 7, q = 1.4 + r() * 2.2; g.moveTo(px + q, py); g.arc(px, py, q, 0, TAU); } g.fill(); } };
  FICHES.jungle.mur = (g, B, v, r, contraste) => {       // pierre taillée d'un temple envahi par la mousse
    const gr = g.createLinearGradient(0, 0, B, B); gr.addColorStop(0, '#a6aa98'); gr.addColorStop(1, '#5e6354');
    g.fillStyle = '#16190f'; g.fillRect(0, 0, B, B); g.fillStyle = gr; g.fillRect(1, 1, B - 2, B - 2); bevel(g, 1, 1, B - 2, B - 2, 3, 'rgba(255,255,236,0.26)', 'rgba(0,0,0,0.42)');
    g.save(); g.translate(B / 2, B / 2); g.lineWidth = 2; g.lineJoin = 'round'; g.lineCap = 'butt';
    const motif = () => { g.beginPath();
      if (v === 0) { g.moveTo(-9, 6); g.lineTo(-9, -9); g.lineTo(9, -9); g.lineTo(9, 9); g.lineTo(-3, 9); g.lineTo(-3, -3); g.lineTo(3.4, -3); g.lineTo(3.4, 3.4); }            // grecque
      else if (v === 1) { g.arc(0, 0, 9.5, 0, TAU); g.moveTo(4, 0); g.arc(0, 0, 4, 0, TAU); for (let k = 0; k < 8; k++) { const a = k * TAU / 8; g.moveTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5); g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); } }   // soleil
      else { g.rect(-8, -7, 5, 4.5); g.rect(3, -7, 5, 4.5); g.moveTo(-8, 5); g.lineTo(8, 5); g.moveTo(-4, 5); g.lineTo(-4, 9); g.moveTo(0, 5); g.lineTo(0, 9); g.moveTo(4, 5); g.lineTo(4, 9); g.moveTo(0, -3); g.lineTo(0, 1.4); }   // masque
      g.stroke(); };
    g.save(); g.translate(0.9, 1); g.strokeStyle = 'rgba(255,255,236,0.24)'; motif(); g.restore(); g.strokeStyle = 'rgba(20,24,12,0.62)'; motif(); g.restore();
    g.strokeStyle = 'rgba(16,20,10,0.5)'; g.lineWidth = 0.9; g.beginPath(); let x = r() * B, y = 1; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 9; y += 4 + r() * 3; g.lineTo(x, y); } g.stroke();
    mousse(g, B, r, 5); g.strokeStyle = contraste ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.58)'; g.lineWidth = contraste ? 1.6 : 1; g.strokeRect(0.8, 0.8, B - 1.6, B - 1.6);
  };
  FICHES.jungle.caisse = (g, B, v, r, contraste) => {    // pile de rondins liés par une corde
    g.save(); if (v & 1) { g.translate(B, 0); g.rotate(Math.PI / 2); }
    g.fillStyle = '#20160a'; g.fillRect(2, 2, B - 4, B - 4); const n = 4, h = (B - 5) / n;
    for (let k = 0; k < n; k++) {
      const y = 2.5 + k * h, c = mix([116, 78, 42], [158, 112, 64], r()), gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, rgbStr(mix(c, [255, 230, 180], contraste ? 0.4 : 0.26))); gr.addColorStop(0.55, rgbStr(c)); gr.addColorStop(1, rgbStr(mix(c, [0, 0, 0], 0.5)));
      g.fillStyle = gr; g.fillRect(5, y, B - 10, h - 0.8);
      g.strokeStyle = 'rgba(40,24,8,0.4)'; g.lineWidth = 0.7; g.beginPath(); for (let q = 0; q < 3; q++) { const yy = y + 2 + q * h / 3.6, a = 7 + r() * 8; g.moveTo(a, yy); g.lineTo(a + 8 + r() * 12, yy + (r() - 0.5) * 1.4); } g.stroke();
      for (const e of [4.6, B - 4.6]) { g.fillStyle = '#d3ab70'; g.beginPath(); oval(g, e, y + h / 2 - 0.4, 2.5, h / 2 - 0.7); g.fill(); g.strokeStyle = 'rgba(96,60,26,0.8)'; g.lineWidth = 0.8; g.beginPath(); oval(g, e, y + h / 2 - 0.4, 1.2, h / 4); g.stroke(); }
    }
    for (const x of [B * 0.33, B * 0.67]) { g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x - 1, 2.5, 4, B - 5); g.fillStyle = '#c8b27a'; g.fillRect(x - 1.8, 2.5, 3.4, B - 5); g.strokeStyle = 'rgba(80,60,26,0.6)'; g.lineWidth = 0.7; g.beginPath(); for (let y = 4; y < B - 4; y += 2.6) { g.moveTo(x - 1.8, y + 1.4); g.lineTo(x + 1.6, y); } g.stroke(); }
    g.restore(); if (v > 1) { g.fillStyle = 'rgba(96,144,52,0.95)'; const x = 10 + r() * 20, y = 10 + r() * 20; for (let k = 0; k < 3; k++) { g.save(); g.translate(x, y); g.rotate(k * 1.1 + v); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(6, -4, 12, 0); g.quadraticCurveTo(6, 4, 0, 0); g.fill(); g.restore(); } }
    g.strokeStyle = contraste ? '#000' : 'rgba(14,9,3,0.85)'; g.lineWidth = contraste ? 2 : 1.1; g.strokeRect(2.4, 2.4, B - 4.8, B - 4.8);
  };
  FICHES.jungle.boue = (g, x, y, B, r) => {              // marécage : eau verte, lentilles et nénuphars
    g.fillStyle = 'rgba(8,16,6,0.6)'; g.beginPath(); rr(g, x + 1.5, y + 1.5, B - 3, B - 3, 12); g.fill(); g.fillStyle = '#1d3a2c'; g.beginPath(); rr(g, x + 3.5, y + 3.5, B - 7, B - 7, 10); g.fill();
    g.fillStyle = 'rgba(150,214,170,0.2)'; g.beginPath(); oval(g, x + B * 0.38, y + B * 0.32, 9, 4); g.fill();
    for (let k = 0; k < 34; k++) { g.fillStyle = k % 3 ? 'rgba(134,184,62,0.75)' : 'rgba(182,216,96,0.8)'; g.beginPath(); g.arc(x + 6 + r() * (B - 12), y + 6 + r() * (B - 12), 0.8 + r() * 0.7, 0, TAU); g.fill(); }
    for (let k = 0; k < 2; k++) { const px = x + 11 + r() * (B - 22), py = y + 11 + r() * (B - 22), q = 4.6 + r() * 1.6, a = r() * TAU; g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(px + 0.8, py + 1.2, q, 0, TAU); g.fill(); g.fillStyle = '#5fa33c'; g.beginPath(); g.moveTo(px, py); g.arc(px, py, q, a, a + TAU - 0.6); g.closePath(); g.fill(); g.strokeStyle = 'rgba(200,236,140,0.45)'; g.lineWidth = 0.7; g.stroke(); }
    g.strokeStyle = 'rgba(134,150,72,0.6)'; g.lineWidth = 1.2; g.beginPath(); rr(g, x + 2.5, y + 2.5, B - 5, B - 5, 11); g.stroke();
  };
  FICHES.jungle.ambiance = (ctx, now, W) => {
    const t = now / 1000;
    for (let k = 0; k < 6; k++) lumiere(ctx, W * ((k * 0.283 + 0.1) % 1) + Math.sin(t * 0.35 + k) * 14, W * ((k * 0.417 + 0.16) % 1) + Math.cos(t * 0.28 + k * 2) * 12, W * (0.07 + (k % 3) * 0.025), '#fff2a8', 0.13 + 0.05 * Math.sin(t * 0.7 + k * 1.3));   // soleil à travers la canopée
    ctx.save(); const p = (t / 13) % 1, px = W * (p * 1.5 - 0.25), py = W * (0.25 + 0.4 * p) + Math.sin(t) * 10, fl = Math.sin(now / 130) * 8;       // ombre d'un perroquet qui traverse
    ctx.translate(px, py); ctx.rotate(0.28); ctx.fillStyle = 'rgba(2,8,0,0.24)'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(3, -3, 0, -12 - fl); ctx.quadraticCurveTo(-4, -5, -6, -1.6); ctx.lineTo(-20, 0); ctx.lineTo(-6, 1.6); ctx.quadraticCurveTo(-4, 5, 0, 12 + fl); ctx.quadraticCurveTo(3, 3, 10, 0); ctx.fill(); ctx.restore();
    ctx.save();
    for (const f of feuilles) { const q = (f.ph + t * f.v) % 1; ctx.globalAlpha = 0.6 * Math.sin(q * Math.PI); ctx.fillStyle = f.c; ctx.save(); ctx.translate(f.x * W + Math.sin(q * 14 + f.ph * 9) * 16, q * W); ctx.rotate(q * 16); ctx.beginPath(); ctx.moveTo(-3.6, 0); ctx.quadraticCurveTo(0, -2.6, 3.6, 0); ctx.quadraticCurveTo(0, 2.6, -3.6, 0); ctx.fill(); ctx.restore(); }
    for (const b of papillons) {
      const x = W * b.x + Math.sin(t * 0.5 + b.ph) * W * 0.16 + Math.sin(t * 2.1 + b.ph) * 8, y = W * b.y + Math.cos(t * 0.42 + b.ph * 2) * W * 0.13 + Math.sin(t * 2.7 + b.ph) * 8, ail = 1.2 + Math.abs(Math.sin(now / 95 + b.ph)) * 3;
      ctx.globalAlpha = 0.24; ctx.fillStyle = '#000'; ctx.fillRect(x + 1.5, y + 4, ail * 1.6, 2.2); ctx.globalAlpha = 0.9; ctx.fillStyle = b.c; ctx.beginPath(); oval(ctx, x - ail * 0.7, y, ail, 2.6); ctx.fill(); ctx.beginPath(); oval(ctx, x + ail * 0.7, y, ail, 2.6); ctx.fill(); ctx.fillStyle = '#1a1408'; ctx.fillRect(x - 0.5, y - 2, 1, 4);
    }
    ctx.restore();
  };
  return FICHES;
}
