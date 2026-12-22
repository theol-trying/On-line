// FICHE JOUEUR (22/12) : statistiques par jeu, badges et records de tour par circuit, calculés dans la page à partir des
// classements déjà reçus (rien de plus à stocker ni à demander au serveur). Ouverte par app.js : bouton 👤, ou clic sur un nom.
// Compatible iOS 15 : ni « ?. » ni « ?? », pas de gap en flex.
import CIRCUITS from './games/micro/circuits/fiches.js';

const cle = c => c.v > 1 ? c.id + '@' + c.v : c.id;                 // = cleRecord() de games/micro/shared.js, sans charger le jeu
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const nb = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const tps = s => s >= 60 ? Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') : Math.round(s) + ' s';
const pl = (n, un, des) => n + ' ' + (n > 1 ? des : un);

// Ce qui rend une ligne de jeu parlante : [champ, texte]. Le reste (manches, victoires) est commun à tous.
const SPECIAL = {
  pong: e => pl(nb(e.kills), 'élimination', 'éliminations') + ' · ' + pl(nb(e.bounces), 'renvoi', 'renvois'),
  tron: e => pl(nb(e.kills), 'adversaire enfermé', 'adversaires enfermés'),
  tank: e => pl(nb(e.kills), 'char détruit', 'chars détruits'),
  bomb: e => pl(nb(e.kills), 'adversaire soufflé', 'adversaires soufflés'),
  snake: e => 'meilleur score ' + nb(e.bestScore),
  sumo: e => pl(nb(e.kills), 'sortie du cercle', 'sorties du cercle'),
  foot: e => pl(nb(e.goals), 'but', 'buts'),
  patate: e => pl(nb(e.kills), 'explosion offerte', 'explosions offertes') + ' · ' + pl(nb(e.passes), 'passe', 'passes'),
  micro: e => pl(nb(e.podiums), 'podium', 'podiums'),
  golf: e => pl(nb(e.hio), 'trou en un', 'trous en un') + ' · ' + pl(nb(e.birdies), 'birdie', 'birdies'),
};
// Badges à trois paliers (bronze, argent, or). Seuils réglés sur les statistiques réelles du site (22/12) : le bronze vient dans
// la première soirée, l'or demande des mois ou un vrai talent.
const BADGES = [
  { e: '🎮', n: 'Habitué', d: 'manches jouées', p: [10, 100, 500], v: s => s.games },
  { e: '🏆', n: 'Vainqueur', d: 'victoires', p: [3, 30, 150], v: s => s.wins },
  { e: '🌍', n: 'Touche-à-tout', d: 'jeux essayés', p: [3, 6, 10], v: s => s.jeux },
  { e: '👑', n: 'Polyvalent', d: 'jeux gagnés au moins une fois', p: [2, 5, 10], v: s => s.jeuxGagnes },
  { e: '⚡', n: 'Terreur', d: 'éliminations', p: [10, 60, 250], v: s => s.kills },
  { e: '🛡', n: 'Increvable', d: 'secondes de survie en une manche', p: [60, 120, 240], v: s => s.survie },
  { e: '⚽', n: 'Buteur', d: 'buts au Foot', p: [5, 40, 200], v: s => nb(s.de('foot').goals) },
  { e: '🐍', n: 'Glouton', d: 'points en une manche de Snake', p: [10, 20, 40], v: s => nb(s.de('snake').bestScore) },
  { e: '🥔', n: 'Mains chaudes', d: 'passes à la Patate', p: [5, 25, 100], v: s => nb(s.de('patate').passes) },
  { e: '⛳', n: 'Trou en un', d: 'trous en un au Mini-golf', p: [1, 10, 50], v: s => nb(s.de('golf').hio) },
  { e: '🏁', n: 'Pilote', d: 'circuits avec un tour chronométré', p: [3, 7, 12], v: s => s.circuits },
  { e: '⏱', n: 'Recordman', d: 'records de circuit détenus', p: [1, 3, 6], v: s => s.records },
  { e: '🔮', n: 'Devin', d: 'pronostics réussis', p: [1, 10, 40], v: s => nb(s.de('pronos').bons) },
];
const METAL = ['', 'bronze', 'argent', 'or'];

