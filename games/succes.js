// SUCCÈS (23/12) : ce que les classements des jeux ne retiennent pas (séries, victoires sous une règle surprise, jours joués, tournois…).
// Module pur, sans hub : une entrée par pseudo dans le classement « succes », lue par la fiche joueur (public/fiche.js). Le hub appelle
// compter() pour chaque humain à la fin d'une vraie manche et tournoi() à la fin d'un tournoi. Que des nombres (et `jour`, `gj`, `jj` : la
// journée en cours), pour rester fusionnables (leaderboard.js · fusionEntree).
//   suite / bestSuite   victoires de suite (en cours, record)      pertes / phenix   défaites de suite, victoires après 5 défaites de suite
//   dern / bestDern     dernières places de suite                  rg_<règle>        victoires sous cette règle surprise
//   duel · foule · pleine · equipe · robots   victoires à 2 · à 6 ou plus · à 10 · en équipe · seul humain contre 4 bots difficiles ou plus
//   jours · nuit · v13  jours joués, manches finies entre minuit et 5 h, un vendredi 13 (heure de Paris)
//   bestJj · bestGj     jeux différents joués / gagnés dans une même journée       tj · tg   tournois joués, gagnés
const HORLOGE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'long', hourCycle: 'h23' });
export function quand(ms) {
  const p = {}; for (const x of HORLOGE.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { jour: p.year + '-' + p.month + '-' + p.day, h: Number(p.hour), v13: p.weekday === 'vendredi' && p.day === '13' };
}
const plus = (e, k, n = 1) => { e[k] = (typeof e[k] === 'number' ? e[k] : 0) + n; };
const maxi = (e, k, v) => { if (!(e[k] >= v)) e[k] = v; };
// q : { jeu, n (participants, bots compris), gagne, nul, dernier, equipe, robots, regle, t (ms) }
export function compter(e, q) {
  const d = quand(q.t);
  if (e.jour !== d.jour) { e.jour = d.jour; e.jj = []; e.gj = []; plus(e, 'jours'); }
  if (!Array.isArray(e.jj)) e.jj = []; if (!Array.isArray(e.gj)) e.gj = [];
  if (!e.jj.includes(q.jeu)) e.jj.push(q.jeu); maxi(e, 'bestJj', e.jj.length);
  if (d.h < 5) plus(e, 'nuit'); if (d.v13) plus(e, 'v13');
  if (q.n < 2) return e;                                               // seul en piste : ni victoire ni défaite
  if (q.gagne) {
    plus(e, 'suite'); maxi(e, 'bestSuite', e.suite); if (e.pertes >= 5) plus(e, 'phenix'); e.pertes = 0; e.dern = 0;
    if (!e.gj.includes(q.jeu)) e.gj.push(q.jeu); maxi(e, 'bestGj', e.gj.length);
    if (q.n === 2) plus(e, 'duel'); if (q.n >= 6) plus(e, 'foule'); if (q.n >= 10) plus(e, 'pleine');
    if (q.equipe) plus(e, 'equipe'); if (q.robots) plus(e, 'robots'); if (q.regle) plus(e, 'rg_' + q.regle);
    return e;
  }
  e.suite = 0; if (q.nul) return e;                                    // un nul coupe la série sans compter comme une défaite
  plus(e, 'pertes'); if (q.dernier) { plus(e, 'dern'); maxi(e, 'bestDern', e.dern); } else e.dern = 0;
  return e;
}
export function tournoi(e, gagne) { plus(e, 'tj'); if (gagne) plus(e, 'tg'); return e; }
// Lit la manche dans l'instantané de fin : ce que vaut le siège `s`, ou null s'il n'a pas joué lui-même (absent, remplacé par un bot).
export function bilan(snap, s, jeu, regle, t) {
  const L = (snap.players || []).filter(p => p && p.playing), p = (snap.players || [])[s];
  if (!p || !p.playing || p.bot) return null;
  const gagne = snap.winner >= 0 && p.team === snap.winner, bots = L.filter(x => x.bot).length;
  const dur = jeu === 'pong' ? ['hard', 'insane'].includes((snap.opts || {}).botDiff) : snap.botDiff >= 2;     // Pong range sa difficulté en toutes lettres
  return { jeu, n: L.length, gagne, nul: !(snap.winner >= 0), dernier: !gagne && L.length >= 3 && p.place === Math.max(...L.map(x => x.place || 0)),
    equipe: gagne && L.filter(x => x.team === p.team).length > 1, robots: gagne && dur && bots >= 4 && bots === L.length - 1, regle: regle || '', t };
}
