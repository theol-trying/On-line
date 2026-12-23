// RÈGLES SURPRISES (23/12) — la liste, commune au serveur (tirage : games/surprise.js) et à la page (annonce : surprise.js). Ni DOM ni hasard ici.
// À chaque manche, le hub tire une règle parmi celles du jeu ; les jeux lisent `room.regle` au départ de la manche, la page lit `surp` dans l'instantané.
//   vite     tout le jeu avance deux fois plus vite (hub)            vagues   par vagues : 6 s normales, 4 s doublées (hub)
//   inverse  commandes inversées (hub ; au golf, la visée : client)  noir     obscurité, sauf autour de soi (client : creerNoir)
//   tangage  le terrain se balance (CSS seul)                        petit / geant   terrain immense / de poche (taille d'arène de chaque jeu)
//   bonus    bonus en pluie (chaque jeu)                             glace    plus d'adhérence (jeux à inertie)
export const REGLES = [
  { id: 'vite', i: '⚡', nom: 'Vitesse double', d: 'tout va deux fois plus vite' },
  { id: 'vagues', i: '🎢', nom: 'Montagnes russes', d: 'ça s\'emballe, ça se calme, ça s\'emballe…' },
  { id: 'inverse', i: '🔄', nom: 'Commandes inversées', d: 'la gauche, c\'est la droite ; le haut, c\'est le bas' },
  { id: 'petit', i: '🔍', nom: 'Tout petit', d: 'un terrain immense, des joueurs minuscules' },
  { id: 'geant', i: '🐘', nom: 'Géants', d: 'un terrain de poche, des joueurs énormes' },
  { id: 'noir', i: '🌑', nom: 'Dans le noir', d: 'on ne voit que tout près de soi, et un éclair de temps en temps' },
  { id: 'bonus', i: '🎁', nom: 'Pluie de bonus', d: 'des objets partout, tout le temps' },
  { id: 'glace', i: '🧊', nom: 'Verglas', d: 'plus personne ne freine' },
  { id: 'tangage', i: '🌊', nom: 'Mal de mer', d: 'le terrain tangue' },
];
const COMMUNES = ['vite', 'vagues', 'inverse', 'petit', 'geant', 'noir', 'bonus', 'tangage'], AVEC_GLACE = COMMUNES.concat('glace');
export const REGLES_DE = {
  pong: COMMUNES, tron: COMMUNES, tank: COMMUNES, bomb: COMMUNES, snake: COMMUNES,
  sumo: AVEC_GLACE, foot: AVEC_GLACE, patate: AVEC_GLACE, micro: AVEC_GLACE,
  golf: ['vite', 'inverse', 'petit', 'geant', 'noir', 'bonus', 'glace'],   // la visée se fait au doigt : pas de terrain qui tangue
};
// Là où la règle ne fait pas exactement la même chose, la phrase change.
const PRECIS = {
  pong: { petit: 'un terrain immense, des raquettes minuscules', geant: 'un terrain de poche, des raquettes énormes', inverse: 'le haut, c\'est le bas ; la gauche, c\'est la droite' },
  snake: { bonus: 'des pommes partout' }, bomb: { bonus: 'chaque caisse cache un objet' },
  micro: { petit: 'vu de très haut, les voitures sont minuscules', geant: 'le nez dans le guidon : on ne voit pas loin', inverse: 'la gauche, c\'est la droite ; accélérer, c\'est freiner' },
  golf: { petit: 'le trou est minuscule', geant: 'des balles énormes, qui bousculent tout', inverse: 'la balle part à l\'opposé de ta visée', glace: 'les balles glissent beaucoup trop loin', noir: 'on ne voit que sa balle et le trou' },
};
export function regleDe(id, jeu) {
  for (let k = 0; k < REGLES.length; k++) if (REGLES[k].id === id) {
    const r = REGLES[k], p = PRECIS[jeu] && PRECIS[jeu][id];
    return { id: r.id, i: r.i, nom: r.nom, d: p || r.d };
  }
  return null;
}
export const tailleRegle = r => r === 'petit' ? 1.45 : r === 'geant' ? 0.72 : 1;      // échelle du terrain (la taille des joueurs, elle, ne change pas)
