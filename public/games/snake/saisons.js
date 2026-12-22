// SAISONS du Snake (22/12) : été, automne, hiver, printemps — une par manche (numéro de manche du snapshot : la même pour tout le monde).
// Purement visuel. Chaque saison = une palette (damier, brins, haie, lisière) + un semis au sol cuit dans le décor (semer), une ambiance
// animée (ambiance) et la couleur du sillon laissé par les serpents (trace). Règle de lecture : rien de rouge vif ni de rond et brillant
// au sol — la nourriture doit rester la seule chose qui attire l'œil.
const TAU = Math.PI * 2;
export const SAISONS = [
  { id: 'ete', nom: 'Été', i: '☀️' },
  { id: 'automne', nom: 'Automne', i: '🍂' },
  { id: 'hiver', nom: 'Hiver', i: '❄️' },
  { id: 'printemps', nom: 'Printemps', i: '🌸' },
];

export function creerSaisons({ oval, circ, dot, fleur, glow }) {
  const alea = (n, fn) => Array.from({ length: n }, fn), H = Math.random;
  // feuille morte à cinq pointes (érable) ou simple (hêtre), à plat
  function feuille(g, x, y, s, a, c, erable) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath();
    if (erable) for (let k = 0; k < 11; k++) { const u = -Math.PI / 2 + (k - 5) * 0.56, q = k % 2 ? s : s * 0.5; g.lineTo(Math.cos(u) * q, Math.sin(u) * q); }
    else { g.moveTo(0, -s); g.quadraticCurveTo(s * 0.85, -s * 0.1, 0, s * 0.9); g.quadraticCurveTo(-s * 0.85, -s * 0.1, 0, -s); }
    g.closePath(); g.fill(); g.strokeStyle = 'rgba(70,34,10,0.45)'; g.lineWidth = Math.max(0.35, s * 0.1); g.beginPath(); g.moveTo(0, -s * 0.7); g.lineTo(0, s * 1.3); g.stroke(); g.restore();
  }
  function flocon(g, x, y, r) { g.beginPath(); for (let k = 0; k < 3; k++) { const u = k * Math.PI / 3; g.moveTo(x - Math.cos(u) * r, y - Math.sin(u) * r); g.lineTo(x + Math.cos(u) * r, y + Math.sin(u) * r); } g.stroke(); }
  const FEUILLES = ['#c9742e', '#b9552c', '#d8a03c', '#96622c', '#cf8a34'];

  const ete = {
    A1: [86, 162, 62], A2: [99, 176, 71], LI: [150, 214, 100], DA: [52, 122, 46], bande: 'rgba(240,255,170,0.075)', soleil: '255,246,170', vig: '0,40,10', ombre: '8,56,20',
    brins: ['rgba(196,240,132,0.3)', 'rgba(30,104,34,0.26)', 'rgba(160,226,110,0.22)'], touffe: ['rgba(34,108,36,0.42)', 'rgba(206,246,146,0.5)'], grille: 'rgba(20,90,30,0.1)',
    haie: ['#154420', '#27703a', '#3d953f', '#72c058', '#0b2f15'], roses: ['#ff8fb0', '#fff6f8', '#ffd95a', '#ff9d6b', '#d9b8ff'], nRoses: 40, lisiere: ['#5aa645', '#74bd55'], trace: 'rgba(38,96,30,0.19)', traceClair: 'rgba(190,236,130,0.13)', eclat: '#8fce5e', papillons: 3, lucioles: true,
    semer(g, o) {
      const { W, rnd, ds } = o; g.fillStyle = 'rgba(44,126,50,0.3)'; g.beginPath();
      for (let k = 0; k < 14; k++) { const cx = rnd() * W, cy = rnd() * W; for (let j = 0; j < 6; j++) { const x = cx + (rnd() - 0.5) * 17 * ds, y = cy + (rnd() - 0.5) * 17 * ds, s = (0.8 + rnd() * 0.5) * ds, a0 = rnd() * 6.28; for (let l = 0; l < 3; l++) { const a = a0 + l * 2.094; circ(g, x + Math.cos(a) * 1.1 * s, y + Math.sin(a) * 1.1 * s, 1.1 * s); } } }
      g.fill(); g.globalAlpha = 0.8;
      for (let k = 0; k < 34; k++) fleur(g, rnd() * W, rnd() * W, (0.62 + rnd() * 0.3) * ds, '#fbfdf2', '#ffd95a');
      for (let k = 0; k < 12; k++) fleur(g, rnd() * W, rnd() * W, 0.55 * ds, '#c2dcff', '#fff3b0');
      g.globalAlpha = 1;
    },
    ambiance(ctx, t, W) { petales(ctx, t, W, 6, 0.22); },
  };
  const automne = {
    A1: [158, 134, 62], A2: [173, 147, 72], LI: [208, 184, 98], DA: [112, 100, 44], bande: 'rgba(255,220,130,0.07)', soleil: '255,206,120', vig: '58,26,4', ombre: '64,36,8',
    brins: ['rgba(240,204,120,0.32)', 'rgba(92,74,24,0.28)', 'rgba(198,190,96,0.24)'], touffe: ['rgba(96,72,22,0.44)', 'rgba(238,208,128,0.5)'], grille: 'rgba(90,60,14,0.12)',
    haie: ['#5a2c12', '#8f4a1c', '#c06d26', '#e6a13c', '#3a1a08'], roses: ['#d8402c', '#e8662c', '#f0b03a', '#c23a2a', '#f3d27a'], nRoses: 26, lisiere: ['#8a7a34', '#b39c48'], trace: 'rgba(84,58,18,0.2)', traceClair: 'rgba(240,206,120,0.14)', eclat: '#d9953a', papillons: 1, lucioles: true,
    semer(g, o) {
      const { W, rnd, ds } = o;
      for (let k = 0; k < 9; k++) { const cx = rnd() * W, cy = rnd() * W; for (let j = 0; j < 16; j++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 26 * ds; g.globalAlpha = 0.5; feuille(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, (2 + rnd() * 1.6) * ds, rnd() * TAU, FEUILLES[(rnd() * 5) | 0], rnd() < 0.5); } }   // petits tas
      for (let k = 0; k < 130; k++) { g.globalAlpha = 0.34 + rnd() * 0.24; feuille(g, rnd() * W, rnd() * W, (1.8 + rnd() * 1.9) * ds, rnd() * TAU, FEUILLES[(rnd() * 5) | 0], rnd() < 0.5); }
      for (let k = 0; k < 14; k++) { const x = rnd() * W, y = rnd() * W, s = (0.8 + rnd() * 0.5) * ds; g.globalAlpha = 0.75; dot(g, 'rgba(50,26,6,0.4)', x + 0.7 * s, y + 0.9 * s, 2 * s); dot(g, '#a88a62', x, y, 2 * s); dot(g, '#d3b98e', x - 0.4 * s, y - 0.4 * s, 1.3 * s); }   // cèpes
      for (let k = 0; k < 16; k++) { const x = rnd() * W, y = rnd() * W, s = 0.9 * ds; g.globalAlpha = 0.7; g.fillStyle = '#6d4420'; g.beginPath(); oval(g, x, y, 1.1 * s, 1.5 * s); g.fill(); g.fillStyle = '#a5763f'; g.beginPath(); oval(g, x, y - 0.9 * s, 1.3 * s, 0.7 * s); g.fill(); }   // glands
      g.globalAlpha = 1;
    },
    chute: alea(20, () => ({ x: H(), v: 15 + H() * 17, ph: H() * TAU, s: 3.2 + H() * 2.6, c: FEUILLES[(H() * 5) | 0], e: H() < 0.5 })),
    ambiance(ctx, t, W) {
      for (const f of this.chute) { const y = (f.ph * 140 + t * f.v) % (W + 24) - 12, x = (f.x * W + Math.sin(t / 1.5 + f.ph) * 26 + t * 5) % (W + 20) - 10; ctx.globalAlpha = 0.14; ctx.fillStyle = '#2a1604'; ctx.beginPath(); oval(ctx, x + 7, y + 11, f.s * 0.8, f.s * 0.5); ctx.fill(); ctx.globalAlpha = 0.66; ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(t * 1.4 + f.ph))); feuille(ctx, 0, 0, f.s, t * 0.8 + f.ph, f.c, f.e); ctx.restore(); }
    },
  };
  const hiver = {
    A1: [176, 199, 222], A2: [190, 211, 231], LI: [226, 238, 248], DA: [140, 168, 200], bande: 'rgba(255,255,255,0.09)', soleil: '255,236,214', vig: '20,44,92', ombre: '60,92,150',
    brins: ['rgba(255,255,255,0.4)', 'rgba(94,128,170,0.22)', 'rgba(236,246,255,0.36)'], touffe: ['rgba(96,122,92,0.34)', 'rgba(250,253,255,0.75)'], grille: 'rgba(60,96,146,0.13)',
    haie: ['#163a34', '#245a4c', '#397a64', '#6fa88e', '#0c2622'], roses: ['#d8303a', '#e8484c', '#c4242e', '#f0f6fb', '#d8303a'], nRoses: 34, lisiere: ['#c4d8ea', '#eef6fc'], trace: 'rgba(92,128,172,0.3)', traceClair: 'rgba(255,255,255,0.34)', eclat: '#f4faff', papillons: 0, lucioles: false,
    semer(g, o) {
      const { W, rnd, ds } = o;
      for (let k = 0; k < 44; k++) { const x = rnd() * W, y = rnd() * W, r = (6 + rnd() * 13) * ds; g.fillStyle = 'rgba(98,130,176,0.13)'; g.beginPath(); oval(g, x + r * 0.16, y + r * 0.2, r, r * 0.6); g.fill(); g.fillStyle = 'rgba(255,255,255,0.24)'; g.beginPath(); oval(g, x, y, r * 0.95, r * 0.52); g.fill(); }   // congères
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); for (let k = 0; k < 240; k++) circ(g, rnd() * W, rnd() * W, 0.28 + rnd() * 0.4); g.fill();                                  // paillettes de givre
      g.strokeStyle = 'rgba(86,118,164,0.45)'; g.lineWidth = 0.55 * ds; g.beginPath();                                                                                           // pistes d'oiseaux
      for (let k = 0; k < 7; k++) { let x = rnd() * W, y = rnd() * W, a = rnd() * TAU; for (let j = 0; j < 13; j++) { a += (rnd() - 0.5) * 0.35; x += Math.cos(a) * 6.5 * ds; y += Math.sin(a) * 6.5 * ds; const s = j & 1 ? 1 : -1, px = x - Math.sin(a) * 1.7 * s * ds, py = y + Math.cos(a) * 1.7 * s * ds; for (const u of [-0.6, 0, 0.6, Math.PI]) { g.moveTo(px, py); g.lineTo(px + Math.cos(a + u) * 1.9 * ds, py + Math.sin(a + u) * 1.9 * ds); } } } g.stroke();
      for (let k = 0; k < 12; k++) { const x = rnd() * W, y = rnd() * W; g.save(); g.translate(x, y); g.rotate(rnd() * TAU); g.strokeStyle = 'rgba(110,84,66,0.6)'; g.lineWidth = 0.8 * ds; g.beginPath(); g.moveTo(-5 * ds, 0); g.lineTo(5 * ds, 0); g.moveTo(0, 0); g.lineTo(3 * ds, -2.6 * ds); g.moveTo(-2 * ds, 0); g.lineTo(-4 * ds, 2 * ds); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 0.4 * ds; g.beginPath(); g.moveTo(-5 * ds, -0.4 * ds); g.lineTo(5 * ds, -0.4 * ds); g.stroke(); g.restore(); }   // brindilles enneigées
    },
    // neige posée sur la haie (haut-gauche des boules de buis), guirlande dans ambiance()
    coiffe(g, o) { const { W, B, rnd, bx, by } = o; for (const [c, a, q] of [['rgba(150,180,214,0.8)', 0.5, 1], ['#fafdff', 0, 0.94]]) { g.fillStyle = c; g.beginPath(); for (let s = 1; s < W; s += 4.6) for (let side = 0; side < 4; side++) { const d = 2 + rnd() * (B - 6.4), r = (1.2 + rnd() * 1.8) * q; circ(g, bx(W, s + rnd() * 2, d, side) + a, by(W, s + rnd() * 2, d, side) + a, r); } g.fill(); } },
    neige: alea(74, () => ({ x: H(), v: 14 + H() * 30, ph: H() * TAU, r: 0.7 + H() * 1.7 })),
    ambiance(ctx, t, W, B) {
      ctx.globalAlpha = 1; const COL = ['255,90,80', '255,206,90', '110,220,140', '110,180,255'], CSS = ['#ff6a5a', '#ffd35e', '#7be49a', '#7fbcff'], n = 14, I = W + B * 0.9;   // guirlande lumineuse sur la haie
      for (let side = 0; side < 4; side++) for (let k = 0; k < n; k++) { const u = (k + 0.5) / n * W, d = -B * 0.42 + Math.sin(k * 2.2) * 1.6, x = side === 2 ? d : side === 3 ? I + 0.5 - B * 0.48 : u, y = side === 0 ? d : side === 1 ? I + 0.5 - B * 0.48 : u, q = (k + side) & 3, a = 0.55 + 0.45 * Math.sin(t * 2.4 + k * 1.9 + side); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75 * a; ctx.drawImage(glow(COL[q]), x - 8, y - 8, 16, 16); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; dot(ctx, CSS[q], x, y, 1.5); }
      ctx.fillStyle = '#ffffff'; for (const part of [0, 1]) { ctx.globalAlpha = part ? 0.9 : 0.55; ctx.beginPath(); for (let i = part; i < this.neige.length; i += 2) { const f = this.neige[i], y = (f.ph * 160 + t * f.v) % (W + 10) - 5, x = (f.x * W + Math.sin(t / 1.7 + f.ph) * 12 + t * 7) % (W + 10) - 5; circ(ctx, x, y, f.r * (part ? 1 : 1.4)); } ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.6; ctx.globalAlpha = 0.8; for (let i = 0; i < 9; i++) { const f = this.neige[i]; flocon(ctx, ((f.x + 0.37) * W + Math.sin(t / 2 + f.ph) * 20) % W, (f.ph * 90 + t * 15) % (W + 12) - 6, 2.6 + f.r); }
    },
  };
  const PET = alea(26, () => ({ x: H(), v: 9 + H() * 14, ph: H() * TAU, s: 1.7 + H() * 2 }));
  function petales(ctx, t, W, n, a) { ctx.fillStyle = '#ffb7d0'; ctx.globalAlpha = a; for (let i = 0; i < n; i++) { const p = PET[i], y = (p.ph * 90 + t * p.v) % (W + 12) - 6, x = (p.x * W + Math.sin(t / 1.3 + p.ph) * 14 + t * 4) % (W + 12) - 6; ctx.save(); ctx.translate(x, y); ctx.rotate(t / 0.9 + p.ph); ctx.beginPath(); oval(ctx, 0, 0, p.s, p.s * 0.55); ctx.fill(); ctx.restore(); } }
  const printemps = {
    A1: [112, 184, 92], A2: [126, 198, 104], LI: [184, 232, 140], DA: [76, 148, 72], bande: 'rgba(255,255,220,0.08)', soleil: '255,244,214', vig: '20,50,40', ombre: '26,82,50',
    brins: ['rgba(222,250,170,0.34)', 'rgba(50,124,56,0.24)', 'rgba(188,238,150,0.26)'], touffe: ['rgba(50,126,54,0.4)', 'rgba(226,250,180,0.55)'], grille: 'rgba(40,110,60,0.1)',
    haie: ['#2c5a34', '#4a8a4e', '#6fb266', '#a8da8c', '#1a3c22'], roses: ['#ffb3cf', '#ffd6e6', '#fff4f8', '#ff93bb', '#f4c4ff'], nRoses: 120, lisiere: ['#6fb85c', '#94d47a'], trace: 'rgba(56,120,60,0.18)', traceClair: 'rgba(226,250,180,0.18)', eclat: '#ffc3da', papillons: 3, lucioles: false,
    semer(g, o) {
      const { W, rnd, ds } = o;
      for (let k = 0; k < 5; k++) { const x = rnd() * W, y = rnd() * W, r = (13 + rnd() * 12) * ds; g.fillStyle = 'rgba(70,120,80,0.3)'; g.beginPath(); oval(g, x, y, r * 1.06, r * 0.68); g.fill(); g.fillStyle = 'rgba(150,206,226,0.42)'; g.beginPath(); oval(g, x, y, r, r * 0.6); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); oval(g, x - r * 0.3, y - r * 0.2, r * 0.36, r * 0.08); g.fill(); }   // flaques de giboulée
      for (let k = 0; k < 8; k++) { const cx = rnd() * W, cy = rnd() * W, c = [['#ffd0e2', '#fff2b0'], ['#e6d2ff', '#ffe9a0'], ['#fff9d8', '#ffc94a']][k % 3]; g.globalAlpha = 0.8; for (let j = 0; j < 9; j++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 17 * ds; fleur(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, (0.6 + rnd() * 0.36) * ds, c[0], c[1]); } }   // parterres
      for (let k = 0; k < 30; k++) fleur(g, rnd() * W, rnd() * W, (0.58 + rnd() * 0.3) * ds, k & 1 ? '#fbfdf2' : '#d9e6ff', '#ffd95a');
      g.globalAlpha = 0.6; g.fillStyle = '#ffcfe0'; g.beginPath(); for (let k = 0; k < 190; k++) { const s = (0.7 + rnd() * 0.7) * ds; oval(g, rnd() * W, rnd() * W, 1.2 * s, 0.7 * s); } g.fill(); g.globalAlpha = 1;   // tapis de pétales
    },
    ambiance(ctx, t, W) { petales(ctx, t, W, 26, 0.6); },
  };

  // Sillon des serpents : herbe couchée, feuilles écartées, trace dans la neige. Calque à mi-résolution, effacé peu à peu.
  function creerTraces() {
    let cv = null, g = null, W = 0, S = null, frotte = 0; const X = new Float64Array(16), Y = new Float64Array(16), V = new Uint8Array(16);
    const vider = () => { V.fill(0); if (g) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); } };
    return {
      vider,
      suivre(seat, x, y, C) {                             // appelé pour la QUEUE : le sillon apparaît là où le corps vient de partir
        if (!g || seat > 15) return; const d = V[seat] ? Math.hypot(x - X[seat], y - Y[seat]) : 1e9;
        if (d < 0.6) return; const k = cv.width / W; g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = 'round';
        if (d < C * 2.2) for (const [c, w, o] of [[S.trace, 0.62, 0], [S.traceClair, 0.2, C * 0.27]]) { g.strokeStyle = c; g.lineWidth = C * w; g.beginPath(); g.moveTo(X[seat] + o, Y[seat] + o); g.lineTo(x + o, y + o); g.stroke(); }
        X[seat] = x; Y[seat] = y; V[seat] = 1;
      },
      dessiner(ctx, now, taille, px, saison) {
        const n = Math.max(64, Math.round(px / 2)); if (!cv) cv = document.createElement('canvas'); if (cv.width !== n || W !== taille || S !== saison) { cv.width = cv.height = n; W = taille; S = saison; g = cv.getContext('2d'); V.fill(0); }
        if (now > frotte) { frotte = now + 500; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'source-over'; }
        ctx.drawImage(cv, 0, 0, W, W);
      },
    };
  }
  return { saisons: [ete, automne, hiver, printemps], creerTraces };
}
