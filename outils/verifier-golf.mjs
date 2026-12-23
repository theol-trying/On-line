// Vérifie les trous du mini-golf : node outils/verifier-golf.mjs [n° de trous…]
// Géométrie (départ et trou dégagés, chemin entre les deux, interrupteur accessible, canon qui retombe au sec) puis parties de bots
// difficiles : la balle ne sort jamais du terrain, chaque trou se finit. Les arènes de la Bataille : personne ne tombe sans jouer avant la fonte.
import { TROUS, PARCOURS, cleTrou } from '../public/games/golf/parcours.js';
import { construire, mobiles, pas, frapper, distance, zoneEn, dansZone, trouEn, balleNeuve, tombeCanon } from '../public/games/golf/physique.js';
import { MAXC } from '../public/games/golf/shared.js';
import { commencer, essayer, coup, gauss } from '../games/golf/bots.js';

const seuls = process.argv.slice(2).map(Number), PARTIES = 12; let erreurs = 0; const ko = m => { erreurs++; console.log('   ✗ ' + m); };
let tSim = 0, nSim = 0; const cles = new Set();
for (let i = 0; i < TROUS.length; i++) {
  if (seuls.length && seuls.indexOf(i) < 0) continue;
  const D = TROUS[i], H = construire(D); if (!PARCOURS[D.th]) ko('parcours inconnu'); const cle = cleTrou(i); if (cles.has(cle)) ko('clé de record en double : ' + cle); cles.add(cle);
  const nom = (String(i).padStart(2) + ' ' + PARCOURS[D.th].i + ' ' + D.n).padEnd(32), dedans = b => b.x > 0 && b.x < H.W && b.y > 0 && b.y < H.L;
  if (D.arene) {                                         // arène : les 10 départs au sec, stables 20 s, tous noyés après la fonte s'ils restent au bord
    let sec = 0; for (let s = 0; s < 10; s++) { const a = s * Math.PI / 5, b = balleNeuve(420 + Math.cos(a) * D.ds, 420 + Math.sin(a) * D.ds); for (let t = 0; t < 600 && !b.perdue; t++) pas(H, b, H.m.length ? mobiles(H, t) : [], null, t); if (!b.perdue) sec++; }
    if (sec < 10) ko((10 - sec) + ' départ(s) à l\'eau sans avoir joué'); let coule = 0; for (let s = 0; s < 10; s++) { const a = s * Math.PI / 5, b = balleNeuve(420 + Math.cos(a) * D.ds, 420 + Math.sin(a) * D.ds); for (let t = 600; t < 1800 && !b.perdue; t++) pas(H, b, H.m.length ? mobiles(H, t) : [], null, t); if (b.perdue) coule++; }
    if (coule < 6) ko('la fonte n\'emporte que ' + coule + ' balles sur 10'); console.log(nom + ' arène · ' + coule + '/10 emportées par la fonte'); continue;
  }
  const dd = distance(H, D.d[0], D.d[1]); if (!(dd < 1e8)) ko('aucun chemin du départ au trou');
  const lieux = [['départ', D.d], ['trou', D.h]]; if (H.hm) for (let t = 0; t < H.hm.T; t += 10) lieux.push(['trou mobile', trouEn(H, t).slice()]);
  for (const [n, q] of lieux) { const z = zoneEn(H, q[0], q[1], 0); if (z && z.k !== 'pont' && z.k !== 'glace') ko(n + ' posé sur ' + z.k); if (!(distance(H, q[0], q[1], true) < 1e8)) ko(n + ' dans un mur'); }
  for (const t of D.t || []) { if (!(distance(H, t[0], t[1]) < 1e8)) ko('entrée de tuyau inaccessible'); if (!(distance(H, t[2], t[3]) < 1e8)) ko('sortie de tuyau sans issue'); for (const z of H.z) if (z.k === 'eau' && dansZone(z, t[2], t[3])) ko('sortie de tuyau dans l\'eau'); }
  if (H.o && !(distance(H, H.o.b[0], H.o.b[1]) < 1e8)) ko('interrupteur inaccessible');
  for (const k of H.k) { let sec = 0, pire = ''; for (let j = 0; j < 24; j++) { const c = tombeCanon(H, k, (k.T || 1) * j / 24); if (c) sec++; else pire = j; } if (sec < 20) ko('canon : ' + (24 - sec) + ' tirs sur 24 à l\'eau'); }
  const res = []; let rates = 0, lobs = 0, noyades = 0;
  for (let g = 0; g < PARTIES; g++) {
    const b = balleNeuve(D.d[0], D.d[1]); let t = 0, c = 0, sx = b.x, sy = b.y; H.ouv = 0;
    while (!b.dedans && c < MAXC) {
      const ia = commencer(H, b, 2, t), t0 = performance.now(); while (ia.n < ia.max) { essayer(H, b, ia); nSim++; } tSim += performance.now() - t0;
      t = ia.quand; const k = coup(ia); sx = b.x; sy = b.y; if (k.l) { lobs++; k.a += gauss() * 0.035; k.p = Math.min(1, k.p * (1 + gauss() * 0.05)); } frapper(b, k.a, k.p, k.l); c++; let n = 0;
      while (!b.repos && !b.dedans && n++ < 1000) { const ev = {}; pas(H, b, H.m.length ? mobiles(H, t) : [], ev, t); if (ev.bouton) H.ouv = t + H.o.d; t++; if (b.perdue) { noyades++; b.perdue = false; b.x = sx; b.y = sy; b.z = 0; b.vx = b.vy = b.vz = 0; b.repos = true; c++; } if (!dedans(b)) { ko('balle sortie du terrain en ' + b.x + ',' + b.y); b.repos = true; break; } }
      if (n >= 1000) ko('balle qui ne s\'arrête jamais (' + Math.round(b.x) + ',' + Math.round(b.y) + ')');
    }
    if (b.dedans) res.push(c); else rates++;
  }
  // coups au hasard, lobs, super-putts et balles spéciales : jamais hors du terrain, jamais sans fin
  for (let q = 0; q < 160; q++) { const b = balleNeuve(D.d[0], D.d[1]); for (let c = 0, t = q * 7; c < 4 && !b.dedans; c++) { b.sup = q % 5 === 1; b.col = q % 5 === 2; b.fan = q % 5 === 3; b.gea = q % 5 === 4; b.sav = q % 7 === 0; b.aim = q % 11 === 0; frapper(b, Math.random() * 6.2832, Math.random(), q % 2 === 0); let n = 0; while (!b.repos && !b.dedans && !b.perdue && n++ < 1000) pas(H, b, H.m.length ? mobiles(H, ++t) : [], null, t); if (n >= 1000) ko('effet : balle sans fin'); if (!dedans(b) || !Number.isFinite(b.x + b.y)) { ko('effet ' + (q % 5) + ' : balle hors du terrain ' + b.x + ',' + b.y); break; } if (b.perdue) break; } }
  const moy = res.reduce((s, v) => s + v, 0) / (res.length || 1);
  if (rates > PARTIES * 0.2) ko(rates + ' parties sur ' + PARTIES + ' sans rentrer la balle');
  console.log(nom + ' par ' + D.par + ' · bots difficiles ' + moy.toFixed(1) + ' coups (min ' + Math.min(...res) + ') · ' + rates + ' échec(s) · ' + lobs + ' lobs · ' + noyades + ' pertes · chemin ' + Math.round(dd));
}
console.log((erreurs ? '✗ ' + erreurs + ' erreur(s)' : '✓ tous les trous sont jouables') + ' · ' + (tSim / nSim).toFixed(3) + ' ms par coup simulé'); process.exit(erreurs ? 1 : 0);
