// Bots du MINI-GOLF : ils essaient des coups « dans leur tête » avec la vraie physique, quelques-uns par tick, et jouent le meilleur
// avec la maladresse de leur niveau. budget() partage le travail entre tous les bots pour ne jamais allonger le tick du serveur.
import { simuler, distance } from '../../public/games/golf/physique.js';
import { V0 } from '../../public/games/golf/shared.js';

// essais par coup · erreur d'angle (rad) et de force (fraction) · réflexion en ticks [min, max]
export const NIVEAUX = [
  { essais: 16, ang: 0.075, force: 0.14, pense: [50, 95] },
  { essais: 36, ang: 0.03, force: 0.06, pense: [34, 70] },
  { essais: 70, ang: 0.013, force: 0.035, pense: [26, 52] },
];
const gauss = () => { let u = 0; while (u < 1e-9) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * Math.random()); };
const forcePour = d => Math.max(0.05, Math.min(1, (d * 0.028 + 2.2 - 1) / (V0 - 1)));   // vitesse qui mène à peu près à la distance d (frein 2,8 % par tick)

export function commencer(H, b, niveau, tick) {
  const N = NIVEAUX[niveau] || NIVEAUX[1], quand = tick + Math.round(N.pense[0] + Math.random() * (N.pense[1] - N.pense[0]));
  return { quand, n: 0, max: N.essais, mieux: 1e9, a: 0, p: 0.3, N };
}
// un essai de plus ; le premier vise tout droit, les suivants explorent puis affinent autour du meilleur
export function essayer(H, b, ia) {
  const dx = H.h[0] - b.x, dy = H.h[1] - b.y, d = Math.hypot(dx, dy); let a, p;
  if (ia.n === 0) { a = Math.atan2(dy, dx); p = forcePour(d); }
  else if (ia.n === 1) { a = Math.atan2(dy, dx); p = Math.min(1, forcePour(d) * 1.15); }
  else if (ia.mieux < 1e8 && ia.n > ia.max * 0.55) { a = ia.a + gauss() * 0.06; p = Math.max(0.05, Math.min(1, ia.p + gauss() * 0.06)); }
  else { a = Math.random() * 6.2831853; p = 0.15 + 0.85 * Math.random(); if (Math.random() < 0.35) a = Math.atan2(dy, dx) + gauss() * 0.5; }
  ia.n++;
  const r = simuler(H, b.x, b.y, a, p, ia.quand - ia.debut, 200);
  const note = r.trou ? -2000 + r.t : (r.perdue ? 700 + distance(H, b.x, b.y) : distance(H, r.x, r.y)) + 6 * p;
  if (note < ia.mieux) { ia.mieux = note; ia.a = a; ia.p = p; }
}
export function coup(ia) { return { a: ia.a + gauss() * ia.N.ang, p: Math.max(0.04, Math.min(1, ia.p * (1 + gauss() * ia.N.force))) }; }
