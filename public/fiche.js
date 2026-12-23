// FICHE JOUEUR (22/12) : statistiques par jeu, badges et records de tour par circuit, calculés dans la page à partir des
// classements déjà reçus (rien de plus à stocker ni à demander au serveur). Ouverte par app.js : bouton 👤, ou clic sur un nom.
// Compatible iOS 15 : ni « ?. » ni « ?? », pas de gap en flex.
import CIRCUITS from './games/micro/circuits/fiches.js';
import { REGLES, regleDe } from './regles.js';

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
// SUCCÈS : trois paliers (bronze, argent, or), ou un seul pour les secrets. Seuils réglés sur les statistiques réelles du site (23/12) : le
// bronze vient dans la première soirée, l'or demande des mois ou un vrai talent. `s.x` = l'entrée « succes » du joueur (games/succes.js).
const x = k => s => nb(s.x[k]);
const BADGES = [
  ['🎖️ Carrière', [
    { e: '🎮', n: 'Habitué', d: 'manches jouées', p: [10, 100, 500], v: s => s.games },
    { e: '🏆', n: 'Vainqueur', d: 'victoires', p: [3, 30, 150], v: s => s.wins },
    { e: '🌍', n: 'Touche-à-tout', d: 'jeux essayés', p: [3, 6, 10], v: s => s.jeux },
    { e: '👑', n: 'Polyvalent', d: 'jeux gagnés au moins une fois', p: [2, 5, 10], v: s => s.jeuxGagnes },
    { e: '🥇', n: 'Patron', d: 'jeux dominés (le plus de victoires)', p: [1, 3, 6], v: s => s.premier },
    { e: '⚡', n: 'Terreur', d: 'éliminations', p: [10, 60, 250], v: s => s.kills },
    { e: '🛡️', n: 'Increvable', d: 'secondes de survie en une manche', p: [60, 120, 240], v: s => s.survie },
    { e: '🔥', n: 'En feu', d: 'victoires de suite', p: [3, 5, 10], v: x('bestSuite') },
    { e: '🤺', n: 'Duelliste', d: 'victoires en duel', p: [3, 20, 80], v: x('duel') },
    { e: '🏟️', n: 'Roi de la foule', d: 'victoires à 6 joueurs ou plus', p: [2, 15, 60], v: x('foule') },
    { e: '🤝', n: 'Esprit d\'équipe', d: 'victoires en équipe', p: [2, 15, 60], v: x('equipe') },
    { e: '🎯', n: 'Grand chelem', d: 'jeux gagnés le même jour', p: [2, 4, 7], v: x('bestGj') },
    { e: '🎪', n: 'Tournoyeur', d: 'tournois gagnés', p: [1, 3, 10], v: x('tg') },
    { e: '📅', n: 'Fidèle', d: 'jours de jeu', p: [3, 15, 60], v: x('jours') },
    { e: '🔮', n: 'Devin', d: 'pronostics réussis', p: [1, 10, 40], v: s => nb(s.de('pronos').bons) },
  ]],
  ['🕹️ Jeu par jeu', [
    { e: '🧱', n: 'Le mur', d: 'renvois à Pong', p: [100, 1000, 5000], v: s => nb(s.de('pong').bounces) },
    { e: '🕸️', n: 'Tisseur', d: 'adversaires enfermés à Tron', p: [3, 20, 80], v: s => nb(s.de('tron').kills) },
    { e: '💥', n: 'Artilleur', d: 'chars détruits', p: [5, 50, 200], v: s => nb(s.de('tank').kills) },
    { e: '💣', n: 'Artificier', d: 'adversaires soufflés à Bomberman', p: [3, 20, 80], v: s => nb(s.de('bomb').kills) },
    { e: '🐍', n: 'Glouton', d: 'points en une manche de Snake', p: [10, 20, 40], v: s => nb(s.de('snake').bestScore) },
    { e: '🍙', n: 'Yokozuna', d: 'adversaires sortis du dohyō', p: [5, 40, 150], v: s => nb(s.de('sumo').kills) },
    { e: '⚽', n: 'Buteur', d: 'buts au Foot', p: [5, 40, 200], v: s => nb(s.de('foot').goals) },
    { e: '🥔', n: 'Mains chaudes', d: 'passes à la Patate', p: [5, 25, 100], v: s => nb(s.de('patate').passes) },
    { e: '👨‍🍳', n: 'Chef cuistot', d: 'explosions offertes', p: [3, 25, 100], v: s => nb(s.de('patate').kills) },
    { e: '🏁', n: 'Pilote', d: 'circuits avec un tour chronométré', p: [3, 7, 12], v: s => s.circuits },
    { e: '⏱️', n: 'Recordman', d: 'records de circuit détenus', p: [1, 3, 6], v: s => s.records },
    { e: '🍾', n: 'Podium', d: 'podiums à Micro Machines', p: [5, 50, 200], v: s => nb(s.de('micro').podiums) },
    { e: '🚗', n: 'Auto-tamponneuse', d: 'voitures poussées dans le vide', p: [1, 10, 40], v: s => nb(s.de('micro').kos) },
    { e: '⛳', n: 'Trou en un', d: 'trous en un au Mini-golf', p: [1, 10, 50], v: s => nb(s.de('golf').hio) },
    { e: '🐦', n: 'Oiseleur', d: 'birdies au Mini-golf', p: [3, 20, 80], v: s => nb(s.de('golf').birdies) },
    { e: '🗺️', n: 'Arpenteur', d: 'trous différents avec un record', p: [9, 18, 36], v: s => s.de('golf').rc ? Object.keys(s.de('golf').rc).length : 0 },
  ]],
  ['🃏 Règles surprises', [
    { e: '🃏', n: 'Imprévisible', d: 'victoires sous une règle surprise', p: [3, 20, 80], v: s => s.surprises },
    { e: '🦎', n: 'Caméléon', d: 'règles différentes domptées', p: [2, 5, 9], v: s => s.reglesGagnees },
  ].concat([['vite', 'Pied au plancher', 'victoires en vitesse double'], ['vagues', 'Cascadeur', 'victoires en montagnes russes'], ['inverse', 'À l\'envers', 'victoires commandes inversées'],
    ['petit', 'Fourmi', 'victoires en tout petit'], ['geant', 'Colosse', 'victoires chez les géants'], ['noir', 'Nyctalope', 'victoires dans le noir'], ['bonus', 'Boulimique', 'victoires sous la pluie de bonus'],
    ['glace', 'Patineur', 'victoires sur le verglas'], ['tangage', 'Loup de mer', 'victoires avec le mal de mer']].map(r => ({ e: regleDe(r[0]).i, n: r[1], d: r[2], p: [1, 5, 15], v: x('rg_' + r[0]) })))],
  ['🤫 Secrets', [
    { e: '🦉', n: 'Oiseau de nuit', d: 'une manche finie entre minuit et 5 h', p: [1], v: x('nuit') },
    { e: '🌋', n: 'Phénix', d: 'gagner après cinq défaites de suite', p: [1], v: x('phenix') },
    { e: '🦸', n: 'Seul contre tous', d: 'battre 4 bots difficiles, seul humain en jeu', p: [1], v: x('robots') },
    { e: '🏝️', n: 'Dernier survivant', d: 'gagner une manche à 10', p: [1], v: x('pleine') },
    { e: '🧳', n: 'Tour du monde', d: 'jouer aux 10 jeux le même jour', p: [1], v: s => nb(s.x.bestJj) >= 10 ? 1 : 0 },
    { e: '🏮', n: 'Lanterne rouge', d: 'finir dernier cinq fois de suite', p: [1], v: s => nb(s.x.bestDern) >= 5 ? 1 : 0 },
    { e: '🙀', n: 'Vendredi 13', d: 'jouer un vendredi 13', p: [1], v: x('v13') },
  ]],
];
const METAL = ['', 'bronze', 'argent', 'or'], palier = (b, v) => { let n = 0; while (n < b.p.length && v >= b.p[n]) n++; return n; };
const metal = (b, n) => n && b.p.length === 1 ? 'or' : METAL[n], poids = (b, n) => n && b.p.length === 1 ? 3 : n;                 // un secret vaut un or
const TOUS = []; BADGES.forEach(g => g[1].forEach(b => TOUS.push(b)));
const MAX = TOUS.reduce((t, b) => t + poids(b, b.p.length), 0);
const TITRES = [[0, 'Débutant'], [6, 'Amateur'], [18, 'Confirmé'], [36, 'Expert'], [62, 'Maître'], [95, 'Légende']];

