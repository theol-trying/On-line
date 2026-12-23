// Ralenti final et plus belle action (public/ralenti.js + journal de public/finpartie.js), sans navigateur : enchaînement des séquences,
// choix du moment, passage au clavier, cas où le dernier coup est le plus beau. `node test/ralenti.mjs`
import { createRalenti } from '../public/ralenti.js';
import { creerJournal, blocFin } from '../public/finpartie.js';

let ko = 0;
const ok = (nom, v) => { console.log((v ? '  ✅ ' : '  ❌ ') + nom); if (!v) ko++; };
let T = 0; Object.defineProperty(globalThis.performance, 'now', { value: () => T, configurable: true });

// Une manche de `sec` secondes à 20 instantanés/s ; coups = { ms: [siège, texte, poids, bilan] } ; fin = appelée sur le dernier état.
function manche(sec, coups, o) {
  o = o || {};
  const RL = createRalenti({ windowMs: 1400, slow: 0.4 }), J = creerJournal({ ralenti: RL });
  T = 1000; J.debut(T);
  let t0 = T, n = Math.round(sec * 20);
  for (let i = 0; i <= n; i++) {
    T = t0 + i * 50;
    RL.push({ gs: i === n ? 'over' : 'play', round: 1, n: i, players: [{ name: 'Zoé', seat: 0 }, { name: 'Max', seat: 1 }] }, T);
    const c = coups[i * 50]; if (c && !(o.apres && i === n)) J.moment(T, ...c);
  }
  const lance = RL.start(T, o.opt);
  if (o.apres && coups[n * 50]) J.moment(T, ...coups[n * 50]);
  return { RL, J, lance, t0 };
}
// Joue tout le rejeu image par image ; renvoie les séquences vues : { titre, de, a, ms }
function jouer(RL, passerA) {
  const vus = []; let t = T;
  for (let i = 0; i < 2000; i++) {
    T = t + i * 16;
    if (passerA && passerA.includes(i)) RL.passer();
    const f = RL.frame(T); if (!f) break;
    if (f.debut) vus.push({ vedette: RL.vedette(T), de: f.a.n * 50, t: T });
    vus[vus.length - 1].a = f.b.n * 50; vus[vus.length - 1].ms = T - vus[vus.length - 1].t;
  }
  return vus;
}

{
  const { RL, lance } = manche(20, { 5000: [1, 'double', 8], 9000: [0, 'simple', 3], 20000: [0, 'finit', 3] });
  const v = jouer(RL);
  ok('deux séquences : ralenti final puis plus belle action', lance && v.length === 2 && v[0].vedette === -1 && v[1].vedette === 1);
  ok('ralenti final : les 1,4 dernières secondes', v[0].de >= 18500 && v[0].de <= 18650 && v[0].a === 20000);
  ok('plus belle action : de ~1,6 s avant à ~0,7 s après', v[1].de >= 3350 && v[1].de <= 3500 && v[1].a >= 5650 && v[1].a <= 5750);
  ok('durées bornées (' + v.map(x => x.ms).join(' + ') + ' ms)', v[0].ms <= 3600 && v[1].ms > 2500 && v[1].ms <= 4500);
  ok('un seul rejeu par manche', RL.start(T) === false && RL.frame(T) === null);
}
{
  const { RL } = manche(20, { 5000: [1, 'simple', 3], 20000: [0, 'double', 8] });
  const v = jouer(RL);
  ok('le dernier coup est le plus beau : une seule séquence, à son nom', v.length === 1 && v[0].vedette === 0);
}
{
  const { RL } = manche(20, { 5000: [1, 'simple', 3], 20000: [0, 'double', 8] }, { apres: true });
  const v = jouer(RL);
  ok('…même annoncé juste après start() (Snake, Bomberman)', v.length === 1 && v[0].vedette === 0);
}
{
  const { RL } = manche(20, { 5000: [1, 'a', 5], 9000: [0, 'b', 5], 20000: [0, 'sans faute', 9, true] });
  const v = jouer(RL);
  ok('à égalité le premier ; un bilan de fin n\'est jamais rejoué', v.length === 2 && v[1].vedette === 1);
}
{
  const { RL } = manche(20, { 5000: [1, 'petit', 2] });
  ok('rien de marquant : seulement le ralenti final', jouer(RL).length === 1);
}
{
  const { RL } = manche(20, { 5000: [1, 'double', 8] }, { opt: { final: false } });
  const v = jouer(RL);
  ok('sans coup décisif (course) : la plus belle action seule', v.length === 1 && v[0].vedette === 1);
  ok('…et rien du tout s\'il n\'y en a pas', manche(20, {}, { opt: { final: false } }).lance === false);
}
{
  const { RL } = manche(20, { 5000: [1, 'double', 8] });
  const v = jouer(RL, [20, 22, 30]);                    // appui, clic du même appui, second appui trop proche : une seule séquence passée
  ok('un appui passe le ralenti final, pas la plus belle action', v.length === 2 && v[0].ms < 400 && v[1].ms > 2500);
  const m2 = manche(20, { 5000: [1, 'double', 8] }), w = jouer(m2.RL, [20, 80]);
  ok('un second appui passe la plus belle action', w.length === 2 && w[1].ms < 1100);
  const m3 = manche(20, { 5000: [1, 'double', 8] }); m3.RL.frame(T); m3.RL.skip();
  ok('skip() arrête tout', m3.RL.active(T) === false && m3.RL.frame(T) === null);
}
{
  const { RL } = manche(20, { 5000: [1, 'double', 8] });
  RL.push({ gs: 'countdown', round: 2, players: [] }, T + 100);
  ok('nouvelle manche : tout est oublié', RL.active(T) === false && RL.start(T + 200) === false);
}
{
  const { J } = manche(20, { 5000: [1, 'a fait un doublé', 8], 20000: [0, 'a gagné sans <perdre>', 9, true] });
  const h = blocFin(J, { nom: s => ['Zoé', 'Max'][s] });
  ok('carte de fin : l\'action rejouée en « Meilleure action », le constat en « Exploit », textes échappés', /Meilleure action.*Max.*doublé/.test(h) && /Exploit.*Zoé.*sans &lt;perdre&gt;/.test(h));
}
console.log(ko ? '\n❌ ' + ko + ' échec(s)' : '\n✅ Ralenti et plus belle action : tout est vert');
process.exit(ko ? 1 : 0);
