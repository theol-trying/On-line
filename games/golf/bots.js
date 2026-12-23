// Bots du MINI-GOLF : ils essaient des coups « dans leur tête » avec la vraie physique, quelques-uns par tick, et jouent le meilleur
// avec la maladresse de leur niveau. Le serveur partage le nombre d'essais par tick entre tous les bots, pour ne jamais allonger son tick.
import { simuler, distance, trouEn, rayonZone, pas, mobiles, balleNeuve, frapper, copierEffets, F_ARENE } from '../../public/games/golf/physique.js';
import { V0, BR } from '../../public/games/golf/shared.js';

// essais par coup · erreur d'angle (rad) et de force (fraction) · réflexion en ticks [min, max]
export const NIVEAUX = [
  { essais: 16, ang: 0.075, force: 0.14, pense: [50, 95] },
  { essais: 36, ang: 0.03, force: 0.06, pense: [34, 70] },
  { essais: 70, ang: 0.013, force: 0.035, pense: [26, 52] },
];
export const gauss = () => { let u = 0; while (u < 1e-9) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * Math.random()); };
const forcePour = d => Math.max(0.05, Math.min(1, (d * 0.028 + 2.2 - 1) / (V0 - 1)));   // vitesse qui mène à peu près à la distance d (frein 2,8 % par tick)
const RIEN = [];

// eff : effets armés pour ce coup (objets, malus), les mêmes que ceux de la vraie balle
export function commencer(H, b, niveau, tick, eff) {
  const N = NIVEAUX[niveau] || NIVEAUX[1], quand = tick + Math.round((N.pense[0] + Math.random() * (N.pense[1] - N.pense[0])) * (H.arene ? 1.7 : 1));
  if (H.lobUtile === undefined) H.lobUtile = H.ilots.length > 0 || H.z.some(z => z.k === 'eau' || z.k === 'vide') || !!H.o;
  return { quand, n: 0, max: H.arene ? Math.round(N.essais * 0.7) : N.essais, mieux: 1e9, a: 0, p: 0.3, l: false, N, eff: eff || null, cibles: null };
}
// un essai de plus ; le premier vise tout droit, les suivants explorent puis affinent autour du meilleur
export function essayer(H, b, ia) {
  if (H.arene) { essayerArene(H, b, ia); return; }
  const h = trouEn(H, ia.quand + 30), dx = h[0] - b.x, dy = h[1] - b.y, d = Math.hypot(dx, dy); let a, p, l = false;
  if (ia.n === 0) { a = Math.atan2(dy, dx); p = forcePour(d); }
  else if (ia.n === 1) { a = Math.atan2(dy, dx); p = Math.min(1, forcePour(d) * 1.15); }
  else if (ia.mieux < 1e8 && ia.n > ia.max * 0.55) { a = ia.a + gauss() * 0.06; p = Math.max(0.05, Math.min(1, ia.p + gauss() * 0.06)); l = ia.l; }
  else { a = Math.random() * 6.2831853; p = 0.15 + 0.85 * Math.random(); if (Math.random() < 0.35) a = Math.atan2(dy, dx) + gauss() * 0.5; l = H.lobUtile && Math.random() < 0.3; }
  ia.n++;
  const r = simuler(H, b.x, b.y, a, p, ia.quand, H.def.grand ? 260 : 200, l, ia.eff);
  // un lob tombe moins juste qu'un putt : il doit valoir nettement mieux pour être choisi
  const note = (r.trou ? -2000 + r.t : (r.perdue ? 700 + distance(H, b.x, b.y, ia.quand < H.ouv) : distance(H, r.x, r.y, r.ouv)) + 6 * p) + (l ? 60 : 0);
  if (note < ia.mieux) { ia.mieux = note; ia.a = a; ia.p = p; ia.l = l; }
}
// Bataille : le coup est simulé à DEUX balles (la sienne et celle qu'elle percute) ; bon coup = l'autre à l'eau, soi au sec près du centre
function essayerArene(H, b, ia) {
  const C = ia.cibles || RIEN; let a, p, q = null; const ile = H.z.find(z => z.rt && z.k === 'pont'), cx = ile.c[0], cy = ile.c[1];
  if (C.length && ia.n > 0) { q = C[(Math.random() * C.length) | 0]; a = Math.atan2(q.y - b.y, q.x - b.x) + gauss() * 0.05; p = 0.25 + 0.7 * Math.random(); if (ia.mieux < -300 && ia.n > ia.max * 0.6) { a = ia.a + gauss() * 0.03; p = Math.max(0.05, Math.min(1, ia.p + gauss() * 0.08)); } }
  else { a = Math.atan2(cy - b.y, cx - b.x); p = forcePour(Math.hypot(cx - b.x, cy - b.y) * 0.6); }
  ia.n++;
  const moi = balleNeuve(b.x, b.y); if (ia.eff) copierEffets(ia.eff, moi); frapper(moi, a, p, false, F_ARENE); let lui = null, t = 0;
  for (; t < 130 && ((!moi.repos && !moi.perdue) || (lui && !lui.repos && !lui.perdue)); t++) {
    const T = ia.quand + t, M = H.m.length ? mobiles(H, T) : RIEN; if (!moi.repos && !moi.perdue) pas(H, moi, M, null, T); if (lui && !lui.perdue) pas(H, lui, M, null, T);
    if (!lui && !moi.perdue) for (const c of C) { const dx = c.x - moi.x, dy = c.y - moi.y, d = Math.hypot(dx, dy); if (d < 2 * BR && d > 0.01) { const nx = dx / d, ny = dy / d, vn = moi.vx * nx + moi.vy * ny; if (vn <= 0) continue; lui = balleNeuve(c.x, c.y); lui.repos = false; lui.vx = nx * vn * 0.95; lui.vy = ny * vn * 0.95; moi.vx -= nx * vn * 0.95; moi.vy -= ny * vn * 0.95; break; } }
  }
  const R = rayonZone(ile, ia.quand + t + 60), dm = Math.hypot(moi.x - cx, moi.y - cy);
  // et s'il ratait sa cible ? un coup qui finirait à l'eau dans le vide ne se tente que si le gain est grand
  const vide = lui && !moi.perdue ? simuler(H, b.x, b.y, a, p, ia.quand, 130, false, ia.eff).perdue : false;
  const note = (vide ? 420 : 0) + (moi.perdue ? 900 : dm * 0.5 + (dm > R - 35 ? 260 : 0)) + (lui ? (lui.perdue ? -1000 : -120 - Math.hypot(lui.x - cx, lui.y - cy) * 0.6) : 0);
  if (note < ia.mieux) { ia.mieux = note; ia.a = a; ia.p = p; ia.l = false; }
}
export function coup(ia) { return { a: ia.a + gauss() * ia.N.ang, p: Math.max(0.04, Math.min(1, ia.p * (1 + gauss() * ia.N.force))), l: ia.l }; }
