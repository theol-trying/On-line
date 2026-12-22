// PRONOSTICS (22/12) : un éliminé — ou un spectateur — parie sur le vainqueur de la manche en cours. Module pur, sans hub :
// le hub lui passe les instantanés (players, winner) et diffuse ce qu'il renvoie. Un seul pari par personne et par manche.
// Points = nombre d'équipes encore en lice au moment du pari, moins une : parier tôt, quand rien n'est joué, rapporte plus.
export function creerPronos() {
  let paris = new Map();                                        // identité → { nom, seat, team, pts }
  const enLice = ps => new Set(ps.filter(p => p.playing && p.alive).map(p => p.team));
  return {
    vider() { const v = paris.size > 0; paris = new Map(); return v; },
    a: id => paris.has(id),
    // siege = celui du parieur (-1 : spectateur) ; cible = siège du joueur (donc de l'équipe) sur qui il parie
    parier(id, nom, siege, cible, snap) {
      const ps = (snap && snap.players) || [], moi = siege >= 0 ? ps[siege] : null, p = Number.isInteger(cible) ? ps[cible] : null;
      if (paris.has(id) || !snap || snap.gs !== 'play' || !p || !p.playing || !p.alive) return false;
      if (moi && moi.playing && (moi.alive || moi.rvn)) return false;      // encore en jeu (rvn : revenant de Bomberman, il peut encore gagner)
      const n = enLice(ps).size;
      if (n < 2) return false;
      paris.set(id, { nom, seat: p.seat, team: p.team, pts: n - 1 });
      return true;
    },
    liste: () => [...paris.values()].map(x => ({ n: x.nom || 'Joueur', s: x.seat })),
    // Fin de manche : [{ id, n, ok, pts }]. Égalité (winner < 0) : personne n'a deviné.
    resultat(snap) { return [...paris].map(([id, x]) => { const ok = snap.winner >= 0 && x.team === snap.winner; return { id, n: x.nom || 'Joueur', ok, pts: ok ? x.pts : 0 }; }); },
  };
}
