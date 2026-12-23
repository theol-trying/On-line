// MINI-GOLF — physique pure (aucun DOM, aucun hasard) : le serveur fait rouler les balles et réfléchir les bots avec,
// le client s'en sert pour tracer la ligne de visée. Même code des deux côtés = la ligne dit vrai.
//
// Une balle b = { x, y, z, vx, vy, vz, repos, … }. z > 0 : en l'air (coup lobé, canon, tremplin d'un rebond). Effets d'UN coup, posés avant
// frapper() et retirés par effacerEffets() : sup (super-putt), col (collante), fan (fantôme), gea (géante), aim (aimant), hr (trou rétréci :
// facteur), sav (sol savonneux), ven ([ax, ay] : vent). Le temps t (ticks depuis le début du trou) est toujours passé en argument.
import { AR, BR, HR, V0, MAXC } from './shared.js';
const CEL = 60;
const HYP = Math.hypot;
// surfaces : [frein proportionnel par tick, frein constant]
const SOL = { gazon: [0.972, 0.05], sable: [0.875, 0.16], glace: [0.9935, 0.008], savon: [0.989, 0.02], arene: [0.955, 0.07], givre: [0.972, 0.03] };   // arene / givre : gazon et glace de la Bataille, plus accrocheurs (sinon tout le monde est à l'eau en 4 s)
export const F_ARENE = 0.66;                              // Bataille : coups moins puissants
const REB = 0.78, REB_MOB = 0.72, VTROU = 10.5, POP = 11.5;
export const G = 0.5, HMUR = 15, HMOB = 24;              // pesanteur · hauteur des murets intérieurs · hauteur des obstacles mobiles et des champignons
const AGE_MAX = 900;                                     // filet : aucune balle ne roule plus de 30 s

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
// rayon d'une zone ronde à l'instant t : rt = [t0, t1, r1] la fait fondre de c[2] à r1 (arènes de la Bataille)
export function rayonZone(z, t) { const f = z.rt; if (!f || !(t > f[0])) return z.c[2]; return t >= f[1] ? f[2] : z.c[2] + (f[2] - z.c[2]) * (t - f[0]) / (f[1] - f[0]); }
export function dansZone(z, x, y, t) {
  if (z.c) return HYP(x - z.c[0], y - z.c[1]) < (z.rt ? rayonZone(z, t) : z.c[2]);
  if (z.q) return x > z.q[0] && x < z.q[0] + z.q[2] && y > z.q[1] && y < z.q[1] + z.q[3];
  return dansPoly(z.p, x, y);
}
// un trou prêt à jouer : contours arrondis, murs en segments rangés par case
export function construire(def) {
  const W = def.s ? def.s[0] : AR, L = def.s ? def.s[1] : AR, nx = Math.ceil(W / CEL), ny = Math.ceil(L / CEL);
  const bord = arrondir(def.b, def.r || 20), ilots = (def.i || []).map(o => (o.c ? rond(o.c[0], o.c[1], o.c[2], 22) : arrondir(o.p, 6)));
  const seg = [], bas = [0].concat((def.i || []).map(o => (o.haut ? 0 : 1))); [bord].concat(ilots).forEach((P, k) => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (HYP(a[0] - b[0], a[1] - b[1]) > 0.01) seg.push([a[0], a[1], b[0], b[1], bas[k]]); } });   // 5e case : 1 = muret bas (se survole ; ni la bordure, ni un îlot haut:1)
  const cases = Array.from({ length: nx * ny }, () => []), m = BR * 1.8 + 6;
  seg.forEach(s => { const x0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - m) / CEL)), x1 = Math.min(nx - 1, Math.floor((Math.max(s[0], s[2]) + m) / CEL)), y0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - m) / CEL)), y1 = Math.min(ny - 1, Math.floor((Math.max(s[1], s[3]) + m) / CEL)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cases[y * nx + x].push(s); });
  const boites = ilots.map(P => { const X = P.map(q => q[0]), Y = P.map(q => q[1]); return [Math.min.apply(null, X), Math.min.apply(null, Y), Math.max.apply(null, X), Math.max.apply(null, Y)]; });
  return { def, W, L, nx, ny, bord, ilots, boites, cases, z: def.z || [], m: def.m || [], p: def.p || [], t: def.t || [], g: def.g || [], k: def.k || [], o: def.o || null, hm: def.hm || null, h: def.h || null, arene: def.arene || 0,
    plots: [], ouv: 0 };                                 // plots : obstacles posés par les farceurs [x, y, r] · ouv : la porte est ouverte jusqu'à ce tick (posés par le serveur, recopiés par le client)
}
export function zoneEn(H, x, y, t) { for (let i = H.z.length - 1; i >= 0; i--) if (dansZone(H.z[i], x, y, t)) return H.z[i]; return null; }
export function dansIlot(H, x, y) { for (let i = 0; i < H.ilots.length; i++) { const b = H.boites[i]; if (x > b[0] && x < b[2] && y > b[1] && y < b[3] && dansPoly(H.ilots[i], x, y)) return true; } return false; }
// position du trou (il se promène sur certains parcours : hm = { x0, y0, x1, y1, T })
const PT = [0, 0];
export function trouEn(H, t) { const m = H.hm; if (!m) return H.h; const u = (1 - Math.cos(Math.PI * 2 * t / m.T)) / 2; PT[0] = m.x0 + (m.x1 - m.x0) * u; PT[1] = m.y0 + (m.y1 - m.y0) * u; return PT; }
// canon : k = { x, y, a, amp, T, v, vz } → direction du tube à l'instant t
export const angleCanon = (k, t) => k.a + (k.amp ? k.amp * Math.sin(Math.PI * 2 * t / k.T) : 0);
export const porteOuverte = (H, t) => t < H.ouv;
// mobiles à l'instant t (ticks depuis le début du trou) : capsules [ax, ay, bx, by, rayon, cx, cy, vx, vy, w]
export function mobiles(H, t) {
  const out = [];
  for (const o of H.m) {
    if (o.k === 'moulin') { for (let i = 0; i < o.n; i++) { const a = o.w * t + i * Math.PI * 2 / o.n; out.push([o.x, o.y, o.x + Math.cos(a) * o.L, o.y + Math.sin(a) * o.L, 6, o.x, o.y, 0, 0, o.w]); } }
    else { const w = Math.PI * 2 / o.T, u = (1 - Math.cos(w * t + (o.ph || 0))) / 2, du = Math.sin(w * t + (o.ph || 0)) * w / 2, x = o.x0 + (o.x1 - o.x0) * u, y = o.y0 + (o.y1 - o.y0) * u, c = Math.cos(o.a) * o.L, s = Math.sin(o.a) * o.L; out.push([x - c, y - s, x + c, y + s, 15, x, y, (o.x1 - o.x0) * du, (o.y1 - o.y0) * du, 0]); }
  }
  return out;
}
export const rayon = b => (b.gea ? BR * 1.8 : BR);
function rebond(b, nx, ny, e, ux, uy) { const vn = (b.vx - ux) * nx + (b.vy - uy) * ny; if (vn >= 0) return 0; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; return -vn; }
function contact(b, ax, ay, bx, by, R) {               // balle contre segment épais : enfoncement et normale, ou null
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1; let t = ((b.x - ax) * dx + (b.y - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + dx * t, py = ay + dy * t; let nx = b.x - px, ny = b.y - py; const d = HYP(nx, ny);
  if (d >= R) return null; if (d < 1e-6) { nx = -dy; ny = dx; const l = HYP(nx, ny) || 1; return { nx: nx / l, ny: ny / l, e: R, px, py }; }
  return { nx: nx / d, ny: ny / d, e: R - d, px, py };
}
function colle(b) { b.vx = b.vy = 0; b.repos = true; }     // balle collante : arrêtée net
function murs(H, b, ev, R, t) {
  const cx = Math.floor(b.x / CEL), cy = Math.floor(b.y / CEL); if (cx < 0 || cy < 0 || cx >= H.nx || cy >= H.ny) return;
  const L = H.cases[cy * H.nx + cx], haut = b.z > HMUR || b.fan; let touche = false;
  for (let i = 0; i < L.length; i++) { const s = L[i]; if (s[4] && haut) continue; const c = contact(b, s[0], s[1], s[2], s[3], R); if (!c) continue; b.x += c.nx * c.e; b.y += c.ny * c.e; const v = rebond(b, c.nx, c.ny, REB, 0, 0); if (v > 0) touche = true; if (ev && v > (ev.mur || 0)) ev.mur = v; }
  const o = H.o; if (o && !haut && !(t < H.ouv) && !(t < b.ses)) { const c = contact(b, o.p[0], o.p[1], o.p[2], o.p[3], R + 7); if (c) { b.x += c.nx * c.e; b.y += c.ny * c.e; const v = rebond(b, c.nx, c.ny, 0.6, 0, 0); if (v > 0) touche = true; if (ev && v > (ev.mur || 0)) ev.mur = v; } }
  if (touche && b.col && !(b.z > 0)) colle(b);
}
function chocMobiles(b, M, ev, R) {
  if (b.z > HMOB || b.fan) return false; let touche = false;
  for (const m of M) { const c = contact(b, m[0], m[1], m[2], m[3], R + m[4]); if (!c) continue; b.x += c.nx * c.e; b.y += c.ny * c.e; const v = rebond(b, c.nx, c.ny, REB_MOB, m[7] - m[9] * (c.py - m[6]), m[8] + m[9] * (c.px - m[5])); touche = true; if (ev && v > (ev.mob || 0)) ev.mob = v; }
  return touche;
}
function champis(H, b, ev, R) {
  if (b.fan || b.z > HMOB) return;
  for (let q = 0; q < H.p.length; q++) { const o = H.p[q], dx = b.x - o[0], dy = b.y - o[1], d = HYP(dx, dy), D = o[2] + R; if (d < D && d > 0) { const nx = dx / d, ny = dy / d; b.x = o[0] + nx * D; b.y = o[1] + ny * D; rebond(b, nx, ny, 0.9, 0, 0); const vn = b.vx * nx + b.vy * ny; if (vn < POP) { b.vx += nx * (POP - vn); b.vy += ny * (POP - vn); } if (ev) ev.champi = q + 1; if (b.col && !(b.z > 0)) colle(b); } }
  for (let q = 0; q < H.plots.length; q++) { const o = H.plots[q], dx = b.x - o[0], dy = b.y - o[1], d = HYP(dx, dy), D = o[2] + R; if (d < D && d > 0) { const nx = dx / d, ny = dy / d; b.x = o[0] + nx * D; b.y = o[1] + ny * D; if (rebond(b, nx, ny, 0.55, 0, 0) > 0 && ev) ev.plot = q + 1; } }
}
function trouve(H, b, ev, R, t) {                        // le trou : avalée, ou déviée si elle passe trop vite
  if (!H.h) return false; const h = trouEn(H, t), hx = h[0] - b.x, hy = h[1] - b.y, d = HYP(hx, hy), RT = HR * (b.hr || 1) * (b.gea ? 1.35 : 1);
  if (d >= RT + 2) return false; const s = HYP(b.vx, b.vy);
  if ((d < RT * 0.8 && (s < VTROU || b.col)) || (s < 1.2 && d < RT)) { b.dedans = true; b.vx = b.vy = 0; b.x = h[0]; b.y = h[1]; if (ev) ev.trou = 1; return true; }
  if (d > 0.1) { b.vx = b.vx * 0.97 + hx / d * 0.5; b.vy = b.vy * 0.97 + hy / d * 0.5; } return false;
}
function noyee(b, k, ev) { if (ev) ev.eau = k; b.perdue = true; b.z = 0; b.vz = 0; }
// la balle touche le sol après un vol
function atterrir(H, b, ev, t) {
  const zz = zoneEn(H, b.x, b.y, t), k = zz ? zz.k : '', v = -b.vz; b.z = 0; b.vz = 0; if (ev) ev.pose = v;
  if (k === 'eau' || k === 'vide') { noyee(b, k, ev); return; }
  if (b.col) { colle(b); return; }
  const r = k === 'sable' ? 0.22 : k === 'glace' ? 0.85 : 0.5; b.vx *= r; b.vy *= r; if (k !== 'sable' && v * 0.34 > 1.3) { b.vz = v * 0.34; b.z = 0.01; }
}
function voler(H, b, M, ev, R, t) {                      // un tick en l'air : pas de frein, on survole l'eau, les murets et les pièges — jamais la bordure
  b.vz -= G; b.z += b.vz; if (b.ven) { b.vx += b.ven[0] * 1.4; b.vy += b.ven[1] * 1.4; }
  const n = Math.max(1, Math.ceil(HYP(b.vx, b.vy) / 4));
  for (let i = 0; i < n; i++) { b.x += b.vx / n; b.y += b.vy / n; if (M.length) chocMobiles(b, M, ev, R); murs(H, b, ev, R, t); champis(H, b, ev, R); }
  if (b.vz < 0 && b.z < HMUR && !b.fan && H.ilots.length && dansIlot(H, b.x, b.y)) {     // retombe SUR un muret : elle rebondit dessus jusqu'à en sortir
    b.saut = (b.saut | 0) + 1; if (b.saut > 7) { noyee(b, 'decor', ev); return; }
    b.z = HMUR + 0.5; b.vz = 4.2; const v = HYP(b.vx, b.vy); if (v < 3.5) { if (v < 0.1) { b.vx = 3.5; b.vy = 0; } else { b.vx *= 3.5 / v; b.vy *= 3.5 / v; } } if (ev) ev.pose = 4; return;
  }
  if (b.z <= 0) atterrir(H, b, ev, t);
}
// Avance UNE balle d'un tick. ev reçoit ce qui s'est passé : mur, mob, pose (vitesses d'impact), eau ('eau' | 'vide' | 'decor'), trou, champi, plot, turbo, tuyau, bouton, canon (1 : elle y entre, 2 : elle en part).
export function pas(H, b, M, ev, t) {
  const R = rayon(b);
  if (b.can) {                                           // dans le tube du canon
    if (--b.cn > 0) return; const k = H.k[b.can - 1], a = angleCanon(k, t); b.can = 0; b.cs = 10; b.vx = Math.cos(a) * k.v; b.vy = Math.sin(a) * k.v; b.z = 1; b.vz = k.vz; b.saut = 0; if (ev) ev.canon = 2; return;
  }
  if (b.repos) {
    if (H.arene) { const z = zoneEn(H, b.x, b.y, t); if (z && (z.k === 'eau' || z.k === 'vide')) { noyee(b, z.k, ev); return; } }   // le bord a fondu sous la balle
    if (H.hm && trouve(H, b, ev, R, t)) return; if (H.hm) b.vx = b.vy = 0;                          // le trou est passé sous la balle
    if (!M.length || !chocMobiles(b, M, ev, R)) return; b.repos = false; b.nb = 0; b.age = 0; murs(H, b, null, R, t);
  }
  if (++b.age > AGE_MAX) { b.z = 0; b.vx = b.vy = b.vz = 0; b.repos = true; return; }
  if (b.cs > 0) b.cs--;
  if (b.z > 0) { voler(H, b, M, ev, R, t); return; }
  const z = zoneEn(H, b.x, b.y, t), k = z ? z.k : ''; let force = false, S = k === 'sable' ? SOL.sable : k === 'glace' ? SOL.glace : b.sav ? SOL.savon : SOL.gazon;
  if (H.arene && !b.sav) S = k === 'glace' ? SOL.givre : SOL.arene; if (b.col) S = k === 'sable' ? SOL.sable : SOL.gazon;
  if (k === 'pente') { if (!b.col) { b.vx += Math.cos(z.a) * z.f; b.vy += Math.sin(z.a) * z.f; force = true; } }
  else if (k === 'turbo') { const c = Math.cos(z.a), s = Math.sin(z.a); if (b.vx * c + b.vy * s < 17) { b.vx += c * 1.5; b.vy += s * 1.5; } force = true; if (ev) ev.turbo = 1; }
  else if (k === 'tapis' || k === 'tourne') {            // le sol bouge : la balle est entraînée à SA vitesse
    let ux, uy; if (k === 'tapis') { ux = Math.cos(z.a) * z.f; uy = Math.sin(z.a) * z.f; } else { const dx = b.x - z.c[0], dy = b.y - z.c[1], d = HYP(dx, dy) || 1; ux = -dy * z.w; uy = dx * z.w; b.vx += (d > 1 ? dx / d : 1) * 0.07; b.vy += (d > 1 ? dy / d : 0) * 0.07; }
    b.vx = ux + (b.vx - ux) * 0.95; b.vy = uy + (b.vy - uy) * 0.95; S = null; force = true; if (ev) ev.roule = 1;
  }
  for (const g of H.g) { const dx = g[0] - b.x, dy = g[1] - b.y, d = HYP(dx, dy); if (d < g[2] && d > 1) { const f = g[3] * (1 - 0.6 * d / g[2]); b.vx += dx / d * f; b.vy += dy / d * f; if (Math.abs(f) > 0.05) force = true; } }
  if (b.aim && H.h) { const h = trouEn(H, t), dx = h[0] - b.x, dy = h[1] - b.y, d = HYP(dx, dy); if (d < 170 && d > 1) { const f = 0.55 * (1.2 - d / 170); b.vx = b.vx * 0.94 + dx / d * f; b.vy = b.vy * 0.94 + dy / d * f; } }
  let v = HYP(b.vx, b.vy); if (b.ven && v > 0) { const q = Math.min(1, v / 5); b.vx += b.ven[0] * q; b.vy += b.ven[1] * q; v = HYP(b.vx, b.vy); }
  const v2 = S ? Math.max(0, v * S[0] - S[1]) : v; if (v > 0) { b.vx *= v2 / v; b.vy *= v2 / v; } v = v2;
  const dedans = b.fan && H.ilots.length && dansIlot(H, b.x, b.y);
  if (dedans && v < 3) { if (v < 0.05) { b.vx = b.fx0 || 3; b.vy = b.fy0 || 0; } else { b.vx *= 3 / v; b.vy *= 3 / v; } v = 3; force = true; }   // une balle fantôme ne s'arrête jamais DANS un mur
  else if (v > 0.2) { b.fx0 = b.vx / v * 3; b.fy0 = b.vy / v * 3; }
  if (v < 0.16 && !force) { b.vx = b.vy = 0; b.repos = true; return; }
  const n = Math.max(1, Math.ceil(v / 4));
  for (let i = 0; i < n; i++) {
    b.x += b.vx / n; b.y += b.vy / n;
    if (M.length) { const c = chocMobiles(b, M, ev, R); if (c && b.col) colle(b); }
    murs(H, b, ev, R, t); if (H.p.length || H.plots.length) champis(H, b, ev, R);
    const zz = zoneEn(H, b.x, b.y, t); if (zz && (zz.k === 'eau' || zz.k === 'vide')) { noyee(b, zz.k, ev); return; }
    for (const q of H.t) if (HYP(b.x - q[0], b.y - q[1]) < 15) { const s = Math.max(7, HYP(b.vx, b.vy) * 0.9); b.x = q[2]; b.y = q[3]; b.vx = Math.cos(q[4]) * s; b.vy = Math.sin(q[4]) * s; b.repos = false; if (ev) ev.tuyau = [q[0], q[1]]; return; }
    for (let q = 0; q < H.k.length; q++) if (!(b.cs > 0) && HYP(b.x - H.k[q].x, b.y - H.k[q].y) < 17) { b.x = H.k[q].x; b.y = H.k[q].y; b.vx = b.vy = 0; b.repos = false; b.can = q + 1; b.cn = 22; if (ev) ev.canon = 1; return; }
    const o = H.o; if (o && HYP(b.x - o.b[0], b.y - o.b[1]) < o.b[2] + R * 0.5) { if (ev && !(t < Math.max(H.ouv, b.ses || 0) - o.d + 8)) ev.bouton = 1; b.ses = t + o.d; }
    if (trouve(H, b, ev, R, t)) return; if (b.repos) return;
  }
  // balle coincée (pente contre un mur, astre) : si elle n'avance plus, elle est jouable
  if (!b.nb) { b.nb = 20; if (!dedans && b.ox != null && HYP(b.x - b.ox, b.y - b.oy) < 4) { b.vx = b.vy = 0; b.repos = true; } b.ox = b.x; b.oy = b.y; } else b.nb--;
}
export const vitesse = p => 1 + (V0 - 1) * Math.max(0, Math.min(1, p));
export const balleNeuve = (x, y) => ({ x, y, z: 0, vx: 0, vy: 0, vz: 0, repos: true, age: 0, nb: 0 });
export const EFFETS = ['sup', 'col', 'fan', 'gea', 'aim', 'hr', 'sav', 'ven'];
export function effacerEffets(b) { b.sup = b.col = b.fan = b.gea = b.aim = false; b.hr = 0; b.sav = false; b.ven = null; }
export function copierEffets(de, vers) { for (const k of EFFETS) if (de[k]) vers[k] = de[k]; return vers; }
// lob vrai : coup lobé (vole 60 à 330 unités puis roule un peu)
// f : facteur de force (F_ARENE dans une arène)
export function frapper(b, a, p, lob, f) {
  p = Math.max(0, Math.min(1, p)); let v = (lob ? 3.2 + 8.3 * p : vitesse(p)) * (f || 1); if (b.sup) v *= lob ? 1.35 : 1.5;
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = lob ? 4.6 + 2.6 * p : 0; b.z = lob ? 0.01 : 0; b.repos = false; b.nb = 0; b.ox = null; b.age = 0; b.saut = 0; b.can = 0; b.cs = 0; b.ses = 0; b.perdue = false; b.dedans = false;
}
// coup simulé d'un bout à l'autre (bots) : où la balle s'arrête-t-elle ? eff : effets du coup (mêmes noms que sur une balle)
export function simuler(H, x, y, a, p, t0, max, lob, eff) {
  const b = balleNeuve(x, y); if (eff) copierEffets(eff, b); frapper(b, a, p, lob, H.arene ? F_ARENE : 1); let t = 0; const RIEN = [];
  for (; t < (max || 240) && !b.repos && !b.perdue && !b.dedans; t++) pas(H, b, H.m.length ? mobiles(H, t0 + t) : RIEN, null, t0 + t);
  return { x: b.x, y: b.y, trou: !!b.dedans, perdue: !!b.perdue, t, ouv: Math.max(H.ouv, b.ses || 0) > t0 + t };
}

/* ---- distance au trou en suivant le parcours (bots, départage) : Dijkstra sur une grille, tuyaux et canons compris ---- */
const DC = 15;
function grille(H, seaux, fermee) {                      // seaux : points de départ [x, y, distance] ; fermee : la porte est un mur
  const NX = Math.ceil(H.W / DC), NY = Math.ceil(H.L / DC), D = new Float64Array(NX * NY).fill(1e9), cout = new Float32Array(NX * NY), b = { x: 0, y: 0 };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    b.x = (i + 0.5) * DC; b.y = (j + 0.5) * DC; let libre = dansPoly(H.bord, b.x, b.y) && !dansIlot(H, b.x, b.y);
    if (libre) { const L = H.cases[Math.min(H.ny - 1, Math.floor(b.y / CEL)) * H.nx + Math.min(H.nx - 1, Math.floor(b.x / CEL))]; for (const s of L) if (contact(b, s[0], s[1], s[2], s[3], BR * 0.9)) { libre = false; break; } }
    if (libre && fermee && contact(b, H.o.p[0], H.o.p[1], H.o.p[2], H.o.p[3], BR + 7)) libre = false;
    const z = libre ? zoneEn(H, b.x, b.y, 0) : null; cout[j * NX + i] = !libre ? 0 : z && (z.k === 'eau' || z.k === 'vide') ? 12 : z && z.k === 'sable' ? 2 : 1;
  }
  const idx = (x, y) => Math.max(0, Math.min(NY - 1, Math.floor(y / DC))) * NX + Math.max(0, Math.min(NX - 1, Math.floor(x / DC)));
  const file = [], push = (k, d) => { if (d < D[k]) { D[k] = d; file.push([d, k]); let i = file.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (file[q][0] <= file[i][0]) break; const s = file[q]; file[q] = file[i]; file[i] = s; i = q; } } };
  const pop = () => { const r = file[0], l = file.pop(); if (file.length) { file[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= file.length) break; if (c + 1 < file.length && file[c + 1][0] < file[c][0]) c++; if (file[i][0] <= file[c][0]) break; const s = file[c]; file[c] = file[i]; file[i] = s; i = c; } } return r; };
  const liens = H.t.map(q => [idx(q[2], q[3]), idx(q[0], q[1])]);
  for (const k of H.k) for (let i = 0; i < 7; i++) { const c = tombeCanon(H, k, k.T ? i * k.T / 7 : 0); if (!c) continue; liens.push([idx(c[0], c[1]), idx(k.x, k.y)]); }
  for (const s of seaux) push(idx(s[0], s[1]), s[2]);
  while (file.length) {
    const [d, k] = pop(); if (d > D[k]) continue; const i = k % NX, j = (k / NX) | 0;
    for (const q of liens) if (q[0] === k || Math.abs(q[0] - k) === 1 || Math.abs(q[0] - k) === NX) push(q[1], d + 30);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= NX || c >= NY) continue; const q = c * NX + a; if (cout[q]) push(q, d + DC * HYP(di, dj) * cout[q]); }
  }
  return { D, NX, NY };
}
export function tombeCanon(H, k, t) { const b = balleNeuve(k.x, k.y); b.repos = false; b.can = H.k.indexOf(k) + 1; b.cn = 1; pas(H, b, [], null, t); for (let i = 0; i < 90 && b.z > 0; i++) pas(H, b, [], null, t + i); return b.perdue ? null : [b.x, b.y]; }   // point de chute d'une balle tirée par le canon
export function carteDistances(H) {
  if (H.dist) return H.dist; const m = H.hm, h = m ? [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2] : H.h || [H.W / 2, H.L / 2];
  H.dist = grille(H, [[h[0], h[1], 0]], false);
  if (H.o) { const db = lire(H.dist, H.o.b[0], H.o.b[1]); H.distF = grille(H, [[h[0], h[1], 0], [H.o.b[0], H.o.b[1], db + 40]], true); }   // porte fermée : le chemin passe d'abord par l'interrupteur
  return H.dist;
}
function lire(C, x, y) {                                 // meilleure case autour du point (une balle au repos peut toucher un mur)
  const i = Math.floor(x / DC), j = Math.floor(y / DC); let m = 1e9;
  for (let r = 0; r <= 2 && m >= 1e9; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const a = i + di, c = j + dj; if (a >= 0 && c >= 0 && a < C.NX && c < C.NY && C.D[c * C.NX + a] < m) m = C.D[c * C.NX + a]; }
  return m;
}
export function distance(H, x, y, ouverte) { const D = carteDistances(H); return lire(H.o && !ouverte ? H.distF : D, x, y); }
export { MAXC, dansPoly };
