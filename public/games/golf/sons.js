// Bruitages du MINI-GOLF — recettes jouées par la boîte partagée public/sfx.js (module pur, aucun import) ; écoute sur /sons.html.
// Palette : petits bruits secs et précis (putter, muret de bois, gobelet), en plein air ; applaudissements polis pour un beau coup.
export const SALLE = { duree: 0.6, mix: 0.1, clarte: 0.6 };
export const NIVEAU = 1;
const rnd = (a, b) => a + Math.random() * (b - a);
const k01 = (a, d) => typeof a === 'number' && isFinite(a) ? Math.max(0, Math.min(1, a)) : d;
// applaudissements : claquements de mains aléatoires, qui montent puis s'éteignent
function bravo(S, n, dur, g, r) { for (let i = 0; i < n; i++) { const t = i / n; S.bruit({ dur: rnd(0.012, 0.022), couleur: 'blanc', filtre: { type: 'bandpass', f: rnd(1100, 2300), q: 1.6 }, attaque: 0.001, gain: g * Math.sin(Math.PI * (0.15 + 0.8 * t)) * rnd(0.6, 1), retard: r + dur * t + rnd(0, 0.03), reverb: 0.35, varie: 0.2 }); } }
export const SONS = {
  // putt : la tête du putter claque la balle ; arg = force du coup 0..1
  tir: (S, a) => { const p = k01(a, 0.5); S.choc({ f: 900 + 500 * p, f2: 420, dur: 0.05, gain: 0.12 + 0.16 * p, clic: 0.8, fClic: 3200, reverb: 0.2 }); S.fm({ f: 1900 + 400 * p, ratio: 1.41, indice: 0.8, dur: 0.12, gain: 0.03 + 0.03 * p, reverb: 0.25 }); if (p > 0.6) S.souffle({ dur: 0.16, f1: 900, f2: 2600, gain: 0.1 * p, q: 1.2, retard: 0.01, reverb: 0.2 }); },
  // rebond sur le muret : « toc » de bois creux ; arg = vitesse d'impact 0..1
  mur: (S, a) => { if (!S.limite('mur', 45)) return; const p = k01(a, 0.5); S.corde({ f: S.varier(210 + 90 * p, 0.12), dur: 0.12, gain: 0.08 + 0.14 * p, clarte: 0.35, reverb: 0.25 }); S.choc({ f: 480, f2: 260, dur: 0.045, gain: 0.06 + 0.14 * p, clic: 0.5, fClic: 1700, reverb: 0.2, varie: 0.12 }); },
  // aile de moulin, chaloupe, pingouin : choc plus sourd
  mob: S => { if (!S.limite('mob', 90)) return; S.membrane({ f: S.varier(150, 0.1), dur: 0.16, gain: 0.2, clic: 0.4, reverb: 0.3 }); S.corde({ f: 130, dur: 0.18, gain: 0.1, clarte: 0.25, reverb: 0.3 }); },
  // champignon : « boïng »
  champi: S => { if (!S.limite('champi', 60)) return; S.ton({ f: 190, f2: 620, glisse: 0.35, dur: 0.3, onde: 'doux', gain: 0.2, attaque: 0.004, vibrato: { f: 17, prof: 1.6 }, reverb: 0.3, varie: 0.08 }); S.membrane({ f: 120, dur: 0.12, gain: 0.12, clic: 0.3, reverb: 0.2 }); },
  // deux balles qui se cognent : « clac » de bille
  choc: (S, a) => { if (!S.limite('choc', 40)) return; const p = k01(a, 0.5); S.fm({ f: S.varier(2500, 0.06), ratio: 1.73, indice: 1.1, dur: 0.07, gain: 0.07 + 0.08 * p, attaque: 0.001, reverb: 0.2 }); S.choc({ f: 1300, f2: 800, dur: 0.03, gain: 0.1 + 0.08 * p, clic: 0.9, fClic: 4200, reverb: 0.15 }); },
  // à l'eau : « plouf » + gouttes ; arg = 1 : trou noir (aspiration)
  plouf: (S, a) => {
    if (a) { S.ton({ f: 700, f2: 60, dur: 0.7, onde: 'sine', gain: 0.2, attaque: 0.01, vibrato: { f: 9, prof: 1 }, reverb: 0.6 }); S.souffle({ dur: 0.6, f1: 2600, f2: 200, gain: 0.16, q: 1.4, reverb: 0.5 }); return; }
    S.ton({ f: 300, f2: 90, dur: 0.16, onde: 'sine', gain: 0.24, attaque: 0.004, reverb: 0.3 }); S.bruit({ dur: 0.34, couleur: 'rose', filtre: { type: 'bandpass', f: 1500, f2: 500, q: 0.9 }, attaque: 0.012, gain: 0.32, retard: 0.03, reverb: 0.3 });
    for (let i = 0; i < 5; i++) { const f = rnd(700, 1500); S.ton({ f: f, f2: f * 1.5, dur: 0.05, onde: 'sine', gain: 0.05, attaque: 0.003, retard: 0.16 + i * 0.06 + rnd(0, 0.03), reverb: 0.35 }); }
  },
  turbo: S => { if (!S.limite('turbo', 120)) return; S.souffle({ dur: 0.34, f1: 500, f2: 3600, gain: 0.22, q: 1.6, reverb: 0.3 }); S.ton({ f: 320, f2: 1100, dur: 0.26, onde: 'creux', gain: 0.06, attaque: 0.01, reverb: 0.3 }); },
  tuyau: S => { for (let i = 0; i < 4; i++) S.ton({ f: 260 + i * 120, f2: 420 + i * 150, dur: 0.07, onde: 'doux', gain: 0.12, attaque: 0.004, retard: i * 0.06, reverb: 0.4 }); S.choc({ f: 380, f2: 200, dur: 0.06, gain: 0.12, clic: 0.4, retard: 0.27, reverb: 0.3 }); },
  // la balle tombe dans le gobelet : roulé de plastique ; arg = 0 bogey et plus, 1 par, 2 birdie, 3 trou en un
  trou: (S, a) => {
    const n = typeof a === 'number' ? a | 0 : 1; [0, 0.07, 0.12, 0.16, 0.19].forEach((r, i) => { S.choc({ f: 620 - i * 40, f2: 330, dur: 0.04, gain: 0.17 * (1 - i * 0.16), clic: 0.6, fClic: 2200, retard: r, reverb: 0.3, varie: 0.08 }); });
    if (n >= 1) S.accord({ notes: n >= 3 ? [523.25, 659.25, 783.99, 1046.5] : n === 2 ? [523.25, 659.25, 783.99] : [523.25, 783.99], ecart: 0.07, onde: 'doux', dur: 0.4, gain: 0.08, attaque: 0.004, retard: 0.2, reverb: 0.4 });
    if (n >= 2) bravo(S, n >= 3 ? 46 : 20, n >= 3 ? 1.5 : 0.8, 0.13, 0.35); if (n >= 3) S.foule({ dur: 1.5, gain: 0.1, elan: 0.15, retard: 0.3 });
  },
  rate: S => { S.accord({ notes: [392, 369.99, 311.13], ecart: 0.13, onde: 'doux', dur: 0.3, gain: 0.09, attaque: 0.01, reverb: 0.35 }); },
  delai: S => { for (let i = 0; i < 2; i++) S.fm({ f: 1244.5, ratio: 2.8, indice: 1, dur: 0.5, gain: 0.08, retard: i * 0.18, reverb: 0.4 }); },
  suite: S => { S.accord({ notes: [392, 523.25, 659.25], ecart: 0.06, onde: 'doux', dur: 0.3, gain: 0.08, attaque: 0.004, reverb: 0.35 }); },
  count: S => { S.corde({ f: 520, dur: 0.16, gain: 0.16, clarte: 0.5, reverb: 0.25 }); S.choc({ f: 700, f2: 480, dur: 0.05, gain: 0.12, clic: 0.5, fClic: 2400, reverb: 0.2 }); },
  go: S => { S.accord({ notes: [523.25, 659.25, 1046.5], ecart: 0.03, onde: 'doux', dur: 0.5, gain: 0.1, attaque: 0.004, reverb: 0.4 }); S.choc({ f: 1100, f2: 480, dur: 0.05, gain: 0.14, clic: 0.8, fClic: 3200, reverb: 0.2 }); },
  win: S => { S.accord({ notes: [523.25, 659.25, 783.99, 1046.5], ecart: 0.12, onde: 'doux', dur: 0.8, gain: 0.1, attaque: 0.005, reverb: 0.45 }); bravo(S, 60, 2, 0.13, 0.3); S.foule({ dur: 1.8, gain: 0.09, elan: 0.2, retard: 0.25 }); },
};
export const DEMO = [
  { k: 'tir', arg: 0.2, nom: 'Petit putt' }, { k: 'tir', arg: 1, nom: 'Coup à fond' }, { k: 'mur', arg: 0.3, nom: 'Muret (effleuré)' }, { k: 'mur', arg: 1, nom: 'Muret (fort)' },
  { k: 'mob', nom: 'Aile de moulin / chaloupe / pingouin' }, { k: 'champi', nom: 'Champignon : boïng' }, { k: 'choc', arg: 0.7, nom: 'Deux balles se cognent' },
  { k: 'plouf', nom: 'À l\'eau !' }, { k: 'plouf', arg: 1, nom: 'Avalée par le trou noir' }, { k: 'turbo', nom: 'Tapis turbo' }, { k: 'tuyau', nom: 'Tuyau' },
  { k: 'trou', arg: 0, nom: 'Dans le trou (bogey)' }, { k: 'trou', arg: 1, nom: 'Dans le trou (par)' }, { k: 'trou', arg: 2, nom: 'Birdie (applaudissements)' }, { k: 'trou', arg: 3, nom: 'Trou en un (ovation)' },
  { k: 'rate', nom: 'Trou non terminé' }, { k: 'delai', nom: 'Plus que 20 secondes' }, { k: 'suite', nom: 'Trou suivant' }, { k: 'count', nom: 'Décompte' }, { k: 'go', nom: 'C\'est parti' }, { k: 'win', nom: 'Victoire' },
];