function stats(nom, boards, jeux) {
  const par = Object.create(null);
  for (const g in boards) { const e = (boards[g] || []).find(x => x && x.name === nom); if (e) par[g] = e; }
  const s = { games: 0, wins: 0, kills: 0, survie: 0, jeux: 0, jeuxGagnes: 0, circuits: 0, records: 0, de: g => par[g] || {}, tours: [] };
  for (const j of jeux) {
    const e = par[j.id]; if (!e) continue;
    s.games += nb(e.games); s.wins += nb(e.wins); s.kills += nb(e.kills); if (nb(e.games)) s.jeux++; if (nb(e.wins)) s.jeuxGagnes++;
    s.survie = Math.max(s.survie, Math.floor(nb(e.bestSurvivalSec)));
  }
  const bl = s.de('micro').bl;
  for (const c of CIRCUITS) {                                        // record du joueur sur la version actuelle du tracé, et son rang
    const k = cle(c), t = own(bl, k) ? nb(bl[k]) : 0;
    const tous = (boards.micro || []).map(e => own(e.bl, k) ? nb(e.bl[k]) : 0).filter(x => x > 0);
    const rang = t > 0 ? 1 + tous.filter(x => x < t).length : 0;
    if (t > 0) { s.circuits++; if (rang === 1) s.records++; }
    s.tours.push({ c, t, rang, sur: tous.length });
  }
  return s;
}

export function ficheHtml(nom, boards, jeux, outils) {
  const esc = outils.esc, s = stats(nom, boards, jeux), pct = s.games ? Math.round(100 * s.wins / s.games) : 0;
  let gagnes = 0;
  const badges = BADGES.map(b => {
    const v = b.v(s); let n = 0; while (n < 3 && v >= b.p[n]) n++;
    if (n) gagnes++;
    const but = n < 3 ? b.p[n] : b.p[2], part = Math.min(1, v / but);
    return { n, h: '<div class="fbadge ' + METAL[n] + '" title="' + esc(b.n + ' : ' + v + ' ' + b.d) + '"><span class="fbe">' + b.e + '</span><b>' + esc(b.n) + '</b><small>' + esc(b.d) + '</small>' +
      '<i class="fbar"><i style="width:' + Math.round(part * 100) + '%"></i></i><small class="fbn">' + v + (n < 3 ? ' / ' + but : ' ✓') + '</small></div>' };
  });
  const lignes = jeux.map(j => {
    const e = s.de(j.id), n = nb(e.games); if (!n) return '';
    return '<div class="fjeu"><b>' + esc(j.name) + '</b><span>' + pl(n, 'manche', 'manches') + '</span><span>🏆 ' + nb(e.wins) + ' <small>(' + Math.round(100 * nb(e.wins) / n) + ' %)</small></span>' +
      '<small>' + esc(own(SPECIAL, j.id) ? SPECIAL[j.id](e) : '') + '</small></div>';
  }).join('');
  const jamais = jeux.filter(j => !nb(s.de(j.id).games)).map(j => j.name), med = ['', '🥇', '🥈', '🥉'], pr = s.de('pronos');
  return '<div class="ftete">' + (outils.avatar(nom, 'av favatar') || '<span class="favatar fav0">' + esc(nom.slice(0, 1).toUpperCase()) + '</span>') + '<div><h2>' + esc(nom) + '</h2>' +
      '<p>' + (s.games ? pl(s.games, 'manche', 'manches') + ' · ' + pl(s.wins, 'victoire', 'victoires') + ' (' + pct + ' %)' : 'Aucune manche enregistrée pour l\'instant.') + '</p>' +
      (nb(pr.paris) ? '<p>🔮 ' + nb(pr.bons) + ' / ' + pl(nb(pr.paris), 'pronostic réussi', 'pronostics réussis') + ' · ' + pl(nb(pr.pts), 'point', 'points') + '</p>' : '') + '</div></div>' +
    '<h4>Badges <small>' + gagnes + ' / ' + BADGES.length + '</small></h4><div class="fbadges">' + badges.map(b => b.h).join('') + '</div>' +
    (lignes ? '<h4>Par jeu</h4>' + lignes + (jamais.length ? '<p class="lbnote">Pas encore joué : ' + esc(jamais.join(', ')) + '.</p>' : '') : '') +
    '<h4>Records du tour <small>Micro Machines</small></h4><div class="ftours">' + s.tours.map(r =>
      '<div class="ftour' + (r.t ? '' : ' vide') + '"><span>' + r.c.emoji + ' ' + esc(r.c.nom) + '</span>' + (r.t ? '<b>' + r.t.toFixed(2).replace('.', ',') + ' s</b><small>' + (med[r.rang] || r.rang + 'ᵉ') + ' sur ' + r.sur + '</small>' : '<small>pas encore de temps</small>') + '</div>').join('') + '</div>';
}
