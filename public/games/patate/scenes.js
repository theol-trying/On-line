// SCÈNES de la Patate chaude (22/12) : pique-nique, plage, camping de nuit. La scène change à chaque manche (numéro de manche du snapshot :
// la même pour tout le monde, rien à demander au serveur). Purement visuel : même nappe ronde, mêmes piliers, mêmes règles.
// Une scène = { fond, perdu, sol(g, o), nappe(g, o), pilier(g, x, y, r, t), coins(g, o), vie(ctx, t, o), dessus(ctx, t, o) } :
// les quatre premiers sont cuits une fois dans le décor ; vie() (sous les pièces) et dessus() (par-dessus) s'animent, t = 0 si
// « Réduire les effets ». o = { W côté, c centre, Rc rayon de la nappe, R rayon encore en jeu, rnd, pil piliers }.
const TAU = Math.PI * 2;
export const SCENES = [
  { id: 'prairie', nom: 'Pique-nique', i: '🧺' },
  { id: 'plage', nom: 'À la plage', i: '🏖' },
  { id: 'camping', nom: 'Camping de nuit', i: '🏕' },
];

export function creerScenes({ oval, rng, hash2, lumiere }) {
  const rond = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const ova = (g, x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); oval(g, x, y, rx, ry); g.fill(); };
  const tourne = (g, x, y, a, fn) => { g.save(); g.translate(x, y); g.rotate(a); fn(g); g.restore(); };
  const boite = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const trait = (g, c, w, pts) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < pts.length; i += 2) { if (i) g.lineTo(pts[i], pts[i + 1]); else g.moveTo(pts[i], pts[i + 1]); } g.stroke(); };
  const horsNappe = (g, o, m) => { g.beginPath(); g.rect(-30, -30, o.W + 60, o.W + 60); g.arc(o.c, o.c, o.Rc + (m || 0), 0, TAU, true); g.clip('evenodd'); };
  // coins libres : le plus grand rond qui tient entre l'angle du cadre et la nappe
  const coin = o => { const r = (o.c * Math.SQRT2 - o.Rc) / (1 + Math.SQRT2); return { r: r * 0.86, d: r * 1.02 }; };
  // points tirés dehors (jamais sous la nappe)
  function semer(o, n, m, fn) { for (let k = 0; k < n; k++) { const x = o.rnd() * o.W, y = o.rnd() * o.W; if (Math.hypot(x - o.c, y - o.c) > o.Rc + m) fn(x, y, o.rnd()); } }
  // relief commun du tissu : grands plis doux, ombre du bord, lumière du haut-gauche
  function plis(g, o, sombre, clair, n) {
    const { c, Rc, rnd } = o; g.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const a = rnd() * TAU, d = Rc * (0.35 + rnd() * 0.65), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, u = a + (rnd() - 0.5) * 1.1, L = Rc * (0.25 + rnd() * 0.4), b = (rnd() - 0.5) * L * 0.5;
      const x2 = x - Math.cos(u) * L, y2 = y - Math.sin(u) * L, mx = (x + x2) / 2 - Math.sin(u) * b, my = (y + y2) / 2 + Math.cos(u) * b;
      for (const [w, col, s] of [[15, sombre, 0], [7, sombre, 0], [4, clair, -6]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x + s, y + s); g.quadraticCurveTo(mx + s, my + s, x2 + s, y2 + s); g.stroke(); }
    }
  }
  function volume(g, o, bord) {
    const { c, Rc } = o, sh = g.createRadialGradient(c - Rc * 0.2, c - Rc * 0.25, Rc * 0.1, c, c, Rc * 1.04);
    sh.addColorStop(0, 'rgba(255,248,220,0.16)'); sh.addColorStop(0.66, 'rgba(255,248,220,0)'); sh.addColorStop(1, bord); g.fillStyle = sh; g.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);
  }
  // ourlet cousu
  function ourlet(g, o, sombre, vif, fil) {
    const { c, Rc } = o, cercle = (w, col) => { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.arc(c, c, Rc - 3, 0, TAU); g.stroke(); };
    cercle(8, sombre); cercle(5, vif); g.setLineDash([5, 5]); cercle(1.4, fil); g.setLineDash([]);
  }
  function franges(g, o, col, L) { const { c, Rc } = o, n = Math.round(Rc * TAU / 7); g.strokeStyle = col; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); for (let k = 0; k < n; k++) { const a = k * TAU / n, b = a + (hash2(k, 3) - 0.5) * 0.02, q = Rc + L * (0.75 + 0.4 * hash2(k, 1)); g.moveTo(c + Math.cos(a) * (Rc - 2), c + Math.sin(a) * (Rc - 2)); g.lineTo(c + Math.cos(b) * q, c + Math.sin(b) * q); } g.stroke(); }
  const ombreNappe = (g, o, col) => { g.fillStyle = col; g.beginPath(); g.arc(o.c + 6, o.c + 9, o.Rc + 3, 0, TAU); g.fill(); };
  const reflet = (g, x, y, r) => rond(g, x - r * 0.38, y - r * 0.42, r * 0.17, 'rgba(255,255,255,0.65)');

  /* ================= PIQUE-NIQUE ================= */
  function fleur(g, x, y, s, petale, coeur, n) { for (let q = 0; q < n; q++) { const u = q * TAU / n; tourne(g, x + Math.cos(u) * s, y + Math.sin(u) * s, u, h => ova(h, 0, 0, s * 0.72, s * 0.42, petale)); } rond(g, x, y, s * 0.58, coeur); }
  let feuillage = null;
  function ombresDeFeuilles() {                                // ombre d'un arbre : un nuage de feuilles, cuit une fois, qui se balance sur la nappe
    if (feuillage) return feuillage;
    const s = document.createElement('canvas'), n = 420; s.width = s.height = n; const g = s.getContext('2d'), r = rng(77); g.fillStyle = '#16340f';
    for (let k = 0; k < 150; k++) { const a = r() * TAU, d = Math.sqrt(r()) * n * 0.44, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d * 0.8, t = 1 - d / (n * 0.5); tourne(g, x, y, r() * 6, h => { h.globalAlpha = 0.35 + 0.5 * t; h.beginPath(); h.moveTo(-17, 0); h.quadraticCurveTo(0, -11, 17, 0); h.quadraticCurveTo(0, 11, -17, 0); h.fill(); }); }
    return (feuillage = s);
  }
  const prairie = {
    fond: '#2f6b27', perdu: 'rgba(20,50,12,0.6)', cadre: 'rgba(240,199,104,', vig: 'rgba(6,18,4,0.5)',
    sol(g, o) {
      const { W, rnd } = o; g.fillStyle = '#37792c'; g.fillRect(0, 0, W, W);
      for (let k = 0; k < 60; k++) ova(g, rnd() * W, rnd() * W, 40 + rnd() * 70, 26 + rnd() * 40, rnd() < 0.5 ? 'rgba(20,70,16,0.13)' : 'rgba(150,200,80,0.1)');
      g.lineCap = 'round'; for (let k = 0; k < 1500; k++) { const x = rnd() * W, y = rnd() * W, t = rnd(), h = 4 + rnd() * 6; g.strokeStyle = t < 0.4 ? 'rgba(16,58,14,0.5)' : t < 0.8 ? 'rgba(120,184,74,0.45)' : 'rgba(196,224,120,0.4)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 3, y - h * 0.6, x + (rnd() - 0.5) * 7, y - h); g.stroke(); }
      semer(o, 90, 12, (x, y, t) => { if (t < 0.45) fleur(g, x, y, 3, '#fdfdf6', '#f0c030', 7); else if (t < 0.62) { rond(g, x, y, 3.6, '#d8382c'); rond(g, x + 1.6, y - 1, 2.6, '#ea5a44'); rond(g, x + 0.3, y, 1.2, '#2a1410'); } else if (t < 0.8) fleur(g, x, y, 2.2, '#b98be8', '#f6e27a', 5); else for (let q = 0; q < 3; q++) ova(g, x + Math.cos(q * 2.1) * 2.4, y + Math.sin(q * 2.1) * 2.4, 2.2, 1.8, '#58a83e'); });
    },
    nappe(g, o) {
      const { c, Rc } = o, q = Rc / 8.5; ombreNappe(g, o, 'rgba(8,24,6,0.45)');
      g.save(); g.beginPath(); g.arc(c, c, Rc, 0, TAU); g.clip(); g.fillStyle = '#fbf3de'; g.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);
      g.fillStyle = 'rgba(216,72,58,0.52)'; for (let x = c - Rc; x < c + Rc; x += q * 2) g.fillRect(x, c - Rc, q, Rc * 2); for (let y = c - Rc; y < c + Rc; y += q * 2) g.fillRect(c - Rc, y, Rc * 2, q);
      g.strokeStyle = 'rgba(120,40,30,0.07)'; g.lineWidth = 1; g.beginPath(); for (let x = c - Rc; x < c + Rc; x += 3) { g.moveTo(x, c - Rc); g.lineTo(x, c + Rc); } for (let y = c - Rc; y < c + Rc; y += 3) { g.moveTo(c - Rc, y); g.lineTo(c + Rc, y); } g.stroke();
      plis(g, o, 'rgba(70,14,4,0.05)', 'rgba(255,255,255,0.16)', 13); volume(g, o, 'rgba(60,14,0,0.24)');
      for (let k = 0; k < 40; k++) { const a = o.rnd() * TAU, d = Math.sqrt(o.rnd()) * Rc * 0.94; rond(g, c + Math.cos(a) * d, c + Math.sin(a) * d, 0.8 + o.rnd() * 1.1, 'rgba(176,118,52,0.55)'); }   // miettes
      g.restore(); ourlet(g, o, '#8a2a1c', '#d8483a', 'rgba(255,255,255,0.85)');
    },
    pilier(g, x, y, r, t) {
      rond(g, x + r * 0.22, y + r * 0.3, r * 1.04, 'rgba(30,10,0,0.3)');
      if (t === 0) {                                             // bocal de cornichons
        rond(g, x, y, r, '#cfe9ee'); for (let k = 0; k < 5; k++) tourne(g, x + Math.cos(k * 1.26) * r * 0.66, y + Math.sin(k * 1.26) * r * 0.66, k * 1.26 + 1.57, h => { ova(h, 0, 0, r * 0.38, r * 0.2, '#6f9a38'); ova(h, -r * 0.05, -r * 0.05, r * 0.22, r * 0.05, '#a6c76a'); });
        rond(g, x, y, r * 0.5, '#d8483a'); g.strokeStyle = '#8a2a1c'; g.lineWidth = 2.2; g.setLineDash([2.2, 2.2]); g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.stroke(); g.setLineDash([]); rond(g, x, y, r * 0.32, '#e8614f'); reflet(g, x, y, r);
      } else if (t === 1) {                                      // salière
        rond(g, x, y, r, '#aab0b6'); rond(g, x, y, r * 0.86, '#dfe3e6'); rond(g, x - r * 0.06, y - r * 0.08, r * 0.72, '#f6f8f9'); for (let k = 0; k < 7; k++) { const u = k * TAU / 6, d = k === 6 ? 0 : r * 0.36; rond(g, x + Math.cos(u) * d, y + Math.sin(u) * d, r * 0.09, '#6d747a'); } reflet(g, x, y, r);
        for (let k = 0; k < 16; k++) { const a = hash2(k, x) * TAU, d = r * (1.15 + hash2(x, k) * 0.6); rond(g, x + Math.cos(a) * d, y + Math.sin(a) * d, 0.8, 'rgba(255,255,255,0.9)'); }
      } else {                                                   // moutarde
        rond(g, x, y, r, '#a87a10'); rond(g, x, y, r * 0.88, '#efc233'); g.strokeStyle = 'rgba(150,104,8,0.5)'; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < 12; k++) { const u = k * TAU / 12; g.moveTo(x + Math.cos(u) * r * 0.56, y + Math.sin(u) * r * 0.56); g.lineTo(x + Math.cos(u) * r * 0.84, y + Math.sin(u) * r * 0.84); } g.stroke(); rond(g, x, y, r * 0.42, '#c99a1a'); rond(g, x, y, r * 0.2, '#fff3a0'); reflet(g, x, y, r);
      }
    },
    coins(g, o) {
      const { W } = o, { r, d } = coin(o), e = W - d;
      // panier d'osier : couvercle à deux battants, anse, baguette et bouteille qui dépassent
      tourne(g, d, d, -0.5, h => {
        h.fillStyle = 'rgba(0,0,0,0.32)'; boite(h, -r * 0.86 + 5, -r * 0.6 + 8, r * 1.72, r * 1.2, 12); h.fill();
        for (const [x0, y0, L] of [[-r * 0.35, -r * 0.34, r * 1.5]]) { h.fillStyle = '#c98b46'; boite(h, x0, y0 - 7, L, 15, 7); h.fill(); h.fillStyle = '#e7b878'; boite(h, x0 + 3, y0 - 6, L - 8, 6, 3); h.fill(); h.strokeStyle = '#a36a2c'; h.lineWidth = 1.6; for (let k = 1; k < 7; k++) { h.beginPath(); h.moveTo(x0 + L * k / 7 - 3, y0 - 6); h.lineTo(x0 + L * k / 7 + 4, y0 + 6); h.stroke(); } }
        h.fillStyle = '#9c6a32'; boite(h, -r * 0.86, -r * 0.6, r * 1.72, r * 1.2, 12); h.fill(); h.save(); h.clip();
        for (let i = -9; i < 10; i++) for (let j = -7; j < 8; j++) { h.fillStyle = (i + j) & 1 ? '#c4935a' : '#ad7a40'; h.fillRect(i * r * 0.1 - 0.5, j * r * 0.1 - 0.5, r * 0.088, r * 0.088); }
        h.fillStyle = 'rgba(60,30,6,0.18)'; h.fillRect(-r, r * 0.3, r * 2, r); h.restore();
        h.strokeStyle = '#6f4820'; h.lineWidth = 3; boite(h, -r * 0.86, -r * 0.6, r * 1.72, r * 1.2, 12); h.stroke(); trait(h, '#6f4820', 3, [0, -r * 0.6, 0, r * 0.6]);
        h.fillStyle = '#fbf3de'; boite(h, r * 0.12, -r * 0.5, r * 0.62, r * 0.72, 4); h.fill(); h.fillStyle = 'rgba(58,120,190,0.5)'; for (let k = 0; k < 3; k++) { h.fillRect(r * (0.16 + k * 0.2), -r * 0.5, r * 0.1, r * 0.72); h.fillRect(r * 0.12, -r * (0.46 - k * 0.22), r * 0.62, r * 0.1); }
        h.strokeStyle = '#5a3816'; h.lineWidth = 7; h.lineCap = 'round'; h.beginPath(); h.moveTo(0, -r * 0.72); h.quadraticCurveTo(-r * 0.2, 0, 0, r * 0.72); h.stroke(); h.strokeStyle = '#b98348'; h.lineWidth = 3.4; h.stroke();
      });
      // assiette de sandwichs (haut droit)
      rond(g, e + 4, d + 7, r * 0.82, 'rgba(0,0,0,0.3)'); rond(g, e, d, r * 0.82, '#e9edf2'); rond(g, e, d, r * 0.62, '#fbfcfd'); g.strokeStyle = '#5a90d0'; g.lineWidth = 2.4; g.beginPath(); g.arc(e, d, r * 0.74, 0, TAU); g.stroke();
      for (const [a, k] of [[0.3, 0], [2.4, 1], [4.4, 2]]) tourne(g, e + Math.cos(a) * r * 0.26, d + Math.sin(a) * r * 0.26, a, h => { const s = r * 0.34, tri = (dx, dy) => { h.beginPath(); h.moveTo(-s + dx, -s * 0.7 + dy); h.lineTo(s + dx, dy); h.lineTo(-s + dx, s * 0.7 + dy); h.closePath(); }; h.lineJoin = 'round'; tri(3, 5); h.fillStyle = 'rgba(0,0,0,0.2)'; h.fill(); tri(1, 3); h.fillStyle = ['#7bb648', '#e2503c', '#f2c53d'][k]; h.fill(); h.lineWidth = 3; h.strokeStyle = h.fillStyle; h.stroke(); tri(0, 0); h.fillStyle = '#f3d9a4'; h.fill(); h.strokeStyle = '#b97f3c'; h.lineWidth = 2.4; h.stroke(); });
      // pichet de citronnade et deux verres (bas droit)
      rond(g, e + 5, e + 8, r * 0.62, 'rgba(0,0,0,0.3)'); g.strokeStyle = '#d6e8ea'; g.lineWidth = 7; g.beginPath(); g.arc(e + r * 0.58, e, r * 0.24, -1.4, 1.4); g.stroke(); rond(g, e, e, r * 0.6, '#dff0f0'); rond(g, e, e, r * 0.5, '#f4e25a'); rond(g, e - r * 0.06, e - r * 0.06, r * 0.36, '#fbee86');
      for (const [x, y] of [[-0.16, -0.1], [0.16, 0.14]]) { rond(g, e + r * x, e + r * y, r * 0.17, '#f0d33a'); g.strokeStyle = '#fff8c8'; g.lineWidth = 1.2; g.beginPath(); g.arc(e + r * x, e + r * y, r * 0.13, 0, TAU); for (let k = 0; k < 6; k++) { const u = k * TAU / 6; g.moveTo(e + r * x, e + r * y); g.lineTo(e + r * x + Math.cos(u) * r * 0.13, e + r * y + Math.sin(u) * r * 0.13); } g.stroke(); }
      for (const [x, y] of [[-0.78, 0.5], [0.4, -0.84]]) { rond(g, e + r * x + 2, e + r * y + 4, r * 0.2, 'rgba(0,0,0,0.25)'); rond(g, e + r * x, e + r * y, r * 0.2, '#e6f2f2'); rond(g, e + r * x, e + r * y, r * 0.15, '#f6e66a'); }
      // pastèque entamée (bas gauche)
      tourne(g, d, e, -0.35, h => { h.fillStyle = 'rgba(0,0,0,0.3)'; h.beginPath(); h.arc(4, 7, r * 0.8, 0, Math.PI); h.closePath(); h.fill(); for (const [q, col] of [[0.8, '#246e30'], [0.74, '#dff0c4'], [0.66, '#e94b52']]) { h.fillStyle = col; h.beginPath(); h.arc(0, 0, r * q, 0, Math.PI); h.closePath(); h.fill(); } h.fillStyle = '#2c1210'; for (let k = 0; k < 9; k++) { const a = 0.35 + (k % 5) * 0.62, q = k < 5 ? 0.5 : 0.28; tourne(h, Math.cos(a) * r * q, Math.sin(a) * r * q, a, m => ova(m, 0, 0, 3, 1.7, '#2c1210')); } h.fillStyle = 'rgba(255,255,255,0.22)'; h.fillRect(-r * 0.62, 0, r * 1.24, 3); });
      tourne(g, d - r * 0.1, e - r * 0.5, 0.6, h => { h.fillStyle = 'rgba(0,0,0,0.25)'; h.beginPath(); h.moveTo(-r * 0.3 + 3, 5); h.lineTo(r * 0.3 + 3, 5); h.lineTo(3, -r * 0.4 + 5); h.fill(); h.fillStyle = '#e94b52'; h.beginPath(); h.moveTo(-r * 0.3, 0); h.lineTo(r * 0.3, 0); h.lineTo(0, -r * 0.42); h.fill(); h.fillStyle = '#246e30'; h.fillRect(-r * 0.32, 0, r * 0.64, 5); });
    },
    vie(ctx, t, o) {
      const { c, Rc } = o;
      // colonne de fourmis qui fait le tour de la nappe en portant des miettes
      for (let k = 0; k < 16; k++) {
        const a = t / 26000 * TAU + k * 0.062 + (k > 9 ? 2.9 : 0), d = Rc + 13 + Math.sin(a * 23 + k) * 2.2, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, pas = Math.sin(t / 55 + k * 2) * 0.35;
        tourne(ctx, x, y, a + Math.PI / 2, h => { h.strokeStyle = '#1d0f0a'; h.lineWidth = 0.9; h.beginPath(); for (const s of [-1, 1]) for (let j = -1; j < 2; j++) { h.moveTo(j * 1.6, 0); h.lineTo(j * 2.4 + pas * s * 2, s * 3.6); } h.stroke(); ova(h, -3, 0, 2.4, 1.7, '#2b1610'); rond(h, 0, 0, 1.3, '#2b1610'); rond(h, 2.5, 0, 1.5, '#2b1610'); if (k % 3 === 0) { h.fillStyle = k % 2 ? '#f3d9a4' : '#8fc25a'; h.fillRect(1.5, -2, 4.4, 4); } });
      }
    },
    dessus(ctx, t, o) {
      const { W } = o, s = ombresDeFeuilles(), bal = Math.sin(t / 2300) * 0.03;
      ctx.save(); ctx.globalAlpha *= 0.15; for (const [x, y, z, a] of [[0.12, 0.2, 0.62, 0], [0.86, 0.78, 0.56, 2]]) { ctx.save(); ctx.translate(W * x + Math.sin(t / 1700 + a) * 6, W * y); ctx.rotate(a + bal); ctx.drawImage(s, -W * z / 2, -W * z / 2, W * z, W * z); ctx.restore(); } ctx.restore();
      for (let k = 0; k < 3; k++) {                                        // papillons
        const u = t / (5200 + k * 900) + k * 2.1, x = W * (0.5 + 0.47 * Math.sin(u) * Math.cos(u * 0.37 + k)), y = W * (0.5 + 0.46 * Math.cos(u * 0.83 + k * 1.7)), b = Math.abs(Math.sin(t / 70 + k)) * 0.8 + 0.2, col = ['#f6d04a', '#f3f3ff', '#ff9a56'][k];
        ova(ctx, x + 7, y + 11, 5 * b, 3.4, 'rgba(20,40,10,0.22)'); tourne(ctx, x, y, u * 1.7, h => { for (const s2 of [-1, 1]) { ova(h, 2, s2 * 3.6 * b, 3.6, 3.6 * b, col); ova(h, -2.6, s2 * 2.8 * b, 2.6, 2.7 * b, col); } h.fillStyle = '#33231a'; h.fillRect(-4, -0.7, 9, 1.4); });
      }
    },
  };

  /* ================= PLAGE ================= */
  function etoile(g, x, y, r, a, c) { tourne(g, x, y, a, h => { h.fillStyle = c; h.strokeStyle = c; h.lineWidth = r * 0.42; h.lineJoin = 'round'; h.beginPath(); for (let k = 0; k < 10; k++) { const u = k * Math.PI / 5, q = k % 2 ? r * 0.36 : r * 0.86; h.lineTo(Math.cos(u) * q, Math.sin(u) * q); } h.closePath(); h.fill(); h.stroke(); for (let k = 0; k < 5; k++) { const u = k * TAU / 5; for (let j = 1; j < 4; j++) rond(h, Math.cos(u) * r * j * 0.24, Math.sin(u) * r * j * 0.24, r * 0.06, 'rgba(255,240,210,0.75)'); } }); }
  const rive = (o, x, q) => o.W * 0.215 + Math.sin(x / 37 + 1) * 7 + Math.sin(x / 91) * 11 + (q || 0);   // ligne d'eau
  function parasol(g, x, y, r, c1, c2) {
    rond(g, x + r * 0.2, y + r * 0.26, r, 'rgba(60,36,10,0.32)');
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + 0.2; g.fillStyle = k & 1 ? c1 : c2; g.beginPath(); g.moveTo(x, y); const x1 = x + Math.cos(a) * r, y1 = y + Math.sin(a) * r, a2 = a + TAU / 8; g.lineTo(x1, y1); g.quadraticCurveTo(x + Math.cos(a + TAU / 16) * r * 0.97, y + Math.sin(a + TAU / 16) * r * 0.97, x + Math.cos(a2) * r, y + Math.sin(a2) * r); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,' + (0.03 + 0.11 * Math.max(0, Math.cos(a - 0.6))).toFixed(3) + ')'; g.fill(); }
    g.strokeStyle = 'rgba(90,40,20,0.28)'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + 0.2; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); rond(g, x, y, r * 0.09, '#fff'); rond(g, x, y, r * 0.05, '#c9a05a');
  }
  const plage = {
    fond: '#e3c78f', perdu: 'rgba(214,178,116,0.72)', cadre: 'rgba(255,255,255,', vig: 'rgba(90,52,12,0.34)',
    sol(g, o) {
      const { W, rnd } = o; const s = g.createLinearGradient(0, 0, 0, W); s.addColorStop(0, '#e9d3a0'); s.addColorStop(1, '#dcbb80'); g.fillStyle = s; g.fillRect(0, 0, W, W);
      g.lineCap = 'round'; for (let k = 0; k < 90; k++) { const y = W * 0.25 + k * W * 0.0088, x = rnd() * W, L = 50 + rnd() * 120; g.strokeStyle = k & 1 ? 'rgba(160,116,56,0.16)' : 'rgba(255,248,220,0.3)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L * 0.25, y - 5, x + L * 0.5, y); g.quadraticCurveTo(x + L * 0.75, y + 5, x + L, y); g.stroke(); }
      for (let k = 0; k < 2600; k++) { g.fillStyle = rnd() < 0.5 ? 'rgba(130,92,44,0.32)' : 'rgba(255,250,228,0.5)'; g.fillRect(rnd() * W, rnd() * W, 1.1, 1.1); }
      const eau = (q, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, rive(o, x, q)); g.lineTo(W, 0); g.closePath(); g.fill(); };
      eau(17, 'rgba(150,108,54,0.36)'); eau(3, '#bfe9e2'); const m = g.createLinearGradient(0, 0, 0, W * 0.22); m.addColorStop(0, '#1583a8'); m.addColorStop(0.7, '#3dbcc4'); m.addColorStop(1, '#8fe0d6'); eau(-7, m);
      g.strokeStyle = 'rgba(230,255,250,0.35)'; g.lineWidth = 1.6; for (let k = 0; k < 60; k++) { const x = rnd() * W, y = rnd() * W * 0.17; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 3.4, x + 12, y); g.quadraticCurveTo(x + 18, y + 3, x + 24, y); g.stroke(); }
      semer(o, 60, 14, (x, y, t) => { if (y < W * 0.27) return; if (t < 0.2) etoile(g, x, y, 7, t * 30, '#ec7a52'); else if (t < 0.55) tourne(g, x, y, t * 40, h => { h.fillStyle = '#fff1e2'; h.beginPath(); h.moveTo(0, 4); h.arc(0, 0, 5, 0.4, Math.PI - 0.4, true); h.closePath(); h.fill(); h.strokeStyle = 'rgba(206,128,104,0.8)'; h.lineWidth = 0.9; h.beginPath(); for (let q = -2; q < 3; q++) { h.moveTo(0, 4); h.lineTo(q * 2, -4); } h.stroke(); }); else rond(g, x, y, 1.6 + t, 'rgba(120,96,70,0.55)'); });
    },
    nappe(g, o) {
      const { c, Rc } = o; ombreNappe(g, o, 'rgba(96,60,16,0.42)'); franges(g, o, '#fff6e2', 9);
      g.save(); g.beginPath(); g.arc(c, c, Rc, 0, TAU); g.clip(); g.fillStyle = '#fff4dc'; g.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);
      const n = 24; for (let k = 0; k < n; k += 2) { g.fillStyle = 'rgba(255,190,120,0.62)'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, Rc, k * TAU / n, (k + 1) * TAU / n); g.closePath(); g.fill(); }
      const bande = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); };
      bande(Rc * 0.9, Rc * 0.09, '#2fa8b0'); bande(Rc * 0.9, Rc * 0.05, '#7fd3d2'); bande(Rc * 0.6, Rc * 0.035, '#ef7d5a'); bande(Rc * 0.3, Rc * 0.05, '#2fa8b0');
      for (const [r, m, s, col] of [[0.9, 40, 0.026, '#fff4dc'], [0.67, 24, 0.03, '#ef7d5a'], [0.375, 14, 0.028, '#2fa8b0']]) for (let k = 0; k < m; k++) { const a = k * TAU / m; tourne(g, c + Math.cos(a) * Rc * r, c + Math.sin(a) * Rc * r, a, h => { h.fillStyle = col; const q = Rc * s; h.beginPath(); h.moveTo(q, 0); h.lineTo(0, q * 0.8); h.lineTo(-q, 0); h.lineTo(0, -q * 0.8); h.closePath(); h.fill(); }); }
      for (let k = 0; k < 10; k++) { const a = k * TAU / 10; tourne(g, c, c, a, h => ova(h, Rc * 0.14, 0, Rc * 0.1, Rc * 0.03, k & 1 ? '#ef7d5a' : '#2fa8b0')); } rond(g, c, c, Rc * 0.045, '#ffd873');
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);                    // éponge délavée : les pions ressortent
      g.strokeStyle = 'rgba(150,96,40,0.055)'; g.lineWidth = 1.2; g.beginPath(); for (let y = c - Rc; y < c + Rc; y += 3.4) { g.moveTo(c - Rc, y); g.lineTo(c + Rc, y); } g.stroke();
      plis(g, o, 'rgba(120,64,14,0.05)', 'rgba(255,255,255,0.22)', 12); volume(g, o, 'rgba(110,58,10,0.22)');
      for (let k = 0; k < 7; k++) { const a = o.rnd() * TAU, x = c + Math.cos(a) * Rc * 0.95, y = c + Math.sin(a) * Rc * 0.95; for (let j = 0; j < 34; j++) rond(g, x + (o.rnd() - 0.5) * 60, y + (o.rnd() - 0.5) * 46, 0.7 + o.rnd(), 'rgba(196,152,86,0.6)'); }   // sable sur la serviette
      g.restore(); g.strokeStyle = '#2a8c96'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, Rc - 1.5, 0, TAU); g.stroke();
    },
    pilier(g, x, y, r, t) {
      rond(g, x + r * 0.24, y + r * 0.32, r * 1.04, 'rgba(90,54,14,0.32)');
      if (t === 0) {                                             // ballon de plage
        rond(g, x, y, r, '#fdfdfd'); const cols = ['#e8483c', '#fdfdfd', '#2f8fd8', '#fdfdfd', '#f7c52e', '#fdfdfd']; g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); for (let k = 0; k < 6; k++) { g.fillStyle = cols[k]; g.beginPath(); g.moveTo(x - r * 0.2, y - r * 0.24); g.arc(x, y, r * 1.6, k * TAU / 6 + 0.3, (k + 1) * TAU / 6 + 0.3); g.closePath(); g.fill(); } const v = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.2, x, y, r); v.addColorStop(0, 'rgba(255,255,255,0.35)'); v.addColorStop(1, 'rgba(40,20,40,0.3)'); g.fillStyle = v; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); rond(g, x - r * 0.2, y - r * 0.24, r * 0.15, '#fff'); reflet(g, x, y, r);
      } else if (t === 1) {                                      // seau de sable et pelle
        rond(g, x, y, r, '#1f6fae'); rond(g, x, y, r * 0.84, '#e2c284'); for (let k = 0; k < 22; k++) rond(g, x + (hash2(k, x) - 0.5) * r * 1.2, y + (hash2(y, k) - 0.5) * r * 1.2, 0.9, k & 1 ? '#c39d58' : '#f6e2b4'); tourne(g, x, y, 0.7, h => { h.fillStyle = '#e8483c'; h.fillRect(-r * 0.09, -r * 0.1, r * 0.18, r * 1.1); boite(h, -r * 0.27, -r * 0.62, r * 0.54, r * 0.6, r * 0.18); h.fill(); h.fillStyle = 'rgba(255,255,255,0.3)'; h.fillRect(-r * 0.2, -r * 0.54, r * 0.1, r * 0.4); }); g.strokeStyle = '#7fc0ea'; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y, r * 0.92, 3.3, 4.9); g.stroke();
      } else {                                                   // noix de coco à la paille
        rond(g, x, y, r, '#5b3a1e'); g.strokeStyle = 'rgba(160,112,64,0.7)'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < 30; k++) { const u = k * TAU / 30; g.moveTo(x + Math.cos(u) * r * 0.8, y + Math.sin(u) * r * 0.8); g.lineTo(x + Math.cos(u + 0.1) * r, y + Math.sin(u + 0.1) * r); } g.stroke(); rond(g, x, y, r * 0.74, '#fdfaf0'); rond(g, x, y, r * 0.56, '#dceee4'); tourne(g, x + r * 0.1, y - r * 0.1, -0.7, h => { h.fillStyle = '#e8483c'; h.fillRect(0, -2.4, r * 1.2, 4.8); h.fillStyle = '#fff'; for (let k = 0; k < 4; k++) h.fillRect(r * (0.12 + k * 0.28), -2.4, r * 0.12, 4.8); }); fleur(g, x - r * 0.42, y + r * 0.42, r * 0.2, '#ff7fae', '#ffe06a', 5);
      }
    },
    coins(g, o) {
      const { W } = o, { r, d } = coin(o), e = W - d;
      parasol(g, d * 0.94, e + d * 0.06, r * 1.02, '#e8483c', '#fff8ea');
      // glacière ouverte et tongs (bas droit)
      tourne(g, e, e, -0.6, h => { h.fillStyle = 'rgba(80,46,10,0.32)'; boite(h, -r * 0.62 + 5, -r * 0.46 + 8, r * 1.24, r * 0.92, 9); h.fill(); h.fillStyle = '#1c78b8'; boite(h, -r * 0.62, -r * 0.46, r * 1.24, r * 0.92, 9); h.fill(); h.fillStyle = '#eaf6fb'; boite(h, -r * 0.54, -r * 0.38, r * 1.08, r * 0.76, 6); h.fill(); h.fillStyle = '#b8e0f0'; for (let k = 0; k < 15; k++) { h.save(); h.translate(-r * 0.42 + (k % 5) * r * 0.21, -r * 0.24 + ((k / 5) | 0) * r * 0.24); h.rotate(k * 1.3); h.fillRect(-r * 0.08, -r * 0.08, r * 0.16, r * 0.16); h.restore(); } for (const [x, y, c1, c2] of [[-0.3, -0.1, '#e8483c', '#ffb9a8'], [0.06, 0.12, '#f7b32e', '#fff0b8'], [0.34, -0.12, '#3aa655', '#c4f0c8']]) { rond(h, r * x, r * y, r * 0.14, c1); rond(h, r * x, r * y, r * 0.09, c2); } });
      for (const s of [-1, 1]) tourne(g, e - r * 0.52 + s * 9, e - r * 0.86 - s * 2, 0.3 + s * 0.12, h => { ova(h, 3, 5, 6.4, 14, 'rgba(80,46,10,0.28)'); ova(h, 0, 0, 6.4, 14, '#ff6f91'); ova(h, 0, 0, 4.6, 11.6, '#ffc1d0'); h.strokeStyle = '#8a2548'; h.lineWidth = 1.8; h.beginPath(); h.moveTo(-5, 1); h.lineTo(0, -7); h.lineTo(5, 1); h.stroke(); });
      // château de sable (haut droit, au bord de l'eau)
      const cx = e + d * 0.1, cy = d + r * 0.66; g.fillStyle = 'rgba(110,70,20,0.3)'; boite(g, cx - r * 0.42 + 4, cy - r * 0.36 + 6, r * 0.84, r * 0.72, 6); g.fill(); g.fillStyle = '#d3ab66'; boite(g, cx - r * 0.42, cy - r * 0.36, r * 0.84, r * 0.72, 5); g.fill(); g.fillStyle = '#e4c284'; boite(g, cx - r * 0.3, cy - r * 0.24, r * 0.6, r * 0.48, 4); g.fill(); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + sx * r * 0.4, y = cy + sy * r * 0.34; rond(g, x, y, r * 0.19, '#c89c56'); rond(g, x, y, r * 0.13, '#ecd096'); } g.fillStyle = '#e8483c'; g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx + 14, cy - 8); g.lineTo(cx, cy - 3); g.fill(); g.fillStyle = '#7a5a30'; g.fillRect(cx - 1, cy - 14, 2, 16);
    },
    vie(ctx, t, o) {
      const { W, c, Rc } = o;
      ctx.save(); horsNappe(ctx, o, 9); const v = Math.sin(t / 1500) * 5;
      for (const [q, w, col] of [[v + 4, 5, 'rgba(255,255,255,0.85)'], [v - 5, 2, 'rgba(255,255,255,0.45)'], [Math.sin(t / 1900 + 1) * 6 - 24, 2.4, 'rgba(255,255,255,0.35)']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = 'round'; for (const [a, b] of [[0, W * 0.34], [W * 0.66, W]]) { ctx.beginPath(); for (let x = a - 8; x <= b + 8; x += 8) ctx.lineTo(x, rive(o, x, q) + Math.sin(x / 11 + t / 600) * 1.4); ctx.stroke(); } }
      const bx = W * 0.082, by = W * 0.08 + Math.sin(t / 900) * 3; tourne(ctx, bx, by, Math.sin(t / 1300) * 0.12, h => { ova(h, 4, 7, 30, 28, 'rgba(6,60,84,0.22)'); h.lineWidth = 13; h.strokeStyle = '#fff'; h.beginPath(); h.arc(0, 0, 21, 0, TAU); h.stroke(); h.strokeStyle = '#e8483c'; for (let k = 0; k < 4; k++) { h.beginPath(); h.arc(0, 0, 21, k * TAU / 4 + 0.35, k * TAU / 4 + 1.1); h.stroke(); } h.strokeStyle = 'rgba(255,255,255,0.45)'; h.lineWidth = 2.4; h.beginPath(); h.arc(0, 0, 24, 3.5, 4.8); h.stroke(); });
      ctx.restore();
      const u = Math.sin(t / 5200) * 0.62 + Math.PI / 2, dir = Math.cos(t / 5200) > 0 ? 1 : -1, d = Rc + 17, x = c + Math.cos(u) * d, y = c + Math.sin(u) * d, p = Math.sin(t / 70);   // crabe qui longe la serviette
      tourne(ctx, x, y, u + Math.PI / 2, h => { ova(h, 2, 4, 11, 7, 'rgba(90,54,14,0.3)'); h.strokeStyle = '#c23a24'; h.lineWidth = 1.9; h.lineCap = 'round'; h.beginPath(); for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { h.moveTo(s * 6, j * 2.6 - 2); h.lineTo(s * (12 + (j % 2 ? p : -p)), j * 4 - 2); } h.moveTo(-6, -4); h.lineTo(-10, -9); h.moveTo(6, -4); h.lineTo(10, -9); h.stroke(); ova(h, 0, 0, 8.4, 6, '#e8553a'); ova(h, 0, -1.4, 5.6, 3, '#ff8a66'); rond(h, -10.5, -10, 3, '#e8553a'); rond(h, 10.5, -10, 3, '#e8553a'); for (const s of [-1, 1]) { rond(h, s * 2.6, -6, 1.9, '#fff'); rond(h, s * 2.6 + dir * 0.6, -6.3, 0.9, '#1a1010'); } });
    },
    dessus(ctx, t, o) {
      const { W } = o, k = (t / 14000) % 1; if (k < 0.45) { const u = k / 0.45, x = -60 + u * (W + 120), y = W * (0.75 - 0.5 * u), b = 0.7 + 0.3 * Math.sin(t / 260); ctx.save(); ctx.globalAlpha *= 0.14; tourne(ctx, x, y, -0.55, h => { h.fillStyle = '#2a1a08'; h.beginPath(); h.moveTo(16, 0); h.quadraticCurveTo(4, -6, -2, -44 * b); h.quadraticCurveTo(-10, -20, -12, -4); h.lineTo(-24, 0); h.lineTo(-12, 4); h.quadraticCurveTo(-10, 20, -2, 44 * b); h.quadraticCurveTo(4, 6, 16, 0); h.fill(); }); ctx.restore(); }   // ombre d'une mouette
    },
  };

  /* ================= CAMPING DE NUIT ================= */
  const camping = {
    fond: '#1c2a24', perdu: 'rgba(10,20,18,0.72)', cadre: 'rgba(255,190,110,', vig: 'rgba(2,6,16,0.62)', nuit: true,
    sol(g, o) {
      const { W, rnd } = o; g.fillStyle = '#24382d'; g.fillRect(0, 0, W, W);
      for (let k = 0; k < 70; k++) ova(g, rnd() * W, rnd() * W, 34 + rnd() * 70, 22 + rnd() * 40, rnd() < 0.55 ? 'rgba(10,22,22,0.2)' : 'rgba(74,110,74,0.14)');
      g.lineCap = 'round'; for (let k = 0; k < 1300; k++) { const x = rnd() * W, y = rnd() * W, a = rnd() * TAU, L = 4 + rnd() * 6, t = rnd(); g.strokeStyle = t < 0.45 ? 'rgba(8,18,18,0.5)' : t < 0.8 ? 'rgba(104,142,96,0.3)' : 'rgba(176,122,66,0.34)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
      semer(o, 46, 14, (x, y, t) => { if (t < 0.3) { rond(g, x + 1.5, y + 2, 4.4, 'rgba(0,0,0,0.3)'); rond(g, x, y, 4.2, '#c9493a'); for (let q = 0; q < 4; q++) rond(g, x + Math.cos(q * 1.7) * 2.2, y + Math.sin(q * 1.7) * 2.2, 0.8, '#f6ead8'); } else if (t < 0.6) tourne(g, x, y, t * 40, h => { ova(h, 1, 1.6, 5.6, 3.4, 'rgba(0,0,0,0.3)'); ova(h, 0, 0, 5.4, 3.2, '#6b4526'); h.strokeStyle = 'rgba(200,150,96,0.6)'; h.lineWidth = 0.8; h.beginPath(); for (let q = -2; q < 3; q++) { h.moveTo(q * 2, -2.6); h.lineTo(q * 2 + 1, 2.6); } h.stroke(); }); else { rond(g, x, y, 3 + t * 3, '#3d4a4c'); rond(g, x - 1, y - 1.2, 2 + t * 1.6, '#5a6a6c'); } });
    },
    nappe(g, o) {
      const { c, Rc } = o; ombreNappe(g, o, 'rgba(0,4,8,0.55)'); franges(g, o, '#c9b48c', 8);
      g.save(); g.beginPath(); g.arc(c, c, Rc, 0, TAU); g.clip(); g.fillStyle = '#4b5a78'; g.fillRect(c - Rc, c - Rc, Rc * 2, Rc * 2);
      const p = Rc / 3.5; for (let i = -4; i < 5; i++) { const x = c + i * p; for (const [d, w, col] of [[0, 0.42, 'rgba(38,46,70,0.62)'], [0.5, 0.05, 'rgba(236,214,164,0.55)'], [0.42, 0.018, 'rgba(236,214,164,0.4)'], [0.58, 0.018, 'rgba(236,214,164,0.4)'], [-0.21, 0.035, 'rgba(214,86,62,0.6)'], [0.21, 0.035, 'rgba(214,86,62,0.6)']]) { g.fillStyle = col; g.fillRect(x + d * p - w * p / 2, c - Rc, w * p, Rc * 2); g.fillRect(c - Rc, c + (i + d) * p - w * p / 2, Rc * 2, w * p); } }   // tartan
      g.strokeStyle = 'rgba(255,255,255,0.045)'; g.lineWidth = 1; g.beginPath(); for (let k = -Rc * 2; k < Rc * 2; k += 4) { g.moveTo(c + k, c - Rc); g.lineTo(c + k + Rc * 2, c + Rc); } g.stroke();
      plis(g, o, 'rgba(6,8,24,0.09)', 'rgba(200,216,255,0.07)', 12); volume(g, o, 'rgba(4,6,22,0.42)'); g.restore(); ourlet(g, o, '#2a3350', '#8a4a3c', 'rgba(240,220,176,0.7)');
    },
    pilier(g, x, y, r, t) {
      rond(g, x + r * 0.2, y + r * 0.28, r * 1.04, 'rgba(0,2,10,0.42)');
      if (t === 0) {                                             // lanterne allumée
        rond(g, x, y, r, '#2f6b52'); rond(g, x, y, r * 0.84, '#163a2c'); const v = g.createRadialGradient(x, y, 1, x, y, r * 0.72); v.addColorStop(0, '#fffbe0'); v.addColorStop(0.45, '#ffd873'); v.addColorStop(1, '#e08a2c'); g.fillStyle = v; g.beginPath(); g.arc(x, y, r * 0.7, 0, TAU); g.fill(); g.strokeStyle = '#1d4a38'; g.lineWidth = 2.6; g.beginPath(); for (let k = 0; k < 4; k++) { const u = k * TAU / 4 + 0.4; g.moveTo(x + Math.cos(u) * r * 0.2, y + Math.sin(u) * r * 0.2); g.lineTo(x + Math.cos(u) * r * 0.86, y + Math.sin(u) * r * 0.86); } g.stroke(); rond(g, x, y, r * 0.22, '#3f8a6a'); g.strokeStyle = '#b8c4cc'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.96, -0.6, 1.4); g.stroke();
      } else if (t === 1) {                                      // chocolat chaud et guimauves
        g.strokeStyle = '#d8dee4'; g.lineWidth = r * 0.22; g.beginPath(); g.arc(x + r * 0.98, y, r * 0.34, -1.6, 1.6); g.stroke(); rond(g, x, y, r, '#e6ebef'); g.strokeStyle = '#3a78c0'; g.lineWidth = 2.4; g.beginPath(); g.arc(x, y, r * 0.93, 0, TAU); g.stroke(); rond(g, x, y, r * 0.8, '#5e351c'); rond(g, x - r * 0.1, y - r * 0.12, r * 0.6, '#744425'); for (const [a, q, c2] of [[0.4, 0.34, '#fff6ee'], [2.3, 0.36, '#ffd3dc'], [4.2, 0.3, '#fff6ee']]) tourne(g, x + Math.cos(a) * r * q, y + Math.sin(a) * r * q, a, h => { h.fillStyle = c2; boite(h, -r * 0.17, -r * 0.17, r * 0.34, r * 0.34, r * 0.1); h.fill(); });
      } else {                                                   // souche
        rond(g, x, y, r, '#4a2f1b'); g.strokeStyle = '#33200f'; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 18; k++) { const u = k * TAU / 18; g.moveTo(x + Math.cos(u) * r * 0.82, y + Math.sin(u) * r * 0.82); g.lineTo(x + Math.cos(u) * r, y + Math.sin(u) * r); } g.stroke(); rond(g, x, y, r * 0.8, '#c89a62'); g.strokeStyle = 'rgba(122,78,36,0.65)'; g.lineWidth = 1.3; for (const q of [0.66, 0.5, 0.34, 0.18]) { g.beginPath(); oval(g, x + r * 0.04, y - r * 0.03, r * q, r * q * 0.94); g.stroke(); } trait(g, 'rgba(90,54,22,0.7)', 1.6, [x, y, x + r * 0.7, y - r * 0.24]);
      }
    },
    coins(g, o) {
      const { W } = o, { r, d } = coin(o), e = W - d;
      // tente vue du dessus (haut gauche)
      tourne(g, d, d, -Math.PI / 4, h => {
        const L = r * 0.94, H = r * 0.78; h.fillStyle = 'rgba(0,2,10,0.45)'; h.fillRect(-L + 7, -H + 10, L * 2, H * 2);
        h.fillStyle = '#e2843a'; h.fillRect(-L, -H, L * 2, H); h.fillStyle = '#b85c22'; h.fillRect(-L, 0, L * 2, H);
        h.fillStyle = 'rgba(255,220,160,0.22)'; h.fillRect(-L, -H * 0.28, L * 2, H * 0.28); h.strokeStyle = 'rgba(90,36,8,0.4)'; h.lineWidth = 1.4; h.beginPath(); for (const q of [-0.5, 0, 0.5]) { h.moveTo(L * q, -H); h.lineTo(L * q, H); } h.stroke();
        h.fillStyle = '#ffd98a'; h.beginPath(); h.moveTo(L, -H * 0.5); h.lineTo(L * 0.66, 0); h.lineTo(L, H * 0.5); h.closePath(); h.fill(); h.strokeStyle = '#7d3c12'; h.lineWidth = 2; h.stroke(); trait(h, '#ffe6bc', 3, [-L, 0, L * 0.66, 0]);
        h.strokeStyle = 'rgba(230,220,196,0.6)'; h.lineWidth = 1.2; h.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { h.moveTo(sx * L, sy * H); h.lineTo(sx * L * 1.16, sy * H * 1.2); } h.stroke();
      });
      // foyer : cercle de pierres et bûches (bas droit ; les flammes sont dans vie())
      rond(g, e, e, r * 0.8, 'rgba(20,12,8,0.55)'); for (let k = 0; k < 11; k++) { const u = k * TAU / 11, x = e + Math.cos(u) * r * 0.66, y = e + Math.sin(u) * r * 0.66, q = r * (0.17 + 0.05 * hash2(k, 5)); rond(g, x + 2, y + 3, q, 'rgba(0,0,0,0.4)'); rond(g, x, y, q, '#667074'); rond(g, x - q * 0.2, y - q * 0.25, q * 0.6, '#8d989c'); }
      rond(g, e, e, r * 0.46, '#1a0f0a'); for (const a of [0.3, 1.35, 2.4]) tourne(g, e, e, a, h => { h.fillStyle = '#4a2c16'; boite(h, -r * 0.42, -r * 0.08, r * 0.84, r * 0.16, 5); h.fill(); h.fillStyle = '#7d4e28'; h.fillRect(-r * 0.36, -r * 0.06, r * 0.72, r * 0.05); });
      // sac à dos et duvet (haut droit)
      tourne(g, e, d, 0.5, h => { h.fillStyle = 'rgba(0,2,10,0.42)'; boite(h, -r * 0.44 + 5, -r * 0.56 + 8, r * 0.88, r * 1.1, 14); h.fill(); h.fillStyle = '#a83a3a'; boite(h, -r * 0.44, -r * 0.56, r * 0.88, r * 1.1, 14); h.fill(); h.fillStyle = '#c95450'; boite(h, -r * 0.36, -r * 0.5, r * 0.72, r * 0.5, 10); h.fill(); h.fillStyle = '#7e2a2c'; boite(h, -r * 0.3, r * 0.1, r * 0.6, r * 0.36, 6); h.fill(); h.fillStyle = '#e8c878'; h.fillRect(-r * 0.05, -r * 0.08, r * 0.1, r * 0.16); h.fillStyle = '#4f7fb8'; boite(h, -r * 0.6, -r * 0.84, r * 1.2, r * 0.3, 9); h.fill(); h.fillStyle = '#77a4d6'; h.fillRect(-r * 0.54, -r * 0.8, r * 1.08, r * 0.08); h.fillStyle = '#2f4c70'; h.fillRect(-r * 0.32, -r * 0.84, r * 0.08, r * 0.3); h.fillRect(r * 0.24, -r * 0.84, r * 0.08, r * 0.3); });
      // rondins en bancs et guitare (bas gauche)
      tourne(g, d, e, 0.75, h => {
        for (const y of [-r * 0.56, r * 0.6]) { h.fillStyle = 'rgba(0,2,10,0.42)'; boite(h, -r * 0.7 + 4, y - r * 0.14 + 7, r * 1.4, r * 0.28, 8); h.fill(); h.fillStyle = '#5a3a20'; boite(h, -r * 0.7, y - r * 0.14, r * 1.4, r * 0.28, 8); h.fill(); h.fillStyle = '#7d5430'; h.fillRect(-r * 0.62, y - r * 0.1, r * 1.24, r * 0.07); ova(h, r * 0.66, y, r * 0.06, r * 0.13, '#c89a62'); }
        ova(h, -r * 0.24 + 3, 5, r * 0.26, r * 0.24, 'rgba(0,2,10,0.4)'); ova(h, -r * 0.26, 0, r * 0.26, r * 0.25, '#c67a34'); ova(h, r * 0.02, 0, r * 0.19, r * 0.19, '#c67a34'); ova(h, -r * 0.24, 0, r * 0.2, r * 0.19, '#dc9448'); rond(h, -r * 0.08, 0, r * 0.075, '#33190a'); h.fillStyle = '#4a2a14'; h.fillRect(r * 0.1, -r * 0.045, r * 0.62, r * 0.09); h.fillRect(-r * 0.4, -r * 0.05, r * 0.05, r * 0.1); boite(h, r * 0.7, -r * 0.075, r * 0.15, r * 0.15, 3); h.fill(); h.strokeStyle = 'rgba(255,240,210,0.7)'; h.lineWidth = 0.7; h.beginPath(); for (const q of [-0.02, 0, 0.02]) { h.moveTo(-r * 0.38, r * q); h.lineTo(r * 0.72, r * q); } h.stroke();
      });
    },
    vie(ctx, t, o) {
      const { W, pil } = o, { r, d } = coin(o), e = W - d, v = 0.5 + 0.12 * Math.sin(t / 90) + 0.08 * Math.sin(t / 37);
      lumiere(ctx, e, e, r * 4.6, '#ff8a36', v * 0.62);
      for (let i = 0; i < pil.length; i++) if (i % 3 === 0) lumiere(ctx, pil[i][0], pil[i][1], pil[i][2] * 6.4, '#ffc56a', 0.36 + 0.03 * Math.sin(t / 300 + i));
      lumiere(ctx, d + r * 0.62, d + r * 0.62, r * 1.5, '#ffb85a', 0.3);
      for (const [n, q, col] of [[7, 0.36, '#e8501e'], [6, 0.26, '#ff9a2e'], [5, 0.15, '#ffe07a']]) { ctx.fillStyle = col; ctx.beginPath(); for (let k = 0; k <= n * 2; k++) { const a = k * TAU / (n * 2), z = r * q * (k % 2 ? 0.6 : 1 + 0.28 * Math.sin(t / 80 + k * 2.3 + q * 20)); ctx.lineTo(e + Math.cos(a) * z, e + Math.sin(a) * z); } ctx.closePath(); ctx.fill(); }
      if (t) for (let k = 0; k < 7; k++) { const u = ((t / 1900 + k / 7) % 1), x = e + Math.sin(t / 400 + k * 2) * 10 * u - u * 26, y = e - u * r * 1.3; ctx.globalAlpha = (1 - u) * 0.9; ctx.fillStyle = k & 1 ? '#ffd873' : '#ff8a36'; ctx.fillRect(x, y, 2.2, 2.2); } ctx.globalAlpha = 1;
    },
    dessus(ctx, t, o) {
      const { W } = o; for (let k = 0; k < 16; k++) { const u = t / (6200 + k * 310) + k * 1.9, x = W * (0.5 + 0.49 * Math.sin(u + k)), y = W * (0.5 + 0.49 * Math.cos(u * 0.77 + k * 2.3)), a = Math.max(0, Math.sin(t / 640 + k * 1.7)); if (a > 0.05) { lumiere(ctx, x, y, 15, '#d8ff7a', 0.55 * a); ctx.fillStyle = 'rgba(246,255,196,' + a.toFixed(2) + ')'; ctx.fillRect(x - 1, y - 1, 2, 2); } }   // lucioles
    },
  };
  return [prairie, plage, camping];
}
