// SECTEURS du Tron (22/12) : la grille change de quartier à chaque manche (numéro de manche du snapshot : le même pour tout le monde).
// Purement visuel, et seulement en thème Néon (Rétro CRT et Clair sont des choix d'affichage du joueur : on n'y touche pas).
// Un secteur = des couleurs qui remplacent celles du thème + un motif cuit dans le sol (motif) + une ambiance (vie).
// Règle de lecture : le sol reste sombre et peu contrasté — seuls les murs de lumière doivent se voir au premier coup d'œil.
const TAU = Math.PI * 2;
export function creerSecteurs() {
  const H = Math.random, alea = (n, fn) => Array.from({ length: n }, fn);
  const hexa = (g, x, y, r) => { for (let k = 0; k <= 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } };
  // paquets de données : petits traits qui filent sur les lignes de la grille majeure
  const PAQ = alea(12, () => ({ h: H() < 0.5, i: H(), v: 60 + H() * 90, ph: H() * 1000, l: 9 + H() * 13 }));
  function paquets(ctx, t, W, GW, C, col) {
    const n = Math.max(1, Math.round(GW / 5) - 1); ctx.fillStyle = col;
    for (const p of PAQ) { const v = 5 * (1 + Math.floor(p.i * n)) * C, d = (p.ph + t * p.v) % (W + 120) - 60; ctx.globalAlpha = 0.34; if (p.h) ctx.fillRect(d - p.l, v - 0.55, p.l, 1.1); else ctx.fillRect(v - 0.55, d - p.l, 1.1, p.l); ctx.globalAlpha = 0.85; if (p.h) ctx.fillRect(d - 1.6, v - 1, 2.4, 2); else ctx.fillRect(v - 1, d - 1.6, 2, 2.4); }
  }
  const grille = { sec: 'grille', nom: 'Grille centrale',
    // pistes de circuit imprimé : segments à 45°, pastilles aux bouts, puces
    motif(g, o) {
      const { W, rnd } = o; g.strokeStyle = 'rgba(31,224,255,0.1)'; g.lineWidth = 1; g.beginPath(); const F = [];
      for (let k = 0; k < 26; k++) { let x = rnd() * W, y = rnd() * W, a = (rnd() * 4 | 0) * Math.PI / 2; F.push([x, y]); g.moveTo(x, y); for (let j = 0; j < 4; j++) { const l = 14 + rnd() * 40; x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); a += (rnd() < 0.5 ? 1 : -1) * Math.PI / 4; } F.push([x, y]); } g.stroke();
      g.strokeStyle = 'rgba(31,224,255,0.2)'; g.beginPath(); for (const p of F) { g.moveTo(p[0] + 1.7, p[1]); g.arc(p[0], p[1], 1.7, 0, TAU); } g.stroke();
      for (let k = 0; k < 7; k++) { const x = rnd() * W, y = rnd() * W, s = 12 + rnd() * 12; g.fillStyle = 'rgba(31,224,255,0.05)'; g.fillRect(x, y, s, s); g.strokeStyle = 'rgba(31,224,255,0.14)'; g.strokeRect(x, y, s, s); g.beginPath(); for (let i = 1; i < 5; i++) { const q = s * i / 5; g.moveTo(x + q, y - 3); g.lineTo(x + q, y); g.moveTo(x + q, y + s); g.lineTo(x + q, y + s + 3); g.moveTo(x - 3, y + q); g.lineTo(x, y + q); g.moveTo(x + s, y + q); g.lineTo(x + s + 3, y + q); } g.stroke(); }
    },
    vie(ctx, t, W, GW, C) { paquets(ctx, t, W, GW, C, '#7feeff'); } };
  const ocean = { sec: 'ocean', nom: 'Mer de données', bg: '#020815', field: '#04122a', field2: '#0a2a56', accent: '#4aa2ff', accent2: '#3dffd2', wall: '#070f26', rim: '#0b1d3c', majA: 0.17,
    // dalles hexagonales + courbes de niveau comme des vagues
    motif(g, o) {
      const { W, rnd } = o, r = 17; g.lineWidth = 0.8; g.strokeStyle = 'rgba(90,170,255,0.09)'; g.beginPath(); for (let y = 0, j = 0; y < W + r; y += r * 1.5, j++) for (let x = (j & 1) * r * 0.866; x < W + r; x += r * 1.732) hexa(g, x, y, r * 0.94); g.stroke();
      for (let k = 0; k < 34; k++) { const j = rnd() * (W / (r * 1.5)) | 0, x = (j & 1) * r * 0.866 + (rnd() * (W / (r * 1.732)) | 0) * r * 1.732, y = j * r * 1.5; g.fillStyle = 'rgba(80,170,255,' + (0.03 + rnd() * 0.07) + ')'; g.beginPath(); hexa(g, x, y, r * 0.9); g.fill(); }
      g.strokeStyle = 'rgba(61,255,210,0.07)'; g.lineWidth = 1.4; for (let k = 0; k < 11; k++) { const y0 = (k + 0.5) * W / 11, p = rnd() * TAU; g.beginPath(); for (let x = -4; x <= W + 4; x += 8) g[x < 0 ? 'moveTo' : 'lineTo'](x, y0 + Math.sin(x / 47 + p) * 9 + Math.sin(x / 19 + p * 2) * 3); g.stroke(); }
    },
    bul: alea(16, () => ({ x: H(), v: 12 + H() * 20, ph: H() * 900, r: 0.8 + H() * 2 })),
    vie(ctx, t, W, GW, C) { paquets(ctx, t, W, GW, C, '#8fd0ff'); ctx.strokeStyle = '#7fe9ff'; ctx.lineWidth = 0.7; ctx.globalAlpha = 0.34; ctx.beginPath(); for (const b of this.bul) { const y = W - (b.ph + t * b.v) % (W + 10), x = b.x * W + Math.sin(t + b.ph) * 5; ctx.moveTo(x + b.r, y); ctx.arc(x, y, b.r, 0, TAU); } ctx.stroke(); } };
  const fournaise = { sec: 'fournaise', nom: 'Fournaise', bg: '#0c0402', field: '#170805', field2: '#38150a', accent: '#ff8d3f', accent2: '#ffd34a', wall: '#1d0b05', rim: '#2a1008', majA: 0.15,
    // plaques de métal boulonnées, fissures incandescentes
    motif(g, o) {
      const { W, rnd, C } = o, P = C * 10; g.lineCap = 'round';
      for (let y = 0; y < W; y += P) for (let x = 0; x < W; x += P) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.6; g.strokeRect(x + 1, y + 1, P - 2, P - 2); g.fillStyle = 'rgba(255,170,110,0.16)'; for (const [u, v] of [[4, 4], [P - 4, 4], [4, P - 4], [P - 4, P - 4]]) { g.beginPath(); g.arc(x + u, y + v, 1.1, 0, TAU); g.fill(); } if (rnd() < 0.2) { g.strokeStyle = 'rgba(255,140,60,0.07)'; g.lineWidth = 2.4; g.beginPath(); for (let k = 1; k < 6; k++) { g.moveTo(x + P * 0.2, y + P * k / 6); g.lineTo(x + P * 0.8, y + P * k / 6); } g.stroke(); } }
      for (let k = 0; k < 13; k++) { let x = rnd() * W, y = rnd() * W, a = rnd() * TAU; const pts = [[x, y]]; for (let j = 0; j < 9; j++) { a += (rnd() - 0.5) * 1.5; const l = 5 + rnd() * 12; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); } for (const [w, c] of [[7, 'rgba(255,90,20,0.055)'], [2.6, 'rgba(255,110,30,0.08)'], [0.8, 'rgba(255,176,96,0.2)']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); } }
    },
    br: alea(26, () => ({ x: H(), v: 16 + H() * 34, ph: H() * 900, r: 0.5 + H() * 0.9 })),
    vie(ctx, t, W, GW, C) { paquets(ctx, t, W, GW, C, '#ffb27a'); ctx.fillStyle = '#ffb35e'; for (const b of this.br) { const u = ((b.ph + t * b.v) % (W + 10)) / W, x = b.x * W + Math.sin(t * 1.4 + b.ph) * 10; ctx.globalAlpha = 0.6 * (1 - u) * (0.6 + 0.4 * Math.sin(t * 7 + b.ph)); ctx.fillRect(x, W - u * W, b.r * 1.6, b.r * 1.6); } } };
  const nebuleuse = { sec: 'nebuleuse', nom: 'Nébuleuse', bg: '#07030f', field: '#0d0720', field2: '#231148', accent: '#bd8cff', accent2: '#ff6fd0', wall: '#150a26', rim: '#1a0f34', majA: 0.15,
    // sol de verre au-dessus du vide : nuages, étoiles, anneaux d'orbite
    motif(g, o) {
      const { W, rnd } = o; for (let k = 0; k < 9; k++) { const x = rnd() * W, y = rnd() * W, r = W * (0.12 + rnd() * 0.2), c = ['130,70,255', '255,80,190', '60,120,255'][k % 3], q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(' + c + ',0.13)'); q.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let k = 0; k < 300; k++) { const s = rnd(); g.fillStyle = 'rgba(' + (s > 0.8 ? '255,214,250' : '222,226,255') + ',' + (0.14 + s * s * 0.5) + ')'; g.beginPath(); g.arc(rnd() * W, rnd() * W, 0.3 + s * s * 0.8, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(190,150,255,0.1)'; g.lineWidth = 0.9; for (const r of [0.16, 0.27, 0.38]) { g.beginPath(); g.arc(W / 2, W / 2, W * r, 0, TAU); g.stroke(); } g.fillStyle = 'rgba(210,180,255,0.3)'; for (const [r, a] of [[0.16, 0.7], [0.27, 3.6], [0.38, 5.2]]) { g.beginPath(); g.arc(W / 2 + Math.cos(a) * W * r, W / 2 + Math.sin(a) * W * r, 2.6, 0, TAU); g.fill(); }
    },
    et: alea(14, () => ({ x: H(), y: H(), ph: H() * TAU })),
    vie(ctx, t, W, GW, C) { paquets(ctx, t, W, GW, C, '#d9bcff'); ctx.fillStyle = '#ffffff'; for (const e of this.et) { const a = Math.max(0, Math.sin(t * 1.3 + e.ph)); ctx.globalAlpha = 0.5 * a; ctx.beginPath(); ctx.arc(e.x * W, e.y * W, 0.5 + a * 0.8, 0, TAU); ctx.fill(); } const u = (t / 4.5) % 1; if (u < 0.22) { const n = Math.floor(t / 4.5), x0 = ((n * 0.37) % 1) * W, y0 = ((n * 0.61) % 0.7) * W, d = u / 0.22 * 210; ctx.strokeStyle = '#f0e2ff'; ctx.lineWidth = 0.9; ctx.globalAlpha = 0.55 * Math.sin(u / 0.22 * Math.PI); ctx.beginPath(); ctx.moveTo(x0 + d, y0 + d * 0.45); ctx.lineTo(x0 + d - 26, y0 + d * 0.45 - 12); ctx.stroke(); } } };
  return [grille, ocean, fournaise, nebuleuse];
}