function stats(nom, boards, jeux) {
  const par = Object.create(null);
  for (const g in boards) { const e = (boards[g] || []).find(x => x && x.name === nom); if (e) par[g] = e; }
  const s = { games: 0, wins: 0, kills: 0, survie: 0, jeux: 0, jeuxGagnes: 0, circuits: 0, records: 0, premier: 0, surprises: 0, reglesGagnees: 0, x: par.succes || {}, de: g => par[g] || {}, tours: [] };
  for (const q of REGLES) { const n = nb(s.x['rg_' + q.id]); s.surprises += n; if (n) s.reglesGagnees++; }
  for (const j of jeux) {
    const e = par[j.id]; if (!e) continue;
    s.games += nb(e.games); s.wins += nb(e.wins); s.kills += nb(e.kills); if (nb(e.games)) s.jeux++; if (nb(e.wins)) s.jeuxGagnes++;
    if (nb(e.wins) && !(boards[j.id] || []).some(o => o && nb(o.wins) > e.wins)) s.premier++;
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

// Palier atteint pour chaque succès : { nom du succès: 0..3 }, comparé d'une fin de manche à l'autre par app.js pour annoncer les nouveaux.
export function niveaux(nom, boards, jeux) { const s = stats(nom, boards, jeux), o = {}; TOUS.forEach(b => { o[b.n] = palier(b, b.v(s)); }); return o; }
export function nouveaux(avant, apres) {
  return TOUS.filter(b => apres[b.n] > (avant[b.n] || 0)).map(b => ({ e: b.e, n: b.n, d: (b.p.length > 1 ? b.p[apres[b.n] - 1] + ' ' : '') + b.d, m: metal(b, apres[b.n]), secret: b.p.length === 1 }));
}
export const points = niv => TOUS.reduce((t, b) => t + poids(b, niv[b.n] || 0), 0);
const titre = pts => { let k = 0; while (k + 1 < TITRES.length && pts >= TITRES[k + 1][0]) k++; return k; };

export function ficheHtml(nom, boards, jeux, outils) {
  const esc = outils.esc, s = stats(nom, boards, jeux), pct = s.games ? Math.round(100 * s.wins / s.games) : 0;
  const carte = b => {
    const v = b.v(s), n = palier(b, v), L = b.p.length, but = b.p[Math.min(n, L - 1)], part = Math.min(1, v / but), cache = L === 1 && !n;
    return { b, n, part, h: '<div class="fbadge ' + metal(b, n) + '" title="' + esc(cache ? 'Succès secret : à toi de trouver' : b.n + ' : ' + v + ' ' + b.d) + '"><span class="fbe">' + (cache ? '❔' : b.e) + '</span><b>' + (cache ? '???' : esc(b.n)) + '</b><small>' + (cache ? 'à découvrir' : esc(b.d)) + '</small>' +
      (L === 1 ? '' : '<i class="fbar"><i style="width:' + Math.round(part * 100) + '%"></i></i><small class="fbn">' + v + (n < L ? ' / ' + but : ' ✓') + '</small>') + '</div>' };
  };
  const groupes = BADGES.map(g => ({ t: g[0], l: g[1].map(carte) })), cartes = []; groupes.forEach(g => g.l.forEach(c => cartes.push(c)));
  const gagnes = cartes.filter(c => c.n).length, niv = {}; cartes.forEach(c => { niv[c.b.n] = c.n; });
  const pts = points(niv), rang = titre(pts), suite = TITRES[rang + 1];
  const proches = cartes.filter(c => c.b.p.length > 1 && c.n < 3 && c.part > 0).sort((a, b) => b.part - a.part).slice(0, 3);
  const noms = []; for (const g in boards) if (g !== 'pronos') for (const e of (boards[g] || [])) if (e && e.name && noms.indexOf(e.name) < 0) noms.push(e.name);
  const devant = noms.filter(n => n !== nom && points(niveaux(n, boards, jeux)) > pts).length;
  const badges = '<div class="fsucces"><div><b>🏅 ' + TITRES[rang][1] + '</b><span>' + pl(pts, 'point', 'points') + ' <small>sur ' + MAX + '</small></span>' + (pts && noms.length > 1 ? '<span>' + (devant ? (devant + 1) + 'ᵉ' : '1er') + ' <small>sur ' + noms.length + '</small></span>' : '') + '</div>' +
    (suite ? '<i class="fbar"><i style="width:' + Math.round(100 * (pts - TITRES[rang][0]) / (suite[0] - TITRES[rang][0])) + '%"></i></i><small>encore ' + pl(suite[0] - pts, 'point', 'points') + ' pour devenir ' + suite[1] + ' (bronze 1, argent 2, or 3)</small>' : '<small>Le plus haut titre du site.</small>') + '</div>' +
    (proches.length ? '<h4>À portée de main</h4><div class="fbadges">' + proches.map(c => c.h).join('') + '</div>' : '') +
    groupes.map(g => '<h4>' + g.t + ' <small>' + g.l.filter(c => c.n).length + ' / ' + g.l.length + '</small></h4><div class="fbadges">' + g.l.map(c => c.h).join('') + '</div>').join('');
  const lignes = jeux.map(j => {
    const e = s.de(j.id), n = nb(e.games); if (!n) return '';
    return '<div class="fjeu"><b>' + esc(j.name) + '</b><span>' + pl(n, 'manche', 'manches') + '</span><span>🏆 ' + nb(e.wins) + ' <small>(' + Math.round(100 * nb(e.wins) / n) + ' %)</small></span>' +
      '<small>' + esc(own(SPECIAL, j.id) ? SPECIAL[j.id](e) : '') + '</small></div>';
  }).join('');
  const jamais = jeux.filter(j => !nb(s.de(j.id).games)).map(j => j.name), med = ['', '🥇', '🥈', '🥉'], pr = s.de('pronos');
  return '<div class="ftete">' + (outils.avatar(nom, 'av favatar') || '<span class="favatar fav0">' + esc(nom.slice(0, 1).toUpperCase()) + '</span>') + '<div><h2>' + esc(nom) + '</h2>' +
      '<p>' + (s.games ? pl(s.games, 'manche', 'manches') + ' · ' + pl(s.wins, 'victoire', 'victoires') + ' (' + pct + ' %)' : 'Aucune manche enregistrée pour l\'instant.') + '</p>' +
      (nb(pr.paris) ? '<p>🔮 ' + nb(pr.bons) + ' / ' + pl(nb(pr.paris), 'pronostic réussi', 'pronostics réussis') + ' · ' + pl(nb(pr.pts), 'point', 'points') + '</p>' : '') + '</div></div>' +
    '<h3 class="fgros">Succès <small>' + gagnes + ' / ' + TOUS.length + '</small></h3>' + badges +
    (lignes ? '<h4>Par jeu</h4>' + lignes + (jamais.length ? '<p class="lbnote">Pas encore joué : ' + esc(jamais.join(', ')) + '.</p>' : '') : '') +
    '<h4>Records du tour <small>Micro Machines</small></h4><div class="ftours">' + s.tours.map(r =>
      '<div class="ftour' + (r.t ? '' : ' vide') + '"><span>' + r.c.emoji + ' ' + esc(r.c.nom) + '</span>' + (r.t ? '<b>' + r.t.toFixed(2).replace('.', ',') + ' s</b><small>' + (med[r.rang] || r.rang + 'ᵉ') + ' sur ' + r.sur + '</small>' : '<small>pas encore de temps</small>') + '</div>').join('') + '</div>';
}
