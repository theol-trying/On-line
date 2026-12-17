// Test : à Bomberman, un joueur n'est jamais figé dans un obstacle — zéro dépendance, déterministe.
//
//    node test/bomberman-coincement.mjs          (npm test le lance après test/fins-de-manche.mjs)
//
// Deux retours de partie (17/12) :
//   1. « les bombes nous bloquent en les posant, même nos propres bombes » : un joueur à cheval sur la case où arrive une
//      bombe (posée par un voisin, ou par lui-même avec la bombe en ligne) n'était pas autorisé à la traverser — seul celui
//      dont le CENTRE était sur la case l'était — et sa hitbox restait dans un obstacle : plus un seul pas possible ;
//   2. « bloqués par les blocs qui tombent à la fin » : un bloc de mort subite qui tombe à cheval sur un joueur (sans le
//      tuer, ou sur un joueur protégé) l'emmurait.
// On place les joueurs à la main dans un couloir dégagé (lecture de l'état vivant par g._etat()), puis on vérifie qu'ils
// bougent. Sort en code 1 au moindre échec.

for (const k of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'LEADERBOARD_KEY', 'AVATAR_KEY', 'ADMIN_KEY', 'LEADERBOARD_FILE']) delete process.env[k];
const G = (await import('../games/bomb/server.js')).default;
const { GW, CELL } = await import('../public/games/bomb/shared.js');

let echecs = 0;
const ok = (nom, cond, detail) => { console.log((cond ? '  ✓ ' : '  ✗ ') + nom + (cond || !detail ? '' : ' — ' + detail)); if (!cond) echecs++; };
const ccx = c => (c + 0.5) * CELL, idx = (gx, gy) => gy * GW + gx;

function nouvellePartie() {
  const members = [];
  const room = { get members() { return members; }, memberById: id => members.find(m => m.id === id), broadcast() {}, send() {} };
  const g = G.create(room);
  const A = { id: 'a', name: 'A' }, B = { id: 'b', name: 'B' };
  members.push(A, B); g.onJoin(A); g.onJoin(B);
  g.onMessage(A, { t: 'start' });
  for (let i = 0; i < 400 && g._etat().gameState !== 'play'; i++) g.tick();
  const st = g._etat();
  const pa = st.players.find(p => p.member === A), pb = st.players.find(p => p.member === B);
  // couloir dégagé : rangée 1, cases 2 à 6 (la rangée impaire n'a pas de piliers) ; on retire murs, bombes et bonus
  for (let x = 2; x <= 6; x++) st.cells[idx(x, 1)] = 0;
  for (const b of st.bombs) b.dead = true;
  pa.bombsActive = 0; pb.bombsActive = 0; pa.invulnUntil = 0; pb.invulnUntil = 0;
  pb.x = ccx(9); pb.y = ccx(9);                                        // B loin, sauf s'il sert au scénario
  return { g, A, B, pa, pb };
}
const avance = (g, n) => { for (let i = 0; i < n; i++) g.tick(); };

console.log('Bomberman : jamais figé dans un obstacle');
const DEBORD = 10;                                                     // centre en (3,1) décalé de 10 px vers la droite : la hitbox (rayon 12) mord sur la case (4,1)

{ // 1a. bombe posée par un voisin sur la case qu'on chevauche
  const { g, A, B, pa, pb } = nouvellePartie();
  pa.x = ccx(3) + DEBORD; pa.y = ccx(1); pb.x = ccx(4); pb.y = ccx(1);
  g.onMessage(B, { t: 'bomb' });
  const x0 = pa.x;
  g.onMessage(A, { t: 'input', left: true }); avance(g, 8);
  ok('à cheval sur la bombe d\'un voisin : on s\'en dégage', pa.x < x0 - 4, 'x ' + x0 + ' → ' + pa.x);
}
{ // 1b. sa propre bombe en ligne, posée sur la case devant soi qu'on chevauche
  const { g, A, pa } = nouvellePartie();
  pa.x = ccx(3) + DEBORD; pa.y = ccx(1); pa.face = { x: 1, y: 0 }; pa.line = true; pa.maxBombs = 3;
  g.onMessage(A, { t: 'bomb' });
  const x0 = pa.x;
  g.onMessage(A, { t: 'input', left: true }); avance(g, 8);
  ok('à cheval sur sa propre bombe en ligne : on s\'en dégage', pa.x < x0 - 4, 'x ' + x0 + ' → ' + pa.x);
}
{ // 2a. bloc de mort subite tombé sur la case qu'on chevauche (le centre est à côté : le bloc ne tue pas)
  const { g, A, pa } = nouvellePartie();
  pa.x = ccx(3) + DEBORD; pa.y = ccx(1);
  g._etat().cells[idx(4, 1)] = 1;
  const x0 = pa.x;
  g.onMessage(A, { t: 'input', left: true }); avance(g, 8);
  ok('bloc tombé à cheval sur soi : on peut encore bouger', pa.x < x0 - 4, 'x ' + x0 + ' → ' + pa.x);
}
{ // 2b. bloc tombé PILE sur un joueur protégé : il est recalé sur une case libre voisine
  const { g, pa } = nouvellePartie();
  pa.x = ccx(4); pa.y = ccx(1); pa.invulnUntil = 1e9;
  g._etat().cells[idx(4, 1)] = 1;
  avance(g, 2);
  const c = g._etat().cells[idx(Math.floor(pa.x / CELL), Math.floor(pa.y / CELL))];
  ok('protégé sous un bloc tombé : recalé sur une case libre', c !== 1 && pa.alive, 'case ' + Math.floor(pa.x / CELL) + ',' + Math.floor(pa.y / CELL) + ' = ' + c);
}
{ // 3. contrôle : une bombe qu'on a quittée redevient un obstacle (le correctif ne la rend pas traversable)
  const { g, A, pa } = nouvellePartie();
  pa.x = ccx(3); pa.y = ccx(1);
  g.onMessage(A, { t: 'bomb' });
  g.onMessage(A, { t: 'input', left: true }); avance(g, 30);
  g.onMessage(A, { t: 'input', right: true }); avance(g, 30);
  ok('une bombe quittée bloque de nouveau', pa.x + 12 < 3 * CELL + 1, 'x = ' + pa.x);
}

if (echecs) { console.log(`✗ ${echecs} échec(s)`); process.exit(1); }
console.log('✅ Bomberman : aucun joueur figé');
