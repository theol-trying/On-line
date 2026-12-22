// Vérifie les trous du mini-golf : node outils/verifier-golf.mjs [n° de trous…]
// Géométrie (départ et trou dégagés, chemin jusqu'au trou) puis parties de bots Difficiles : le trou doit se finir, et le par être crédible.
import { TROUS, PARCOURS } from '../public/games/golf/parcours.js';
import { construire, mobiles, pas, frapper, distance, zoneEn, dansZone } from '../public/games/golf/physique.js';
import { MAXC } from '../public/games/golf/shared.js';
import { commencer, essayer, coup } from '../games/golf/bots.js';

const seuls = process.argv.slice(2).map(Number), PARTIES = 12; let erreurs = 0; const ko = m => { erreurs++; console.log('   ✗ ' + m); };
let tSim = 0, nSim = 0;
for (let i = 0; i < TROUS.length; i++) {
  if (seuls.length && seuls.indexOf(i) < 0) continue;
  const D = TROUS[i], H = construire(D), dd = distance(H, D.d[0], D.d[1]);
  if (!PARCOURS[D.th]) ko('parcours inconnu'); if (!(dd < 1e8)) ko('aucun chemin du départ au trou');
  for (const [nom, q] of [['départ', D.d], ['trou', D.h]]) { const z = zoneEn(H, q[0], q[1]); if (z && z.k !== 'pont' && z.k !== 'glace') ko(nom + ' posé sur ' + z.k); if (!(distance(H, q[0], q[1]) < 1e8)) ko(nom + ' dans un mur'); }
  for (const t of D.t || []) { if (!(distance(H, t[0], t[1]) < 1e8)) ko('entrée de tuyau inaccessible'); if (!(distance(H, t[2], t[3]) < 1e8)) ko('sortie de tuyau sans issue'); for (const z of H.z) if (z.k === 'eau' && dansZone(z, t[2], t[3])) ko('sortie de tuyau dans l\'eau'); }
  const res = []; let rates = 0;
  for (let g = 0; g < PARTIES; g++) {
    const b = { x: D.d[0], y: D.d[1], vx: 0, vy: 0, repos: true }; let t = 0, c = 0, sx = b.x, sy = b.y;
    while (!b.dedans && c < MAXC) {
      const ia = commencer(H, b, 2, t); ia.debut = 0; const t0 = performance.now(); while (ia.n < ia.max) { essayer(H, b, ia); nSim++; } tSim += performance.now() - t0;
      t = ia.quand; const k = coup(ia); sx = b.x; sy = b.y; frapper(b, k.a, k.p); c++; let n = 0;
      while (!b.repos && !b.dedans && n++ < 900) { pas(H, b, H.m.length ? mobiles(H, t) : [], null); t++; if (b.perdue) { b.perdue = false; b.x = sx; b.y = sy; b.vx = b.vy = 0; b.repos = true; c++; } if (!(b.x > 0 && b.x < 840 && b.y > 0 && b.y < 840)) { ko('balle sortie du terrain en ' + b.x + ',' + b.y); b.repos = true; break; } }
      if (n >= 900) ko('balle qui ne s\'arrête jamais');
    }
    if (b.dedans) res.push(c); else rates++;
  }
  const moy = res.reduce((s, v) => s + v, 0) / (res.length || 1);
  if (rates > PARTIES * 0.2) ko(rates + ' parties sur ' + PARTIES + ' sans rentrer la balle');
  console.log((String(i).padStart(2) + ' ' + PARCOURS[D.th].i + ' ' + D.n).padEnd(26) + ' par ' + D.par + ' · bots difficiles ' + moy.toFixed(1) + ' coups (min ' + Math.min(...res) + ') · ' + rates + ' échec(s) · chemin ' + Math.round(dd));
}
console.log((erreurs ? '✗ ' + erreurs + ' erreur(s)' : '✓ tous les trous sont jouables') + ' · ' + (tSim / nSim).toFixed(3) + ' ms par coup simulé'); process.exit(erreurs ? 1 : 0);
