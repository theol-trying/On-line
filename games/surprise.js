// RÈGLE SURPRISE d'une manche, côté serveur : réglage du salon, tirage, inversion des commandes, vitesse. Liste et textes : public/regles.js.
import { REGLES, REGLES_DE } from '../public/regles.js';

// Essais et tests : REGLE_SURPRISE=petit impose une règle à chaque manche, REGLE_SURPRISE=jamais n'en tire aucune (cadences et tailles mesurées par les tests).
const FORCE = process.env.REGLE_SURPRISE || '';
const connue = id => typeof id === 'string' && REGLES.some(r => r.id === id);
const OPP = Object.assign(Object.create(null), { up: 'down', down: 'up', left: 'right', right: 'left' });
const VAGUE_MS = 10000, VAGUE_CALME = 6000;

export function creerSurprise() {
  let freq = 2, sans = [], choisi = false, derniere = '';   // freq : 2 à chaque manche · 1 une sur trois · 0 jamais ; sans : règles écartées par le game master
  return {
    reglage: () => ({ f: freq, sans, d: choisi ? undefined : 1 }),   // d : réglage d'origine, jamais touché (la page du game master renvoie alors le sien)
    regler(m) {
      if (m.f === 0 || m.f === 1 || m.f === 2) freq = m.f;
      if (Array.isArray(m.sans)) sans = [...new Set(m.sans.filter(connue))];
      choisi = true;
    },
    // Règle de la manche qui va partir, '' s'il n'y en a pas. n : participants, bots compris (seul, on s'entraîne : pas de surprise).
    // fixe : la manche doit être la même pour tous ; hors : règles sans effet dans le mode choisi (`sansRegles()` du jeu).
    tirer(gid, n, fixe, hors) {
      const L = (Object.hasOwn(REGLES_DE, gid) ? REGLES_DE[gid] : []).filter(r => !hors || !hors.includes(r));
      if (FORCE) return L.includes(FORCE) ? FORCE : '';
      if (!freq || n < 2 || fixe || (freq === 1 && Math.random() >= 1 / 3)) return '';
      const ok = L.filter(r => !sans.includes(r)), neuves = ok.filter(r => r !== derniere), T = neuves.length ? neuves : ok;   // jamais deux fois de suite la même
      return T.length ? T[Math.floor(Math.random() * T.length)] : '';
    },
    jouee(r) { if (r) derniere = r; },
    vitesse: (r, ms) => r === 'vite' || (r === 'vagues' && ms % VAGUE_MS >= VAGUE_CALME) ? 2 : 1,
  };
}
// Commandes inversées : appliqué aux messages des HUMAINS (les bots n'en envoient pas). Mini-golf : c'est la page qui retourne la visée,
// pour que la ligne montre le vrai coup.
export function inverser(gid, m) {
  if (gid === 'golf') return m;
  if (m.t === 'dir') return typeof m.d === 'string' && m.d in OPP ? { ...m, d: OPP[m.d] } : m;
  if (m.t !== 'input') return m;
  const r = { ...m, up: gid === 'pong' ? m.dn : m.down, dn: m.up, down: m.up, left: m.right, right: m.left, fwd: m.back, back: m.fwd };
  if (typeof m.mx === 'number') r.mx = -m.mx;
  if (typeof m.my === 'number') r.my = -m.my;
  return r;
}
