// Constantes MINI-GOLF — partagées par le serveur (games/golf/server.js) ET le client (client.js).
// AR = côté de la VUE (un trou ordinaire tient dedans ; un « grand trou » est plus vaste, la caméra suit la balle)
// BR / HR = rayons de la balle et du trou · V0 = vitesse d'un coup à pleine puissance (unités par tick)
// MAXC = coups permis par trou · TROU_S / GRAND_S = durée d'un trou / d'un grand trou · DELAI_S = temps laissé aux derniers une fois la moitié rentrée
export const AR = 840, BR = 10.5, HR = 17, V0 = 26, TICK_HZ = 30, MAXC = 10, TROU_S = 60, GRAND_S = 90, DELAI_S = 20, CARTE_S = 5;
export const LONGUEURS = [3, 6, 9];
// score d'un trou non rentré (temps écoulé ou MAXC coups) : jamais mieux que quelqu'un qui l'a fini au même coup
export const penalite = (coups, par) => Math.max(coups + 2, par + 3);
// nom d'un résultat, à partir de l'écart au par
export function nomScore(coups, par) {
  if (coups === 1) return 'TROU EN UN !';
  const e = coups - par;
  return e <= -3 ? 'ALBATROS !' : e === -2 ? 'EAGLE !' : e === -1 ? 'BIRDIE !' : e === 0 ? 'PAR' : e === 1 ? 'BOGEY' : e === 2 ? 'DOUBLE BOGEY' : '+' + e;
}
// Règles de la manche (réglage `formule`) : l'indice voyage dans l'état (opt.rg)
export const REGLES = [
  { id: 'coups', i: '🔢', nom: 'coups', t: 'le moins de coups gagne' },
  { id: 'course', i: '🏁', nom: 'course', t: 'le premier dans le trou marque le plus' },
  { id: 'elim', i: '💀', nom: 'élimination', t: 'le dernier de chaque trou est éliminé' },
  { id: 'bataille', i: '🌊', nom: 'bataille', t: 'pousse les autres à l\'eau, dernier au sec' },
  { id: 'equipe', i: '🤝', nom: 'meilleure balle', t: 'l\'équipe rejoue de sa balle la mieux placée' },
];
export const COUPS = 0, COURSE = 1, ELIM = 2, BATAILLE = 3, MEILLEURE = 4;
// Objets à ramasser (🎁) : 'bonus' = s'arme pour ton prochain coup · 'malus' = gêne le prochain coup des adversaires · 'tout de suite' = effet immédiat
export const OBJETS = [
  { id: 'super', i: '🚀', nom: 'Super-putt', k: 'bonus', d: 'coup moitié plus puissant' },
  { id: 'colle', i: '🍯', nom: 'Balle collante', k: 'bonus', d: 'colle au premier mur, tombe dans le trou à toute vitesse' },
  { id: 'fantome', i: '👻', nom: 'Balle fantôme', k: 'bonus', d: 'traverse les murets et les pièges' },
  { id: 'geante', i: '🎳', nom: 'Balle géante', k: 'bonus', d: 'pousse tout le monde, le trou l\'avale plus facilement' },
  { id: 'vent', i: '🌬️', nom: 'Rafale', k: 'malus', d: 'le vent dévie leur prochain coup' },
  { id: 'brouille', i: '😵', nom: 'Visée brouillée', k: 'malus', d: 'leur ligne de visée disparaît' },
  { id: 'retreci', i: '🤏', nom: 'Trou rétréci', k: 'malus', d: 'leur trou devient tout petit' },
  { id: 'savon', i: '🧼', nom: 'Sol savonneux', k: 'malus', d: 'leur balle glisse beaucoup trop loin' },
  { id: 'annule', i: '↩️', nom: 'Coup annulé', k: 'tout de suite', d: 'ton dernier coup n\'a jamais existé' },
  { id: 'aimant', i: '🧲', nom: 'Aimant', k: 'bonus', d: 'le trou attire ta balle' },
  { id: 'visee', i: '🔭', nom: 'Longue-vue', k: 'bonus', d: 'la ligne de visée va jusqu\'à l\'arrêt' },
];
export const O_SUPER = 0, O_COLLE = 1, O_FANTOME = 2, O_GEANTE = 3, O_VENT = 4, O_BROUILLE = 5, O_RETRECI = 6, O_SAVON = 7, O_ANNULE = 8, O_AIMANT = 9, O_VISEE = 10;
export const M_VENT = 1, M_BROUILLE = 2, M_RETRECI = 4, M_SAVON = 8;    // malus subis au prochain coup (champ `ma`, bits)
export const RAMASSE = 24, RAYON_PLOT = 13, RAYON_RAFALE = 135;         // boîte ramassée à cette distance · farces : rayon de l'obstacle posé, portée de la rafale
