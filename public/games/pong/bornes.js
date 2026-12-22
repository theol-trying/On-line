// BORNES d'arcade du Pong (22/12) : à chaque manche on change de machine (numéro de manche `round` du snapshot : la même pour tout le monde).
// Purement visuel et seulement en thème Néon (Rétro CRT et Clair sont des choix d'affichage). Une borne = des couleurs qui remplacent
// celles du thème, un dessin cuit dans le sol (motif), un emblème central éventuel (embleme) et une animation au sol (vie).
// Règle de lecture : rien de blanc, de rond et de net au sol — la balle doit rester l'objet le plus clair de l'écran.
const TAU = Math.PI * 2;
export function creerBornes({ rgba }) {
  const H = Math.random, alea = (n, fn) => Array.from({ length: n }, fn);
  const synth = { borne: 'synth', nom: 'Synthwave' };

  // ── Aquarium : fond marin, rides de lumière, algues, poissons qui passent en ombre chinoise ──
  const poisson = (g, s) => { g.beginPath(); g.moveTo(s, 0); g.quadraticCurveTo(s * 0.3, -s * 0.62, -s * 0.62, 0); g.quadraticCurveTo(s * 0.3, s * 0.62, s, 0); g.moveTo(-s * 0.5, 0); g.lineTo(-s * 1.12, -s * 0.44); g.lineTo(-s * 0.94, 0); g.lineTo(-s * 1.12, s * 0.44); g.closePath(); };
  const BANC = alea(9, () => ({ y: H(), v: (H() < 0.5 ? -1 : 1) * (14 + H() * 20), ph: H() * 1e3, s: 6 + H() * 9 }));
  const BULLES = alea(18, () => ({ x: H(), v: 16 + H() * 26, ph: H() * 1e3, r: 1 + H() * 2.6 }));
  const aquarium = { borne: 'aquarium', nom: 'Aquarium', bg: '#03111f', bg2: '#06294a', field: '#04182b', field2: '#0a3f5e', minor: 'rgba(110,230,255,0.06)', major: 'rgba(60,220,210,0.17)', spoke: 'rgba(255,190,120,0.12)', hot: '#2fe0cf', node: '#ff9a5c',
    A: '#2fe0cf', B: '#ffb57a', wall: '#6fd6ff', star: '#9fe9ff', neb: ['#1fd0c0', '#2a7bff', '#0aa0d8'],
    motif(g, o) {
      const { bx, by, fw, fh, rnd, u } = o; g.lineWidth = 1.3 * u; g.strokeStyle = 'rgba(150,245,255,0.075)';                   // rides de lumière (caustiques)
      for (let k = 0; k < 120; k++) { const x = bx + rnd() * fw, y = by + rnd() * fh, r = (9 + rnd() * 21) * u, a = rnd() * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.quadraticCurveTo(x, y, x + Math.cos(a + 2.1) * r, y + Math.sin(a + 2.1) * r); g.quadraticCurveTo(x, y, x + Math.cos(a + 4.2) * r, y + Math.sin(a + 4.2) * r); g.stroke(); }
      for (let k = 0; k < 16; k++) { const x = bx + rnd() * fw, y = by + rnd() * fh, s = (6 + rnd() * 9) * u; g.save(); g.translate(x, y); g.rotate(rnd() * TAU); g.fillStyle = k % 3 ? 'rgba(255,170,110,0.13)' : 'rgba(255,120,150,0.13)'; g.beginPath(); if (k % 2) { for (let j = 0; j < 10; j++) { const a = j * TAU / 10, q = j % 2 ? s * 0.44 : s; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } } else { g.arc(0, 0, s * 0.8, Math.PI, 0); g.quadraticCurveTo(0, s * 0.9, -s * 0.8, 0); } g.closePath(); g.fill(); g.restore(); }   // étoiles de mer et coquillages
    },
    vie(ctx, t, o) {
      const { x, y, w, h } = o.box, u = o.u; for (const b of BANC) { const L = w + 80, p = (((b.ph + t * Math.abs(b.v)) * u) % L) - 40, px = b.v > 0 ? x + p : x + w - p, py = y + b.y * h + Math.sin(t * 1.1 + b.ph) * 7 * u; ctx.save(); ctx.translate(px, py); ctx.scale(b.v > 0 ? 1 : -1, 1 + 0.08 * Math.sin(t * 7 + b.ph)); ctx.globalAlpha = 0.3; ctx.fillStyle = '#021424'; poisson(ctx, b.s * u); ctx.fill(); ctx.globalAlpha = 0.16; ctx.strokeStyle = '#7ff5e6'; ctx.lineWidth = 0.9; ctx.stroke(); ctx.restore(); }
      ctx.strokeStyle = '#a8f4ff'; ctx.lineWidth = 0.9 * u; ctx.globalAlpha = 0.2; ctx.beginPath(); for (const b of BULLES) { const py = y + h - ((b.ph + t * b.v) * u) % (h + 10), px = x + b.x * w + Math.sin(t * 1.6 + b.ph) * 4 * u; ctx.moveTo(px + b.r * u, py); ctx.arc(px, py, b.r * u, 0, TAU); } ctx.stroke();
    } };

  // ── Flipper : plateau laqué, étoiles, cibles, flèches et rampes d'ampoules qui courent ──
  const etoile = (g, x, y, r, a0, n = 5, q = 0.42) => { for (let j = 0; j <= n * 2; j++) { const a = a0 + j * Math.PI / n, d = j % 2 ? r * q : r; g[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } };
  const flipper = { borne: 'flipper', nom: 'Flipper', bg: '#120407', bg2: '#3a0a14', field: '#1c060b', field2: '#4a0f1c', minor: 'rgba(255,190,110,0.045)', major: 'rgba(255,190,70,0.17)', spoke: 'rgba(255,220,140,0.12)', hot: '#ffb52e', node: '#ffd34a',
    A: '#ffc23d', B: '#ff6a4d', wall: '#ffcf7a', star: '#ffe2a0', neb: ['#ff5a2e', '#ffb52e', '#c2183c'],
    motif(g, o) {
      const { cx, cy, u } = o; for (let k = 0; k < 24; k++) { const a = k * TAU / 24; g.fillStyle = k % 2 ? 'rgba(255,190,60,0.05)' : 'rgba(255,60,60,0.035)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 420 * u, a, a + TAU / 24); g.closePath(); g.fill(); }   // rayons de fête foraine
      for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + TAU / 16, x = cx + Math.cos(a) * 128 * u, y = cy + Math.sin(a) * 128 * u; g.fillStyle = 'rgba(255,180,60,0.13)'; g.beginPath(); etoile(g, x, y, 17 * u, a); g.fill(); g.strokeStyle = 'rgba(255,214,130,0.26)'; g.lineWidth = 1.2 * u; g.stroke(); }
      for (let k = 0; k < 4; k++) { const a = k * TAU / 4; g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = 'rgba(255,90,60,0.17)'; for (let j = 0; j < 3; j++) { const d = (88 + j * 17) * u; g.beginPath(); g.moveTo(d, -9 * u); g.lineTo(d + 11 * u, 0); g.lineTo(d, 9 * u); g.lineTo(d + 4 * u, 0); g.closePath(); g.fill(); } g.restore(); }   // flèches lumineuses
    },
    embleme(g, o, a) { const { cx, cy, u } = o; g.lineWidth = 1.6; g.strokeStyle = rgba('#ffc23d', 0.4 * a); g.beginPath(); etoile(g, cx, cy, 50 * u, -Math.PI / 2, 5, 0.5); g.stroke(); g.beginPath(); g.arc(cx, cy, 58 * u, 0, TAU); g.stroke(); g.strokeStyle = rgba('#ff6a4d', 0.4 * a); g.beginPath(); g.arc(cx, cy, 20 * u, 0, TAU); g.stroke(); },
    vie(ctx, t, o) { const { cx, cy, u } = o, n = 32; for (const [r, s] of [[72, 1], [168, -1]]) for (let k = 0; k < n; k++) { const a = k * TAU / n, on = (((k * s + Math.floor(t * 9)) % 8) + 8) % 8, v = on < 3 ? 1 - on * 0.3 : 0.16; ctx.globalAlpha = 0.6 * v; ctx.fillStyle = k % 2 ? '#ffd45a' : '#ff8a4a'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * u, cy + Math.sin(a) * r * u, 1.9 * u, 0, TAU); ctx.fill(); } } };

  // ── Orbite : salle de radar d'une station spatiale, planète à anneaux au centre, faisceau qui balaie ──
  const ECHOS = alea(9, () => ({ a: H() * TAU, r: 0.2 + H() * 0.75 }));
  const orbite = { borne: 'orbite', nom: 'Station orbitale', bg: '#02060d', bg2: '#0a1c2c', field: '#040c16', field2: '#0c2636', minor: 'rgba(150,255,190,0.05)', major: 'rgba(130,240,170,0.13)', spoke: 'rgba(170,220,255,0.12)', hot: '#7df0a8', node: '#9fd0ff',
    A: '#8df5b4', B: '#8fc4ff', wall: '#a9c6e6', star: '#dcecff', neb: ['#2fbf8a', '#2f6fff', '#5a4fd0'],
    motif(g, o) {
      const { cx, cy, u, rnd, bx, by, fw, fh } = o; for (let k = 0; k < 190; k++) { const s = rnd(); g.fillStyle = 'rgba(210,230,255,' + (0.08 + s * s * 0.34) + ')'; const q = (0.6 + s * s) * u; g.fillRect(bx + rnd() * fw, by + rnd() * fh, q, q); }
      g.strokeStyle = 'rgba(140,245,180,0.13)'; g.lineWidth = 1.1; for (let k = 1; k < 6; k++) { g.beginPath(); g.arc(cx, cy, k * 62 * u, 0, TAU); g.stroke(); }
      g.strokeStyle = 'rgba(150,200,255,0.16)'; g.lineWidth = 0.9; g.fillStyle = 'rgba(200,226,255,0.3)'; for (let k = 0; k < 7; k++) { let x = bx + rnd() * fw, y = by + rnd() * fh; g.beginPath(); g.moveTo(x, y); const P = [[x, y]]; for (let j = 0; j < 4; j++) { x += (rnd() - 0.5) * 78 * u; y += (rnd() - 0.5) * 78 * u; g.lineTo(x, y); P.push([x, y]); } g.stroke(); g.beginPath(); for (const p of P) { g.moveTo(p[0] + 1.6 * u, p[1]); g.arc(p[0], p[1], 1.6 * u, 0, TAU); } g.fill(); }   // constellations
    },
    embleme(g, o, a) { const { cx, cy, u } = o; g.fillStyle = rgba('#4f86c8', 0.13 * a); g.beginPath(); g.arc(cx, cy, 30 * u, 0, TAU); g.fill(); g.strokeStyle = rgba('#8fc4ff', 0.36 * a); g.lineWidth = 1.5; g.stroke(); g.save(); g.beginPath(); g.arc(cx, cy, 30 * u, 0, TAU); g.clip(); g.strokeStyle = rgba('#8fc4ff', 0.15 * a); g.lineWidth = 5 * u; g.beginPath(); for (const d of [-16, -3, 11]) { g.moveTo(cx - 40 * u, cy + (d + 5) * u); g.lineTo(cx + 40 * u, cy + (d - 5) * u); } g.stroke(); g.restore(); g.save(); g.translate(cx, cy); g.rotate(-0.32); g.scale(1, 0.3); g.strokeStyle = rgba('#8df5b4', 0.36 * a); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 50 * u, 0, TAU); g.moveTo(58 * u, 0); g.arc(0, 0, 58 * u, 0, TAU); g.stroke(); g.restore(); },
    vie(ctx, t, o) { const { cx, cy, u } = o, R = 330 * u, a = t * 0.9; ctx.fillStyle = '#7df0a8'; for (let k = 0; k < 9; k++) { ctx.globalAlpha = 0.034 * (1 - k / 9) + 0.004; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a - (k + 1) * 0.085, a - k * 0.085); ctx.closePath(); ctx.fill(); } ctx.globalAlpha = 0.26; ctx.strokeStyle = '#b8ffd2'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke(); for (const e of ECHOS) { const d = ((a - e.a) % TAU + TAU) % TAU, v = Math.max(0, 1 - d / 3.2); if (v < 0.02) continue; ctx.globalAlpha = 0.5 * v; const x = cx + Math.cos(e.a) * e.r * 230 * u, y = cy + Math.sin(e.a) * e.r * 230 * u, q = 3.2 * u; ctx.beginPath(); ctx.moveTo(x, y - q); ctx.lineTo(x + q, y); ctx.lineTo(x, y + q); ctx.lineTo(x - q, y); ctx.closePath(); ctx.fill(); } } };
  return [synth, aquarium, flipper, orbite];
}
