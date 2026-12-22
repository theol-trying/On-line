// THÈMES de Bomberman (22/12) : chaque façon de générer la carte a son décor. Symétrique = Confiserie (dessinée dans client.js),
// Aléatoire = Île au trésor, 4 coins = Manoir hanté. Purement visuel : mêmes cases, mêmes règles.
// Lecture commune aux trois : le bloc DUR est froid et massif, la caisse CASSABLE est chaude (rose, bois, citrouille), le sol reste
// assez clair pour les bombes noires. Repère des vignettes : 40 × 40 par case ; OL / LW = couleur et largeur du cerne.
const TAU = Math.PI * 2;
export const CARTES = [
  { id: 'bonbon', nom: 'Confiserie', i: '🍬' },
  { id: 'ile', nom: 'Île au trésor', i: '🏝' },
  { id: 'manoir', nom: 'Manoir hanté', i: '🎃' },
];

export function creerThemes({ rr, oval, rng, hash2 }) {
  const rond = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const cerne = (g, OL, LW, x, y, w, h, r) => { g.strokeStyle = OL; g.lineWidth = LW; g.beginPath(); rr(g, x, y, w, h, r); g.stroke(); };
  const plein = (g, c, x, y, w, h, r) => { g.fillStyle = c; g.beginPath(); rr(g, x, y, w, h, r); g.fill(); };

  /* ================= ÎLE AU TRÉSOR ================= */
  function etoileDeMer(g, x, y, r, a, c) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); for (let k = 0; k < 10; k++) { const u = k * Math.PI / 5, q = k % 2 ? r * 0.42 : r; g.lineTo(Math.cos(u) * q, Math.sin(u) * q); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * 0.35; g.strokeStyle = c; g.stroke(); g.fill();
    g.fillStyle = 'rgba(255,240,210,0.6)'; for (let k = 0; k < 5; k++) { const u = k * TAU / 5; g.fillRect(Math.cos(u) * r * 0.5 - 0.4, Math.sin(u) * r * 0.5 - 0.4, 0.9, 0.9); } g.restore();
  }
  const ile = {
    bg: '#1a6f8a', ombre: 'rgba(84,52,18,0.36)', bordPlat: true, poussiere: '226,200,150', eclatsDur: ['#8d979f', '#6d7780', '#b3bcc2'],
    eclats: [['#a5652e', '#d8a35c', '#6b3d18', '#c7ccd2'], ['#8a4d22', '#f2c53d', '#c98b3c', '#ffe48a'], ['#c08a4a', '#e5c078', '#7d5226', '#e9dcb8']],
    sol(g, { GW, GH, CELL, ARENA, contraste, rnd }) {
      g.fillStyle = '#e2c88f'; g.fillRect(0, 0, ARENA, ARENA);
      for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
        const x = gx * CELL, y = gy * CELL; g.fillStyle = ((gx + gy) & 1) ? '#e4cb94' : '#d9bc80'; g.fillRect(x, y, CELL, CELL);
        g.strokeStyle = 'rgba(150,112,58,0.16)'; g.lineWidth = 1.1; g.beginPath(); for (let k = 0; k < 3; k++) { const yy = y + 8 + k * 12 + rnd() * 4, d = rnd() * 6; g.moveTo(x + 4 + d, yy); g.quadraticCurveTo(x + 14, yy - 3, x + 22, yy); g.quadraticCurveTo(x + 29, yy + 3, x + 36 - d, yy); } g.stroke();   // rides du vent
        g.fillStyle = 'rgba(255,246,216,0.4)'; for (let k = 0; k < 5; k++) g.fillRect(x + rnd() * 39, y + rnd() * 39, 1, 1); g.fillStyle = 'rgba(120,84,40,0.35)'; for (let k = 0; k < 5; k++) g.fillRect(x + rnd() * 39, y + rnd() * 39, 1, 1);
        if (contraste) continue; const q = rnd();
        if (q < 0.055) etoileDeMer(g, x + 12 + rnd() * 16, y + 12 + rnd() * 16, 4.6, rnd() * 6, '#e8795a');
        else if (q < 0.13) { const cx = x + 10 + rnd() * 20, cy = y + 10 + rnd() * 20; g.save(); g.translate(cx, cy); g.rotate(rnd() * 6); g.fillStyle = '#fbeedd'; g.beginPath(); g.moveTo(0, 3.4); g.arc(0, 0, 4, 0.5, Math.PI - 0.5, true); g.closePath(); g.fill(); g.strokeStyle = 'rgba(200,130,110,0.7)'; g.lineWidth = 0.7; g.beginPath(); for (const a of [-2.4, -1.57, -0.75]) { g.moveTo(0, 3); g.lineTo(Math.cos(a) * 3.8, Math.sin(a) * 3.8); } g.stroke(); g.restore(); }   // coquillage
        else if (q < 0.17) { g.strokeStyle = 'rgba(110,142,70,0.6)'; g.lineWidth = 1.2; g.lineCap = 'round'; g.beginPath(); const cx = x + 20, cy = y + 24; for (const a of [-2.2, -1.8, -1.4, -1]) { g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9); } g.stroke(); }   // touffe d'oyats
      }
    },
    bord: [(g, OL, LW, r) => {                                                                              // la mer autour de l'île
      const b = g.createLinearGradient(0, 0, 40, 40); b.addColorStop(0, '#2b9db8'); b.addColorStop(1, '#1f87a6'); g.fillStyle = b; g.fillRect(0, 0, 40, 40);
      g.strokeStyle = 'rgba(190,240,248,0.4)'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath(); for (let k = 0; k < 5; k++) { const x = 4 + r() * 24, y = 5 + k * 7.4; g.moveTo(x, y); g.quadraticCurveTo(x + 3, y - 2.6, x + 6, y); g.quadraticCurveTo(x + 9, y + 2, x + 11, y - 0.6); } g.stroke();
      g.fillStyle = 'rgba(8,60,86,0.22)'; for (let k = 0; k < 3; k++) { g.beginPath(); oval(g, 6 + r() * 28, 6 + r() * 28, 5, 2.4); g.fill(); }
    }],
    // écume et sable mouillé là où la mer touche l'île
    finition(g, { ARENA, CELL, rnd }) {
      const a = CELL, b = ARENA - CELL, L = b - a;
      g.strokeStyle = 'rgba(120,84,40,0.32)'; g.lineWidth = 5; g.strokeRect(a + 2.5, a + 2.5, L - 5, L - 5);
      const vague = (d, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); for (let s = 0; s < 4; s++) { const n = Math.round(L / 9); for (let k = 0; k <= n; k++) { const u = a + L * k / n, o = (k === 0 || k === n) ? 0 : (rnd() - 0.5) * 3.4, p = [[u, a - d + o], [b + d + o, u], [a + b - u, b + d + o], [a - d + o, a + b - u]][s]; if (s === 0 && k === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } } g.closePath(); g.stroke(); };
      vague(1.5, 'rgba(255,255,255,0.9)', 3); vague(6.5, 'rgba(220,246,250,0.42)', 1.6);
    },
    dur(g, OL, LW) {                                                                                        // rocher : gris froid, mousse et patelles
      plein(g, '#474f58', 2, 4, 36, 34, 9); const t = g.createLinearGradient(0, 2, 0, 33); t.addColorStop(0, '#a4aeb6'); t.addColorStop(1, '#737e88'); g.fillStyle = t; g.beginPath(); rr(g, 2, 2, 36, 31, 9); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.moveTo(7, 12); g.lineTo(15, 5); g.lineTo(27, 5); g.lineTo(21, 13); g.lineTo(11, 17); g.closePath(); g.fill();
      g.fillStyle = 'rgba(40,48,58,0.26)'; g.beginPath(); g.moveTo(21, 13); g.lineTo(27, 5); g.lineTo(36, 11); g.lineTo(35, 27); g.lineTo(25, 24); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(35,42,50,0.5)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(11, 17); g.lineTo(14, 25); g.lineTo(9, 32); g.moveTo(14, 25); g.lineTo(25, 24); g.stroke();
      g.fillStyle = '#6f9a4c'; for (const [x, y, rx, ry] of [[9, 30, 6, 2.6], [17, 32, 5, 1.8], [33, 29, 3.4, 2.4]]) { g.beginPath(); oval(g, x, y, rx, ry); g.fill(); }
      rond(g, 30, 17, 2, '#d8dee2'); rond(g, 30, 17, 0.9, '#59636d'); rond(g, 26.5, 20, 1.5, '#d8dee2'); cerne(g, OL, LW, 2, 2, 36, 36, 9);
    },
    boites: [(g, OL, LW) => {                                                                               // tonneau
      g.fillStyle = '#6b3d18'; g.beginPath(); g.moveTo(8, 5); g.quadraticCurveTo(3, 21, 8, 37); g.lineTo(32, 37); g.quadraticCurveTo(37, 21, 32, 5); g.closePath(); g.fill();
      g.save(); g.clip(); const t = g.createLinearGradient(4, 0, 36, 0); t.addColorStop(0, '#8f5426'); t.addColorStop(0.35, '#d1924c'); t.addColorStop(1, '#8a4f22'); g.fillStyle = t; g.fillRect(2, 5, 36, 32); g.strokeStyle = 'rgba(70,36,12,0.55)'; g.lineWidth = 1; g.beginPath(); for (const x of [11.5, 17, 23, 28.5]) { g.moveTo(x, 5); g.quadraticCurveTo(x + (x - 20) * 0.28, 21, x, 37); } g.stroke();
      for (const y of [11, 28]) { g.fillStyle = '#5b636c'; g.fillRect(2, y, 36, 4.2); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(2, y, 36, 1); } g.restore();
      g.fillStyle = '#b8783a'; g.beginPath(); oval(g, 20, 6.4, 12, 3.2); g.fill(); g.strokeStyle = OL; g.lineWidth = LW; g.stroke(); g.beginPath(); g.moveTo(8, 6); g.quadraticCurveTo(3, 21, 8, 37); g.lineTo(32, 37); g.quadraticCurveTo(37, 21, 32, 6); g.stroke();
    }, (g, OL, LW) => {                                                                                     // coffre au trésor
      plein(g, '#5c2f12', 4, 7, 32, 30, 4); plein(g, '#96551f', 4, 17, 32, 16, 2); g.fillStyle = '#b86d2c'; g.beginPath(); g.moveTo(4, 19); g.lineTo(4, 13); g.quadraticCurveTo(5, 5, 13, 5); g.lineTo(27, 5); g.quadraticCurveTo(35, 5, 36, 13); g.lineTo(36, 19); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,220,150,0.3)'; g.fillRect(9, 6.6, 22, 1.6); g.fillStyle = '#e8b83a'; for (const x of [8, 28.4]) g.fillRect(x, 5.4, 3.6, 30.6); g.fillRect(4, 17, 32, 3); g.fillStyle = 'rgba(255,250,210,0.6)'; g.fillRect(4, 17, 32, 0.9);
      plein(g, '#ffd95a', 16, 15, 8, 9.4, 1.8); g.strokeStyle = OL; g.lineWidth = 1; g.stroke(); rond(g, 20, 18.6, 1.3, '#3a1c08'); g.fillStyle = '#3a1c08'; g.fillRect(19.4, 18.6, 1.2, 3.4);
      g.strokeStyle = OL; g.lineWidth = LW; g.beginPath(); g.moveTo(4, 36); g.lineTo(4, 13); g.quadraticCurveTo(5, 5, 13, 5); g.lineTo(27, 5); g.quadraticCurveTo(35, 5, 36, 13); g.lineTo(36, 36.6); g.lineTo(4, 36.6); g.closePath(); g.stroke();
    }, (g, OL, LW) => {                                                                                     // caisse échouée, cordée
      plein(g, '#7d5226', 4, 6, 32, 31, 3); plein(g, '#cf9a56', 4, 4, 32, 29, 3); g.fillStyle = '#b57f40'; g.fillRect(8.5, 8.5, 23, 20); g.strokeStyle = 'rgba(80,46,16,0.55)'; g.lineWidth = 1.1; g.beginPath(); for (const x of [14, 20, 26]) { g.moveTo(x, 8.5); g.lineTo(x, 28.5); } g.stroke();
      g.strokeStyle = '#6e4620'; g.lineWidth = 1; g.strokeRect(8.5, 8.5, 23, 20); g.strokeStyle = '#efe2bd'; g.lineWidth = 3; g.beginPath(); g.moveTo(4.5, 14); g.lineTo(35.5, 23); g.stroke(); g.strokeStyle = 'rgba(120,90,50,0.8)'; g.lineWidth = 0.8; g.setLineDash([1.6, 2]); g.stroke(); g.setLineDash([]);
      for (const [x, y] of [[6.3, 6.3], [33.7, 6.3], [6.3, 30.7], [33.7, 30.7]]) rond(g, x, y, 1.1, '#5a3412'); cerne(g, OL, LW, 4, 4, 32, 33, 3);
    }],
    ambiance(ctx, now, { ARENA, CELL }) {
      const t = now / 1000, c = ARENA / 2, m = CELL * 0.5, L = ARENA - CELL;
      const tour = u => { const s = ((u % 4) + 4) % 4, k = s | 0, f = (s - k) * L; return [[m + f, m, 0], [m + L, m + f, Math.PI / 2], [m + L - f, m + L, Math.PI], [m, m + L - f, -Math.PI / 2]][k]; };
      ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(235,252,255,0.75)'; ctx.lineWidth = 1.3; ctx.beginPath();                    // vaguelettes qui avancent
      for (let k = 0; k < 28; k++) { const cyc = t / 2.6 + k * 0.377, n = Math.floor(cyc), f = cyc - n; if (f > 0.6) continue; const p = tour(hash2(k, n) * 4), w = 6 * Math.sin(f / 0.6 * Math.PI); ctx.moveTo(p[0] - w, p[1] + (k % 3 - 1) * 9); ctx.quadraticCurveTo(p[0], p[1] + (k % 3 - 1) * 9 - 3, p[0] + w, p[1] + (k % 3 - 1) * 9); } ctx.stroke();
      { const p = tour(t * 0.045); ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2] + Math.sin(t * 1.3) * 0.07);              // petit voilier qui fait le tour
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-11, -3); ctx.lineTo(-21, -7); ctx.moveTo(-11, 3); ctx.lineTo(-21, 7); ctx.stroke();
        ctx.fillStyle = '#7c4420'; ctx.beginPath(); ctx.moveTo(-10, -5); ctx.quadraticCurveTo(6, -7, 13, 0); ctx.quadraticCurveTo(6, 7, -10, 5); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#c98b4c'; ctx.beginPath(); oval(ctx, -1, 0, 7.5, 3); ctx.fill();
        ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = 'rgba(90,50,20,0.6)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(2, -10); ctx.quadraticCurveTo(8, 0, 2, 10); ctx.quadraticCurveTo(-0.5, 0, 2, -10); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e0503a'; ctx.fillRect(2, -2.2, 2.6, 4.4); ctx.restore(); }
      { const p = tour(t * 0.07 + 2.1); ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(p[2]); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-5, -1.5); ctx.lineTo(-13, -5); ctx.moveTo(-5, 1.5); ctx.lineTo(-13, 5); ctx.stroke(); ctx.fillStyle = '#4b5a68'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.quadraticCurveTo(-1, -5.5, -6, -4); ctx.quadraticCurveTo(-2.5, 0, -6, 2); ctx.closePath(); ctx.fill(); ctx.restore(); }   // aileron
      for (let k = 0; k < 2; k++) { const d = ARENA * 1.5, f = (t * (26 + k * 9) + k * 400) % (d * 1.6); if (f > d) continue; const x = -40 + f, y = c * (0.5 + k * 0.9) + f * (k ? -0.28 : 0.3), b = 0.55 + 0.45 * Math.abs(Math.sin(t * 5 + k)); ctx.strokeStyle = 'rgba(70,44,16,0.22)'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x - 13, y - 5 * b); ctx.quadraticCurveTo(x - 5, y - 7 * b, x, y); ctx.quadraticCurveTo(x + 5, y - 7 * b, x + 13, y - 5 * b); ctx.stroke(); }   // ombres de mouettes
    },
  };

  /* ================= MANOIR HANTÉ ================= */
  function citrouille(g, OL, LW, visage) {
    g.fillStyle = '#8f3f0c'; g.beginPath(); oval(g, 20, 24, 17, 13.4); g.fill();
    for (const [x, rx, c] of [[9.5, 6.8, '#d96a1c'], [30.5, 6.8, '#c95c14'], [14.5, 7.4, '#ee8226'], [25.5, 7.4, '#e2741e'], [20, 7, '#ff9836']]) { g.fillStyle = c; g.beginPath(); oval(g, x, 21.5, rx, 12.6); g.fill(); }
    g.fillStyle = 'rgba(255,236,190,0.4)'; g.beginPath(); oval(g, 14, 13.5, 3.6, 1.7); g.fill();
    g.fillStyle = '#5f7a34'; g.strokeStyle = OL; g.lineWidth = 1; g.beginPath(); g.moveTo(17.6, 10); g.quadraticCurveTo(18, 5, 15.5, 3.4); g.lineTo(20.5, 2.6); g.quadraticCurveTo(22.6, 6, 22.4, 10); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3a1404'; const F = g; F.beginPath();
    if (visage === 0) { F.moveTo(9.5, 20.5); F.lineTo(13.5, 14.5); F.lineTo(17, 20.5); F.closePath(); F.moveTo(23, 20.5); F.lineTo(26.5, 14.5); F.lineTo(30.5, 20.5); F.closePath(); F.moveTo(8.5, 24.5); F.lineTo(13, 26); F.lineTo(15, 24.6); F.lineTo(18, 26.6); F.lineTo(22, 26.6); F.lineTo(25, 24.6); F.lineTo(27, 26); F.lineTo(31.5, 24.5); F.quadraticCurveTo(27, 32.5, 20, 32.5); F.quadraticCurveTo(13, 32.5, 8.5, 24.5); }
    else if (visage === 1) { F.moveTo(16.8, 18); F.arc(13.6, 18, 3.2, 0, TAU); F.moveTo(29.6, 18); F.arc(26.4, 18, 3.2, 0, TAU); F.moveTo(24.4, 28); F.arc(20, 28, 4.4, 0, TAU); }
    else { F.moveTo(9, 15.5); F.lineTo(17, 18.5); F.lineTo(11, 21); F.closePath(); F.moveTo(31, 15.5); F.lineTo(23, 18.5); F.lineTo(29, 21); F.closePath(); F.moveTo(9, 26); F.quadraticCurveTo(20, 33, 31, 24); F.quadraticCurveTo(28, 34, 19, 33); F.quadraticCurveTo(12, 32, 9, 26); }
    F.fill(); g.save(); g.clip(); const l = g.createRadialGradient(20, 26, 1, 20, 24, 15); l.addColorStop(0, '#fff2a0'); l.addColorStop(0.5, '#ffb62e'); l.addColorStop(1, '#c9560e'); g.fillStyle = l; g.fillRect(4, 10, 32, 26); g.restore();   // bougie à l'intérieur
    g.strokeStyle = 'rgba(58,20,4,0.7)'; g.lineWidth = 0.8; g.stroke(); g.strokeStyle = OL; g.lineWidth = LW; g.beginPath(); oval(g, 20, 22.6, 17, 14.4); g.stroke();
  }
  const brique = (g, OL, LW, bougie) => {
    plein(g, '#221b36', 1, 2, 38, 37, 4); plein(g, '#4b4168', 1, 1, 38, 33, 4); g.save(); g.beginPath(); rr(g, 1, 1, 38, 33, 4); g.clip();
    for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) { const x = 2 + k * 14 + (r % 2) * 7, y = 2 + r * 8.2; g.fillStyle = ['#5a4f7b', '#52476f', '#635786', '#4d4269'][(r * 3 + k * 5 + 8) % 4]; g.fillRect(x, y, 12.8, 7); g.fillStyle = 'rgba(220,208,255,0.16)'; g.fillRect(x, y, 12.8, 1.1); } g.restore();
    if (bougie) { g.fillStyle = '#1b142b'; g.beginPath(); rr(g, 12, 10, 16, 20, 7); g.fill(); g.fillStyle = '#efe6d0'; g.fillRect(17.4, 19, 5.2, 9.4); g.fillStyle = '#d6c8a4'; g.fillRect(17.4, 19, 1.6, 9.4); g.fillStyle = '#7a6a92'; g.fillRect(14, 28, 12, 2); }
    cerne(g, OL, LW, 1, 1, 38, 38, 4);
  };
  const manoir = {
    bg: '#2a2440', ombre: 'rgba(24,14,44,0.42)', poussiere: '190,180,214', eclatsDur: ['#77718f', '#575170', '#9a94b2'],
    eclats: [['#ff9836', '#d96a1c', '#ffd23a', '#5f7a34'], ['#ff9836', '#c95c14', '#fff2a0', '#5f7a34'], ['#ffb24a', '#d96a1c', '#8f3f0c', '#ffd23a']],
    lueurs: [],
    sol(g, { GW, GH, CELL, ARENA, contraste, rnd }) {
      g.fillStyle = '#7c7598'; g.fillRect(0, 0, ARENA, ARENA);
      for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
        const x = gx * CELL, y = gy * CELL; g.fillStyle = ((gx + gy) & 1) ? '#9791b3' : '#857ea3'; g.fillRect(x, y, CELL, CELL);
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, y, CELL, 1.4); g.fillRect(x, y, 1.4, CELL); g.fillStyle = 'rgba(30,18,60,0.26)'; g.fillRect(x, y + CELL - 1.6, CELL, 1.6); g.fillRect(x + CELL - 1.6, y, 1.6, CELL);
        g.fillStyle = 'rgba(60,46,96,0.07)'; g.beginPath(); oval(g, x + 8 + rnd() * 24, y + 8 + rnd() * 24, 7 + rnd() * 7, 4 + rnd() * 4); g.fill();
        if (contraste) continue; const q = rnd();
        if (q < 0.13) { g.strokeStyle = 'rgba(46,34,78,0.5)'; g.lineWidth = 1; g.beginPath(); let px = x + 6 + rnd() * 10, py = y + 3; g.moveTo(px, py); for (let k = 0; k < 4; k++) { px += 2 + rnd() * 6; py += 5 + rnd() * 5; g.lineTo(px, py); } g.stroke(); }                              // dalle fêlée
        else if (q < 0.27) { for (let k = 0; k < 2; k++) { g.save(); g.translate(x + 7 + rnd() * 26, y + 7 + rnd() * 26); g.rotate(rnd() * 6); g.fillStyle = rnd() < 0.5 ? 'rgba(206,110,44,0.75)' : 'rgba(170,74,48,0.7)'; g.beginPath(); g.moveTo(-3.6, 0); g.quadraticCurveTo(0, -3, 3.6, 0); g.quadraticCurveTo(0, 3, -3.6, 0); g.fill(); g.strokeStyle = 'rgba(80,30,16,0.7)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-4.8, 0); g.lineTo(3, 0); g.stroke(); g.restore(); } }   // feuilles mortes
        else if (q < 0.32) { g.strokeStyle = 'rgba(240,236,255,0.42)'; g.lineWidth = 0.7; g.beginPath(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 6; g.moveTo(x + 1.5, y + 1.5); g.lineTo(x + 1.5 + Math.cos(a) * 17, y + 1.5 + Math.sin(a) * 17); } for (const r of [6, 10.5, 15]) for (let k = 0; k < 3; k++) { const a = k * Math.PI / 6, b = a + Math.PI / 6, m = (a + b) / 2; g.moveTo(x + 1.5 + Math.cos(a) * r, y + 1.5 + Math.sin(a) * r); g.quadraticCurveTo(x + 1.5 + Math.cos(m) * r * 0.82, y + 1.5 + Math.sin(m) * r * 0.82, x + 1.5 + Math.cos(b) * r, y + 1.5 + Math.sin(b) * r); } g.stroke(); }   // toile d'araignée
      }
    },
    bord: [(g, OL, LW) => brique(g, OL, LW, false), (g, OL, LW) => brique(g, OL, LW, true)],
    dur(g, OL, LW) {                                                                                        // stèle de pierre froide, crâne gravé
      plein(g, '#2c2744', 2, 4, 36, 34, 5); const t = g.createLinearGradient(0, 2, 0, 33); t.addColorStop(0, '#807a9a'); t.addColorStop(1, '#565071'); g.fillStyle = t; g.beginPath(); rr(g, 2, 2, 36, 31, 5); g.fill();
      g.strokeStyle = 'rgba(28,20,52,0.55)'; g.lineWidth = 1.4; g.beginPath(); rr(g, 6, 5.6, 28, 24, 4); g.stroke(); g.strokeStyle = 'rgba(230,224,255,0.28)'; g.lineWidth = 0.9; g.beginPath(); rr(g, 6.8, 6.6, 28, 24, 4); g.stroke();
      g.fillStyle = '#2b2547'; g.beginPath(); g.arc(20, 15.6, 7, 0, TAU); g.fill(); g.fillRect(16, 19, 8, 6.4); g.fillStyle = '#a49ebd'; g.beginPath(); g.arc(17.2, 15.8, 2, 0, TAU); g.arc(22.8, 15.8, 2, 0, TAU); g.fill(); g.fillRect(19.5, 19, 1, 2); g.fillRect(18, 22, 1.1, 3.4); g.fillRect(20.9, 22, 1.1, 3.4);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); oval(g, 11, 4.6, 6.5, 1.2); g.fill(); g.fillStyle = 'rgba(90,122,70,0.8)'; g.beginPath(); oval(g, 7, 32, 4.6, 1.7); g.fill(); g.beginPath(); oval(g, 33, 31.4, 4, 1.9); g.fill(); cerne(g, OL, LW, 2, 2, 36, 36, 5);
    },
    boites: [0, 1, 2].map(v => (g, OL, LW) => citrouille(g, OL, LW, v)),
    ambiance(ctx, now, { ARENA, CELL, GW, GH, lumiere, nuit, brume }) {
      const t = now / 1000;
      ctx.save(); for (let k = 0; k < 6; k++) { const s = ARENA * (0.34 + 0.05 * (k % 3)), x = ((k * 0.29 * ARENA + t * (6 + k * 1.7)) % (ARENA + s * 2)) - s, y = ARENA * ((k * 0.37 + 0.1) % 1); ctx.globalAlpha = 0.15; ctx.drawImage(brume, x - s, y - s * 0.5, s * 2, s); } ctx.restore();                   // brume au ras du sol
      for (const [gx, gy] of this.bougies(GW, GH)) {                                                         // bougies dans les niches du mur
        const x = (gx + 0.5) * CELL, y = (gy + 0.5) * CELL - CELL * 0.08, v = 0.85 + 0.15 * Math.sin(now / 70 + gx * 3 + gy * 5) + 0.06 * Math.sin(now / 31 + gx);
        lumiere(ctx, x, y, CELL * 1.7 * v, '#ffb04a', 0.34 + 0.22 * nuit); ctx.fillStyle = '#ffd36e'; ctx.beginPath(); ctx.moveTo(x, y - 6.5 * v); ctx.quadraticCurveTo(x + 3, y - 1, x, y + 1); ctx.quadraticCurveTo(x - 3, y - 1, x, y - 6.5 * v); ctx.fill(); ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(x, y - 1, 1.2, 0, TAU); ctx.fill();
      }
      for (let k = 0; k < 3; k++) {                                                                          // chauves-souris et leur ombre
        const d = ARENA + 120, cyc = (t * (34 + k * 8) + k * 520) % (d * 2.4); if (cyc > d) continue; const s = k % 2 ? -1 : 1, x = s > 0 ? cyc - 60 : ARENA + 60 - cyc, y = ARENA * (0.2 + 0.28 * k) + Math.sin(t * 1.7 + k * 2) * 26, b = Math.sin(t * 13 + k);
        for (const o of [1, 0]) { ctx.fillStyle = o ? 'rgba(24,14,44,0.2)' : '#2b2142'; ctx.save(); ctx.translate(x + o * 9, y + o * 15); ctx.scale(1, 0.6 + 0.4 * b); ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(5, -7, 12, -4); ctx.quadraticCurveTo(9, -1, 9, 3); ctx.quadraticCurveTo(5, 0, 3, 3); ctx.lineTo(0, 4); ctx.lineTo(-3, 3); ctx.quadraticCurveTo(-5, 0, -9, 3); ctx.quadraticCurveTo(-9, -1, -12, -4); ctx.quadraticCurveTo(-5, -7, 0, -2); ctx.fill(); ctx.restore(); }
      }
    },
    bougies(GW, GH) { const k = GW + 'x' + GH; if (this.cleB !== k) { this.cleB = k; const l = [], p = Math.floor(GW / 2), q = Math.floor(GW / 4); for (const x of [q, p, GW - 1 - q]) l.push([x, 0], [x, GH - 1]); for (const y of [q, p, GH - 1 - q]) l.push([0, y], [GW - 1, y]); this.lB = l; } return this.lB; },
  };
  // variante du mur d'enceinte pour une case (niche à bougie du manoir)
  manoir.quelBord = function (gx, gy, GW, GH) { return this.bougies(GW, GH).some(b => b[0] === gx && b[1] === gy) ? 1 : 0; };
  return [null, ile, manoir];
}
