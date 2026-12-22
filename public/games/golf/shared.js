// Constantes MINI-GOLF — partagées par le serveur (games/golf/server.js) ET le client (client.js).
// AR = côté du carré de jeu · BR / HR = rayons de la balle et du trou · V0 = vitesse d'un coup à pleine puissance (unités par tick)
// MAXC = coups permis par trou · TROU_S = durée d'un trou · DELAI_S = temps laissé aux derniers une fois la moitié rentrée
export const AR = 840, BR = 10.5, HR = 17, V0 = 26, TICK_HZ = 30, MAXC = 10, TROU_S = 60, DELAI_S = 20, CARTE_S = 5;
export const LONGUEURS = [3, 6, 9];
// score d'un trou non rentré (temps écoulé ou MAXC coups) : jamais mieux que quelqu'un qui l'a fini au même coup
export const penalite = (coups, par) => Math.max(coups + 2, par + 3);
// nom d'un résultat, à partir de l'écart au par
export function nomScore(coups, par) {
  if (coups === 1) return 'TROU EN UN !';
  const e = coups - par;
  return e <= -3 ? 'ALBATROS !' : e === -2 ? 'EAGLE !' : e === -1 ? 'BIRDIE !' : e === 0 ? 'PAR' : e === 1 ? 'BOGEY' : e === 2 ? 'DOUBLE BOGEY' : '+' + e;
}
