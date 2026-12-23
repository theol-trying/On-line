// VIE AUTOUR DU GREEN : petit public près du trou (il saute quand une balle rentre, se tait quand elle se noie), bêtes du décor qui s'écartent
// des balles, et la fête d'un trou en un, différente dans chaque monde. Décor pur : rien ici ne touche au jeu. Éteint avec « Réduire les effets »
// (immobile) et en contraste renforcé (absent).
import { dansPoly } from './physique.js';
import { rond, ovale, distSeg, pingouin } from './decor.js';
const TAU = Math.PI * 2;
function rng(s) { return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const HABITS = ['#e8574a', '#3f8fe0', '#ffd23f', '#5cc46a', '#b06cf0', '#ff8ac0', '#ffffff', '#ff9a3c'], PEAUX = ['#ffd9b8', '#e8b48a', '#b87a4e', '#7c4c2c'];
const VOLENT = [5, 2, 0, 2, 5, 5];                       // papillons, mouettes, —, soucoupes, chauves-souris, ballons
export function creerVie() {
  let H = null, th = 0, public_ = [], betes = [], vols = [], joie = -1e9, fort = 0, oh = -1e9;
  function robot(g, x, y, s, c, now, k) { g.fillStyle = '#5c6488'; g.fillRect(x - 7 * s, y - 6 * s, 14 * s, 13 * s); g.fillStyle = '#aab4dc'; g.fillRect(x - 8 * s, y - 15 * s, 16 * s, 11 * s); g.fillStyle = c; g.fillRect(x - 5 * s, y - 12 * s, 10 * s, 4 * s); g.strokeStyle = '#aab4dc'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - 15 * s); g.lineTo(x, y - 21 * s); g.stroke(); g.fillStyle = Math.sin(now / 200 + k) > 0 ? '#ff4fa8' : '#7a2a58'; rond(g, x, y - 22 * s, 2.2); g.fill(); }
  function spectre(g, x, y, s, a) { g.fillStyle = 'rgba(226,234,255,' + a + ')'; g.beginPath(); g.moveTo(x - 9 * s, y + 9 * s); g.lineTo(x - 9 * s, y - 4 * s); g.arc(x, y - 4 * s, 9 * s, Math.PI, 0); g.lineTo(x + 9 * s, y + 9 * s); g.lineTo(x + 4.5 * s, y + 5 * s); g.lineTo(x, y + 9 * s); g.lineTo(x - 4.5 * s, y + 5 * s); g.closePath(); g.fill(); g.fillStyle = 'rgba(30,20,60,' + a + ')'; rond(g, x - 3.2 * s, y - 4 * s, 1.7 * s); g.fill(); rond(g, x + 3.2 * s, y - 4 * s, 1.7 * s); g.fill(); }
  function personne(g, p, now, saut, bras) {
    const x = p.x, y = p.y - saut, c = p.c; if (th === 2) { g.fillStyle = 'rgba(60,100,150,.3)'; ovale(g, p.x + 2, p.y + 6, 9, 5); g.fill(); pingouin(g, x, y, p.a + Math.sin(now / 500 + p.k) * 0.12, 8); return; }
    g.fillStyle = 'rgba(0,0,0,.28)'; ovale(g, p.x + 3, p.y + 9, 10, 5); g.fill(); if (th === 3) { robot(g, x, y, 0.95, c, now, p.k); return; } if (th === 4) { spectre(g, x, y + Math.sin(now / 420 + p.k) * 2, 1.05, 0.72); return; }
    if (bras > 0) { g.strokeStyle = p.s; g.lineWidth = 3; g.lineCap = 'round'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x + q * 6, y + 2); g.lineTo(x + q * (9 - 3 * bras), y - 4 - 10 * bras); g.stroke(); } }
    g.fillStyle = c; ovale(g, x, y + 4, 8.4, 6.6); g.fill(); g.fillStyle = p.s; rond(g, x, y - 4, 5.8); g.fill(); g.fillStyle = p.h; g.beginPath(); g.arc(x, y - 5, 6, Math.PI * 0.95, Math.PI * 2.05); g.closePath(); g.fill();
  }
  function bete(g, b, now) {
    const x = b.x, y = b.y; g.fillStyle = 'rgba(0,0,0,.24)'; ovale(g, x + 2, y + 5, 10, 5); g.fill();
    if (th === 0) { g.fillStyle = '#b98a5c'; ovale(g, x, y, 9, 7); g.fill(); rond(g, x + b.s * 8, y - 3, 5); g.fill(); g.fillStyle = '#d9b48a'; for (const q of [-1.6, 1.6]) { ovale(g, x + b.s * 7 + q * 1.4, y - 11, 1.9, 5.4, q * 0.12); g.fill(); } g.fillStyle = '#fff'; rond(g, x - b.s * 9, y + 1, 3); g.fill(); g.fillStyle = '#20140c'; rond(g, x + b.s * 10, y - 4, 1.1); g.fill(); }              // lapin
    else if (th === 1) { const p = Math.sin(now / 70 + b.k) * (b.v > 0.05 ? 1 : 0.1); g.strokeStyle = '#c8402e'; g.lineWidth = 2; for (const q of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + q * 6, y + i * 3 - 2); g.lineTo(x + q * 13, y + i * 4 - 4 + p * (i & 1 ? 2 : -2)); g.stroke(); } g.fillStyle = '#e8573c'; ovale(g, x, y, 9, 6.6); g.fill(); g.fillStyle = '#ff7a58'; for (const q of [-1, 1]) { rond(g, x + q * 11, y - 7, 3.6); g.fill(); } g.fillStyle = '#fff'; for (const q of [-3, 3]) { rond(g, x + q, y - 6, 2); g.fill(); } g.fillStyle = '#111'; for (const q of [-3, 3]) { rond(g, x + q, y - 6.4, 1); g.fill(); } }   // crabe
    else if (th === 2) pingouin(g, x, y - Math.abs(Math.sin(now / 110 + b.k)) * (b.v > 0.05 ? 4 : 0), b.a, 9.5); else if (th === 3) { robot(g, x, y, 0.8, '#4fe3ff', now, b.k); }
    else if (th === 4) { g.fillStyle = '#1a1424'; ovale(g, x, y, 8, 6); g.fill(); rond(g, x + b.s * 7, y - 3, 4.6); g.fill(); g.beginPath(); g.moveTo(x + b.s * 4, y - 5); g.lineTo(x + b.s * 5, y - 11); g.lineTo(x + b.s * 8, y - 7); g.lineTo(x + b.s * 11, y - 10); g.lineTo(x + b.s * 11, y - 4); g.closePath(); g.fill(); g.strokeStyle = '#1a1424'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - b.s * 7, y); g.quadraticCurveTo(x - b.s * 14, y - 2, x - b.s * 12, y - 9 + Math.sin(now / 300 + b.k) * 3); g.stroke(); g.fillStyle = '#c8ff5a'; for (const q of [5.6, 8.6]) { rond(g, x + b.s * q, y - 3.4, 1.1); g.fill(); } }   // chat noir
    else { g.fillStyle = '#ffd23f'; ovale(g, x, y, 9, 6.6); g.fill(); rond(g, x + b.s * 6, y - 6, 5); g.fill(); g.fillStyle = '#ff8a2e'; g.beginPath(); g.moveTo(x + b.s * 10, y - 7); g.lineTo(x + b.s * 15, y - 5); g.lineTo(x + b.s * 10, y - 4); g.closePath(); g.fill(); g.fillStyle = '#20140c'; rond(g, x + b.s * 7.4, y - 7.4, 1.1); g.fill(); }              // canard du stand
  }
  return {
    preparer(H_, t) {
      H = H_; th = t; public_ = []; betes = []; vols = []; joie = oh = -1e9; const R = rng(900 + H.def.d[0] * 7 + H.def.d[1] + t * 31), P = H.bord, n = P.length, W = H.W, L = H.L;
      const dist = (x, y) => { let m = 1e9; for (let i = 0; i < n; i++) { const d = distSeg(x, y, P[i], P[(i + 1) % n]); if (d < m) m = d; } return m; }, ok = (x, y, m) => x > 16 && y > 24 && x < W - 16 && y < L - 16 && !dansPoly(P, x, y) && dist(x, y) > m, h = H.h || [W / 2, 60];
      for (let i = 0; i < 900 && public_.length < 15; i++) { const a = R() * TAU, r = 60 + R() * 210, x = h[0] + Math.cos(a) * r, y = h[1] + Math.sin(a) * r; if (!ok(x, y, 25) || dist(x, y) > 62 || public_.some(q => Math.abs(q.x - x) < 17 && Math.abs(q.y - y) < 15)) continue; public_.push({ x, y, k: R() * 9, a: Math.atan2(h[1] - y, h[0] - x), c: HABITS[(R() * 8) | 0], s: PEAUX[(R() * 4) | 0], h: ['#3a2416', '#7a4a1e', '#e0b050', '#1c1c22', '#b0402c'][(R() * 5) | 0] }); } public_.sort((a, b) => a.y - b.y);
      for (let i = 0; i < 500 && betes.length < 3 + (W > 900 || L > 900 ? 4 : 0); i++) { const x = R() * W, y = R() * L; if (!ok(x, y, 38) || betes.some(b => Math.hypot(b.x - x, b.y - y) < 120) || public_.some(q => Math.hypot(q.x - x, q.y - y) < 44)) continue; betes.push({ x, y, x0: x, y0: y, bx: x, by: y, k: R() * 9, s: 1, a: 0, v: 0, t: 0 }); }
      for (let i = 0; i < VOLENT[th] * (W * L > 9e5 ? 2 : 1); i++) vols.push({ x: R() * W, y: R() * L, vx: (R() - 0.5) * 1.4, vy: (R() - 0.5) * 1.4, k: R() * 9, c: ['#ffd447', '#ff8ac0', '#ffffff', '#8ad0ff', '#ff9a52'][(R() * 5) | 0] });
    },
    joie(now, f) { if (now - joie > 1500 || f > fort) { joie = now; fort = f || 1; } }, oh(now) { oh = now; },
    sol(g, now, dt, S, fige) {
      const kj = fige ? 0 : Math.max(0, 1 - (now - joie) / (fort > 1 ? 3200 : 1700)), ko = fige ? 0 : Math.max(0, 1 - (now - oh) / 900);
      for (const p of public_) personne(g, p, now, kj > 0 ? Math.abs(Math.sin(now / 95 + p.k)) * 9 * Math.min(1, kj * 2) : fige ? 0 : ko > 0 ? -1.5 * ko : Math.max(0, Math.sin(now / 900 + p.k * 5) - 0.9) * 20, kj > 0 ? 0.5 + 0.5 * Math.abs(Math.sin(now / 80 + p.k)) : 0);
      for (const b of betes) {
        if (!fige) { if (now > b.t) { b.t = now + 1400 + 2600 * Math.random(); const a = Math.random() * TAU, r = Math.random() * 20; b.bx = b.x0 + Math.cos(a) * r; b.by = b.y0 + Math.sin(a) * r * 0.7; } for (const s of S) if (s.v > 2 && Math.hypot(s.x - b.x, s.y - b.y) < 95) { const d = Math.hypot(b.x0 - s.x, b.y0 - s.y) || 1; b.bx = b.x0 + (b.x0 - s.x) / d * 22; b.by = b.y0 + (b.y0 - s.y) / d * 22; b.t = now + 900; } const dx = b.bx - b.x, dy = b.by - b.y, d = Math.hypot(dx, dy), v = Math.min(d, dt * 0.05); b.v = v; if (d > 0.6) { b.x += dx / d * v; b.y += dy / d * v; b.s = dx >= 0 ? 1 : -1; b.a = Math.atan2(dy, dx); } }
        bete(g, b, now);
      }
    },
    air(g, now, dt, S) {                                   // au-dessus des balles
      const W = H ? H.W : 0, L = H ? H.L : 0, q = dt / 16.7;
      for (const b of vols) {
        if (th === 5) { b.y -= 0.34 * q; b.x += Math.sin(now / 1100 + b.k) * 0.2 * q; if (b.y < -40) { b.y = L + 40; b.x = Math.random() * W; } } else { b.vx += (Math.random() - 0.5) * 0.2 * q; b.vy += (Math.random() - 0.5) * 0.2 * q; for (const s of S) { const dx = b.x - s.x, dy = b.y - s.y, d = Math.hypot(dx, dy); if (d < 70 && d > 1) { b.vx += dx / d * 0.35 * q; b.vy += dy / d * 0.35 * q; } } const m = th === 1 || th === 3 ? 1.7 : 1.2, v = Math.hypot(b.vx, b.vy) || 1; if (v > m) { b.vx *= m / v; b.vy *= m / v; } b.x += b.vx * q; b.y += b.vy * q; if (b.x < 0) b.vx += 0.1; if (b.y < 0) b.vy += 0.1; if (b.x > W) b.vx -= 0.1; if (b.y > L) b.vy -= 0.1; }
        const x = b.x, y = b.y, f = Math.sin(now / (th === 1 ? 260 : 75) + b.k); g.globalAlpha = 0.92;
        if (th === 0) { g.fillStyle = 'rgba(0,30,0,.16)'; ovale(g, x + 5, y + 16, 5, 2.4); g.fill(); g.fillStyle = b.c; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 11 * Math.abs(f), y - 10, x + s * 9 * Math.abs(f), y); g.quadraticCurveTo(x + s * 8 * Math.abs(f), y + 7, x, y); g.fill(); } g.strokeStyle = '#2a1a10'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.stroke(); }
        else if (th === 1) { g.fillStyle = 'rgba(40,30,0,.14)'; ovale(g, x + 26, y + 40, 16, 5); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 17, y - 5 * f); g.quadraticCurveTo(x - 8, y - 7, x, y); g.quadraticCurveTo(x + 8, y - 7, x + 17, y - 5 * f); g.stroke(); }
        else if (th === 3) { g.fillStyle = 'rgba(80,230,255,.12)'; g.beginPath(); g.moveTo(x - 5, y + 3); g.lineTo(x + 5, y + 3); g.lineTo(x + 16, y + 34); g.lineTo(x - 16, y + 34); g.closePath(); g.fill(); g.fillStyle = '#8792c8'; ovale(g, x, y, 15, 5.4); g.fill(); g.fillStyle = '#bff4ff'; g.beginPath(); g.arc(x, y - 2, 7, Math.PI, 0); g.closePath(); g.fill(); g.fillStyle = f > 0 ? '#ff4fa8' : '#ffd23f'; for (const s of [-9, 0, 9]) { rond(g, x + s, y + 1.6, 1.5); g.fill(); } }
        else if (th === 4) { g.fillStyle = '#120c1c'; g.beginPath(); g.moveTo(x, y - 2); for (const s of [1, -1]) { g.quadraticCurveTo(x + s * 7, y - 9 * f - 3, x + s * 15, y - 4 * f); g.lineTo(x + s * 9, y + 1); g.lineTo(x + s * 5, y + 4); g.lineTo(x, y + 2); } g.closePath(); g.fill(); rond(g, x, y, 3.4); g.fill(); }
        else if (th === 5) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + 11); g.quadraticCurveTo(x + 3, y + 20, x - 2, y + 30); g.stroke(); g.fillStyle = b.c; ovale(g, x, y, 9, 11); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; ovale(g, x - 3, y - 4, 2.4, 3.6, 0.4); g.fill(); }
      } g.globalAlpha = 1;
    },
  };
}
// Fête d'un trou en un (2,6 s) : chaque monde a la sienne. semer(x, y, n, couleurs, vitesse, vie, taille) = particules du jeu, onde(...) = anneau, eclair(...) = lueur.
export function creerFete() {
  let F = null; const TON = [['#ff6f91', '#ffd447', '#ffffff', '#ff9ac0'], ['#ffd23f', '#ffb62e', '#fff2b0'], ['#ffffff', '#bfe8ff', '#8fd0ff'], ['#4fe3ff', '#ff4fa8', '#ffffff'], ['#c79bff', '#ff9a2e', '#eaf0ff'], ['#ff3f6e', '#3fa9ff', '#ffd23f', '#5dea8c']];
  return {
    lancer(th, x, y, now) { F = { th, x, y, t0: now, n: 0 }; },
    image(now, o) { if (!F) return; const t = now - F.t0; if (t > 2600) { F = null; return; } while (F.n * 260 < t) { const i = F.n++, C = TON[F.th], a = i * 2.4, d = i ? 60 + 22 * i : 0, x = F.x + Math.cos(a) * d, y = F.y + Math.sin(a) * d; o.semer(x, y, F.th === 5 || F.th === 1 ? 26 : 18, C, F.th === 0 || F.th === 2 ? 2.6 : 4.6, F.th === 0 ? 1900 : 1200, F.th === 0 ? 4.4 : 3.2); o.onde(x, y, 6, F.th === 3 ? 130 : 74, C[i % C.length], F.th === 3 ? 900 : 560); o.eclair(x, y, 130, C[0], 420); } },
    dessus(g, now) {                                      // fantômes qui montent (manoir), tricorne d'or (crique), couronne d'étoiles (station)
      if (!F) return; const t = (now - F.t0) / 2600, a = Math.max(0, Math.min(1, (1 - t) * 2.5)); g.save(); g.globalAlpha = a * 0.85;
      if (F.th === 4) for (let i = 0; i < 6; i++) { const x = F.x + Math.sin(t * 7 + i * 1.3) * (30 + 26 * i), y = F.y - t * (150 + 34 * i) + 10; g.fillStyle = '#eef2ff'; g.beginPath(); g.arc(x, y, 12, Math.PI, 0); g.lineTo(x + 12, y + 16); g.lineTo(x + 6, y + 11); g.lineTo(x, y + 16); g.lineTo(x - 6, y + 11); g.lineTo(x - 12, y + 16); g.closePath(); g.fill(); g.fillStyle = '#2a2140'; rond(g, x - 4, y - 1, 2.2); g.fill(); rond(g, x + 4, y - 1, 2.2); g.fill(); }
      else if (F.th === 3 || F.th === 1) { g.strokeStyle = F.th === 3 ? '#4fe3ff' : '#ffd23f'; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const q = i * TAU / 12 + t * 3, r = 50 + 90 * Math.sin(t * Math.PI), x = F.x + Math.cos(q) * r, y = F.y + Math.sin(q) * r; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); g.stroke(); } }
      g.restore();
    },
  };
}
