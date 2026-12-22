// MINI-GOLF — physique pure (aucun DOM, aucun hasard) : le serveur fait rouler les balles et réfléchir les bots avec,
// le client s'en sert pour tracer la ligne de visée. Même code des deux côtés = la ligne dit vrai.
import { AR, BR, HR, V0, MAXC } from './shared.js';
const CEL = 60, NC = Math.ceil(AR / CEL);
const HYP = Math.hypot;
// surfaces : [frein proportionnel par tick, frein constant]
const SOL = { gazon: [0.972, 0.05], sable: [0.875, 0.16], glace: [0.9935, 0.008] };
const REB = 0.78, REB_MOB = 0.72, VTROU = 10.5, POP = 11.5;

function arrondir(P, r) {                              // coins arrondis : chaque sommet devient un petit arc (courbe quadratique, 6 points)
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const A = P[(i + n - 1) % n], B = P[i], C = P[(i + 1) % n], la = HYP(A[0] - B[0], A[1] - B[1]), lc = HYP(C[0] - B[0], C[1] - B[1]), q = Math.min(r, la * 0.48, lc * 0.48);
    const p0 = [B[0] + (A[0] - B[0]) / la * q, B[1] + (A[1] - B[1]) / la * q], p1 = [B[0] + (C[0] - B[0]) / lc * q, B[1] + (C[1] - B[1]) / lc * q];
    for (let k = 0; k <= 5; k++) { const t = k / 5, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * B[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * B[1] + t * t * p1[1]]); }
  }
  return out;
}
const rond = (x, y, r, n) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * Math.PI * 2), y + r * Math.sin(i / n * Math.PI * 2)]);
function dansPoly(P, x, y) { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
export function dansZone(z, x, y) {
  if (z.c) return HYP(x - z.c[0], y - z.c[1]) < z.c[2];
  if (z.q) return x > z.q[0] && x < z.q[0] + z.q[2] && y > z.q[1] && y < z.q[1] + z.q[3];
  return dansPoly(z.p, x, y);
}
// un trou prêt à jouer : contours arrondis, murs en segments rangés par case
export function construire(def) {
  const bord = arrondir(def.b, def.r || 20), ilots = (def.i || []).map(o => (o.c ? rond(o.c[0], o.c[1], o.c[2], 22) : arrondir(o.p, 6)));
  const seg = []; for (const P of [bord].concat(ilots)) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (HYP(a[0] - b[0], a[1] - b[1]) > 0.01) seg.push([a[0], a[1], b[0], b[1]]); }
  const cases = Array.from({ length: NC * NC }, () => []), m = BR + 6;
  seg.forEach(s => { const x0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - m) / CEL)), x1 = Math.min(NC - 1, Math.floor((Math.max(s[0], s[2]) + m) / CEL)), y0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - m) / CEL)), y1 = Math.min(NC - 1, Math.floor((Math.max(s[1], s[3]) + m) / CEL)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cases[y * NC + x].push(s); });
  return { def, bord, ilots, cases, z: def.z || [], m: def.m || [], p: def.p || [], t: def.t || [], g: def.g || [], h: def.h };
}
export function zoneEn(H, x, y) { for (let i = H.z.length - 1; i >= 0; i--) if (dansZone(H.z[i], x, y)) return H.z[i]; return null; }
// mobiles à l'instant t (ticks depuis le début du trou) : capsules [ax, ay, bx, by, rayon, cx, cy, vx, vy, w]
export function mobiles(H, t) {
  const out = [];
  for (const o of H.m) {
    if (o.k === 'moulin') { for (let i = 0; i < o.n; i++) { const a = o.w * t + i * Math.PI * 2 / o.n; out.push([o.x, o.y, o.x + Math.cos(a) * o.L, o.y + Math.sin(a) * o.L, 6, o.x, o.y, 0, 0, o.w]); } }
    else { const w = Math.PI * 2 / o.T, u = (1 - Math.cos(w * t)) / 2, du = Math.sin(w * t) * w / 2, x = o.x0 + (o.x1 - o.x0) * u, y = o.y0 + (o.y1 - o.y0) * u, c = Math.cos(o.a) * o.L, s = Math.sin(o.a) * o.L; out.push([x - c, y - s, x + c, y + s, 15, x, y, (o.x1 - o.x0) * du, (o.y1 - o.y0) * du, 0]); }
  }
  return out;
}
function rebond(b, nx, ny, e, ux, uy) { const vn = (b.vx - ux) * nx + (b.vy - uy) * ny; if (vn >= 0) return 0; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; return -vn; }
function contact(b, ax, ay, bx, by, R) {               // balle contre segment épais : enfoncement et normale, ou null
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1; let t = ((b.x - ax) * dx + (b.y - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + dx * t, py = ay + dy * t; let nx = b.x - px, ny = b.y - py; const d = HYP(nx, ny);
  if (d >= R) return null; if (d < 1e-6) { nx = -dy; ny = dx; const l = HYP(nx, ny) || 1; return { nx: nx / l, ny: ny / l, e: R, px, py }; }
  return { nx: nx / d, ny: ny / d, e: R - d, px, py };
}
function murs(H, b, ev) {
  const cx = Math.floor(b.x / CEL), cy = Math.floor(b.y / CEL); if (cx < 0 || cy < 0 || cx >= NC || cy >= NC) return;
  const L = H.cases[cy * NC + cx]; for (let i = 0; i < L.length; i++) { const s = L[i], c = contact(b, s[0], s[1], s[2], s[3], BR); if (!c) continue; b.x += c.nx * c.e; b.y += c.ny * c.e; const v = rebond(b, c.nx, c.ny, REB, 0, 0); if (ev && v > (ev.mur || 0)) ev.mur = v; }
}
function chocMobiles(b, M, ev) {
  let touche = false;
  for (const m of M) { const c = contact(b, m[0], m[1], m[2], m[3], BR + m[4]); if (!c) continue; b.x += c.nx * c.e; b.y += c.ny * c.e; const v = rebond(b, c.nx, c.ny, REB_MOB, m[7] - m[9] * (c.py - m[6]), m[8] + m[9] * (c.px - m[5])); touche = true; if (ev && v > (ev.mob || 0)) ev.mob = v; }
  return touche;
}
// Avance UNE balle d'un tick. b = { x, y, vx, vy, repos } ; ev reçoit ce qui s'est passé : mur, mob (vitesses d'impact), eau, trou, champi, turbo, tuyau.
export function pas(H, b, M, ev) {
  if (b.repos) { if (!M.length || !chocMobiles(b, M, ev)) return; b.repos = false; b.nb = 0; murs(H, b, null); }
  const z = zoneEn(H, b.x, b.y), k = z ? z.k : ''; let force = false, S = k === 'sable' ? SOL.sable : k === 'glace' ? SOL.glace : SOL.gazon;
  if (k === 'pente') { b.vx += Math.cos(z.a) * z.f; b.vy += Math.sin(z.a) * z.f; force = true; }
  else if (k === 'turbo') { const c = Math.cos(z.a), s = Math.sin(z.a); if (b.vx * c + b.vy * s < 17) { b.vx += c * 1.5; b.vy += s * 1.5; } force = true; if (ev) ev.turbo = 1; }
  for (const g of H.g) { const dx = g[0] - b.x, dy = g[1] - b.y, d = HYP(dx, dy); if (d < g[2] && d > 1) { const f = g[3] * (1 - 0.6 * d / g[2]); b.vx += dx / d * f; b.vy += dy / d * f; if (Math.abs(f) > 0.05) force = true; } }
  let v = HYP(b.vx, b.vy); const v2 = Math.max(0, v * S[0] - S[1]); if (v > 0) { b.vx *= v2 / v; b.vy *= v2 / v; } v = v2;
  if (v < 0.16 && !force) { b.vx = b.vy = 0; b.repos = true; return; }
  const n = Math.max(1, Math.ceil(v / 4));
  for (let i = 0; i < n; i++) {
    b.x += b.vx / n; b.y += b.vy / n;
    if (M.length) chocMobiles(b, M, ev);
    murs(H, b, ev);
    for (let q = 0; q < H.p.length; q++) { const o = H.p[q], dx = b.x - o[0], dy = b.y - o[1], d = HYP(dx, dy), R = o[2] + BR; if (d < R && d > 0) { const nx = dx / d, ny = dy / d; b.x = o[0] + nx * R; b.y = o[1] + ny * R; rebond(b, nx, ny, 0.9, 0, 0); const vn = b.vx * nx + b.vy * ny; if (vn < POP) { b.vx += nx * (POP - vn); b.vy += ny * (POP - vn); } if (ev) ev.champi = q + 1; } }
    const zz = zoneEn(H, b.x, b.y); if (zz && (zz.k === 'eau' || zz.k === 'vide')) { if (ev) ev.eau = zz.k; b.perdue = true; return; }
    for (const t of H.t) if (HYP(b.x - t[0], b.y - t[1]) < 15) { const s = Math.max(7, HYP(b.vx, b.vy) * 0.9); b.x = t[2]; b.y = t[3]; b.vx = Math.cos(t[4]) * s; b.vy = Math.sin(t[4]) * s; if (ev) ev.tuyau = [t[0], t[1]]; return; }
    const hx = H.h[0] - b.x, hy = H.h[1] - b.y, d = HYP(hx, hy);
    if (d < HR + 2) { const s = HYP(b.vx, b.vy); if ((d < HR * 0.8 && s < VTROU) || s < 1.2) { b.dedans = true; b.vx = b.vy = 0; b.x = H.h[0]; b.y = H.h[1]; if (ev) ev.trou = 1; return; } if (d > 0.1) { b.vx = b.vx * 0.97 + hx / d * 0.5; b.vy = b.vy * 0.97 + hy / d * 0.5; } }
  }
  // balle coincée (pente contre un mur, astre) : si elle n'avance plus, elle est jouable
  if (!b.nb) { b.nb = 20; if (b.ox != null && HYP(b.x - b.ox, b.y - b.oy) < 4) { b.vx = b.vy = 0; b.repos = true; } b.ox = b.x; b.oy = b.y; } else b.nb--;
}
export const vitesse = p => 1 + (V0 - 1) * Math.max(0, Math.min(1, p));
export function frapper(b, a, p) { const v = vitesse(p); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.repos = false; b.nb = 0; b.ox = null; }
// coup simulé d'un bout à l'autre (bots) : où la balle s'arrête-t-elle ?
export function simuler(H, x, y, a, p, t0, max) {
  const b = { x, y, vx: 0, vy: 0, repos: false }; frapper(b, a, p); let t = 0;
  for (; t < (max || 240) && !b.repos && !b.perdue && !b.dedans; t++) pas(H, b, H.m.length ? mobiles(H, t0 + t) : [], null);
  return { x: b.x, y: b.y, trou: !!b.dedans, perdue: !!b.perdue, t };
}

/* ---- distance au trou en suivant le parcours (bots, départage) : Dijkstra sur une grille, tuyaux compris ---- */
const DC = 15, DN = AR / DC;
export function carteDistances(H) {
  if (H.dist) return H.dist;
  const D = new Float64Array(DN * DN).fill(1e9), cout = new Float32Array(DN * DN), b = { x: 0, y: 0 };
  for (let j = 0; j < DN; j++) for (let i = 0; i < DN; i++) {
    b.x = (i + 0.5) * DC; b.y = (j + 0.5) * DC; let libre = dansPoly(H.bord, b.x, b.y) && !H.ilots.some(P => dansPoly(P, b.x, b.y));
    if (libre) { const L = H.cases[Math.min(NC - 1, Math.floor(b.y / CEL)) * NC + Math.min(NC - 1, Math.floor(b.x / CEL))]; for (const s of L) if (contact(b, s[0], s[1], s[2], s[3], BR * 0.9)) { libre = false; break; } }
    const z = libre ? zoneEn(H, b.x, b.y) : null; cout[j * DN + i] = !libre ? 0 : z && (z.k === 'eau' || z.k === 'vide') ? 12 : z && z.k === 'sable' ? 2 : 1;
  }
  const idx = (x, y) => Math.max(0, Math.min(DN - 1, Math.floor(y / DC))) * DN + Math.max(0, Math.min(DN - 1, Math.floor(x / DC)));
  const file = [], push = (k, d) => { if (d < D[k]) { D[k] = d; file.push([d, k]); let i = file.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (file[q][0] <= file[i][0]) break; const s = file[q]; file[q] = file[i]; file[i] = s; i = q; } } };
  const pop = () => { const r = file[0], l = file.pop(); if (file.length) { file[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= file.length) break; if (c + 1 < file.length && file[c + 1][0] < file[c][0]) c++; if (file[i][0] <= file[c][0]) break; const s = file[c]; file[c] = file[i]; file[i] = s; i = c; } } return r; };
  push(idx(H.h[0], H.h[1]), 0); const tuyaux = H.t.map(t => [idx(t[2], t[3]), idx(t[0], t[1])]);
  while (file.length) {
    const [d, k] = pop(); if (d > D[k]) continue; const i = k % DN, j = (k / DN) | 0;
    for (const t of tuyaux) if (t[0] === k || Math.abs(t[0] - k) === 1 || Math.abs(t[0] - k) === DN) push(t[1], d + 30);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= DN || c >= DN) continue; const q = c * DN + a; if (cout[q]) push(q, d + DC * HYP(di, dj) * cout[q]); }
  }
  return (H.dist = D);
}
export function distance(H, x, y) {                    // meilleure case autour du point (une balle au repos peut toucher un mur)
  const D = carteDistances(H), i = Math.floor(x / DC), j = Math.floor(y / DC); let m = 1e9;
  for (let r = 0; r <= 2 && m >= 1e9; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const a = i + di, c = j + dj; if (a >= 0 && c >= 0 && a < DN && c < DN && D[c * DN + a] < m) m = D[c * DN + a]; }
  return m;
}
export { MAXC };
