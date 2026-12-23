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
  // coup lobé : le fer passe sous la balle, elle siffle en montant
  lob: (S, a) => { const p = k01(a, 0.5); S.choc({ f: 700 + 300 * p, f2: 360, dur: 0.05, gain: 0.12 + 0.1 * p, clic: 0.9, fClic: 3800, reverb: 0.2 }); S.souffle({ dur: 0.1, f1: 3000, f2: 1200, gain: 0.09, q: 1.1, reverb: 0.2 }); S.ton({ f: 520, f2: 980 + 300 * p, dur: 0.34 + 0.2 * p, onde: 'sine', gain: 0.045, attaque: 0.05, retard: 0.03, reverb: 0.4 }); },
  // la balle retombe sur le gazon ; arg = vitesse de chute 0..1
  pose: (S, a) => { if (!S.limite('pose', 60)) return; const p = k01(a, 0.5); S.membrane({ f: S.varier(120, 0.1), dur: 0.11, gain: 0.08 + 0.16 * p, clic: 0.25, reverb: 0.2 }); S.bruit({ dur: 0.07, couleur: 'rose', filtre: { type: 'lowpass', f: 900 }, attaque: 0.002, gain: 0.08 + 0.1 * p, reverb: 0.2 }); },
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
  // canon : la balle roule dans le tube, puis BOUM
  canonIn: S => { S.choc({ f: 300, f2: 170, dur: 0.09, gain: 0.2, clic: 0.5, fClic: 1500, reverb: 0.3 }); for (let i = 0; i < 6; i++) S.bruit({ dur: 0.05, couleur: 'blanc', filtre: { type: 'highpass', f: 4200 }, attaque: 0.002, gain: 0.05 + 0.012 * i, retard: 0.1 + i * 0.09, reverb: 0.2, varie: 0.3 }); },
  canon: S => { if (!S.limite('canon', 120)) return; S.membrane({ f: 62, dur: 0.5, gain: 0.42, clic: 0.6, reverb: 0.5 }); S.bruit({ dur: 0.42, couleur: 'rose', filtre: { type: 'lowpass', f: 2200, f2: 260 }, attaque: 0.003, gain: 0.4, reverb: 0.5 }); S.souffle({ dur: 0.5, f1: 900, f2: 2400, gain: 0.09, q: 1.3, retard: 0.08, reverb: 0.4 }); },
  // interrupteur, puis la porte qui grince
  porte: S => { S.choc({ f: 520, f2: 300, dur: 0.05, gain: 0.18, clic: 0.8, fClic: 2600, reverb: 0.2 }); S.ton({ f: 170, f2: 260, dur: 0.5, onde: 'creux', gain: 0.07, attaque: 0.05, retard: 0.08, vibrato: { f: 13, prof: 1.5 }, reverb: 0.45 }); S.membrane({ f: 85, dur: 0.2, gain: 0.2, clic: 0.3, retard: 0.55, reverb: 0.4 }); },
  // boîte 🎁 ramassée · objet armé · malus envoyé · refusé · coup annulé
  boite: S => { S.accord({ notes: [659.25, 830.61, 987.77, 1318.5], ecart: 0.05, onde: 'doux', dur: 0.24, gain: 0.08, attaque: 0.003, reverb: 0.35 }); S.bruit({ dur: 0.1, couleur: 'blanc', filtre: { type: 'highpass', f: 3600 }, attaque: 0.002, gain: 0.06, reverb: 0.3 }); },
  arme: S => { S.ton({ f: 420, f2: 1260, dur: 0.24, onde: 'doux', gain: 0.11, attaque: 0.01, reverb: 0.3 }); S.fm({ f: 1680, ratio: 2, indice: 1, dur: 0.3, gain: 0.05, retard: 0.18, reverb: 0.4 }); },
  malus: S => { S.accord({ notes: [466.16, 440, 311.13], ecart: 0.08, onde: 'creux', dur: 0.26, gain: 0.07, attaque: 0.006, reverb: 0.35 }); S.ton({ f: 260, f2: 120, dur: 0.4, onde: 'doux', gain: 0.1, attaque: 0.02, retard: 0.2, vibrato: { f: 8, prof: 1.4 }, reverb: 0.4 }); },
  refus: S => { if (!S.limite('refus', 150)) return; for (let i = 0; i < 2; i++) S.ton({ f: 190, dur: 0.08, onde: 'creux', gain: 0.1, attaque: 0.004, retard: i * 0.11, reverb: 0.15 }); },
  annule: S => { S.ton({ f: 1100, f2: 330, dur: 0.34, onde: 'doux', gain: 0.1, attaque: 0.01, vibrato: { f: 20, prof: 1 }, reverb: 0.4 }); S.choc({ f: 700, f2: 480, dur: 0.05, gain: 0.12, clic: 0.6, fClic: 2600, retard: 0.32, reverb: 0.2 }); },
  // farceurs : obstacle planté, obstacle renversé, rafale
  obstacle: S => { S.choc({ f: 340, f2: 190, dur: 0.07, gain: 0.22, clic: 0.6, fClic: 1900, reverb: 0.2 }); S.ton({ f: 300, f2: 480, glisse: 0.4, dur: 0.14, onde: 'doux', gain: 0.09, attaque: 0.004, retard: 0.05, reverb: 0.2 }); },
  plot: S => { S.corde({ f: S.varier(160, 0.1), dur: 0.14, gain: 0.16, clarte: 0.3, reverb: 0.2 }); for (let i = 0; i < 3; i++) S.choc({ f: 420 - i * 50, f2: 240, dur: 0.04, gain: 0.12 * (1 - i * 0.25), clic: 0.4, fClic: 1500, retard: 0.07 + i * 0.07, reverb: 0.2, varie: 0.1 }); },
  rafale: S => { S.souffle({ dur: 0.7, f1: 300, f2: 2600, gain: 0.3, q: 1.1, reverb: 0.4 }); S.souffle({ dur: 0.5, f1: 2200, f2: 500, gain: 0.16, q: 1.6, retard: 0.25, reverb: 0.4 }); },
  // Bataille : dernier au sec · élimination · record battu · balle d'équipe choisie
  sec: S => { S.accord({ notes: [392, 523.25, 659.25, 783.99], ecart: 0.09, onde: 'doux', dur: 0.5, gain: 0.1, attaque: 0.005, reverb: 0.4 }); bravo(S, 24, 1, 0.12, 0.2); },
  elim: S => { S.membrane({ f: 70, dur: 0.6, gain: 0.32, clic: 0.4, reverb: 0.6 }); S.accord({ notes: [311.13, 293.66, 233.08], ecart: 0.16, onde: 'creux', dur: 0.42, gain: 0.08, attaque: 0.01, retard: 0.08, reverb: 0.5 }); },
  record: S => { S.accord({ notes: [783.99, 987.77, 1174.7, 1568], ecart: 0.07, onde: 'doux', dur: 0.5, gain: 0.09, attaque: 0.003, reverb: 0.45 }); S.fm({ f: 2349, ratio: 2, indice: 1.2, dur: 0.7, gain: 0.05, retard: 0.28, reverb: 0.5 }); bravo(S, 26, 1.1, 0.12, 0.35); },
  meilleure: S => { S.accord({ notes: [523.25, 698.46], ecart: 0.1, onde: 'doux', dur: 0.3, gain: 0.09, attaque: 0.004, reverb: 0.35 }); S.choc({ f: 900, f2: 520, dur: 0.05, gain: 0.12, clic: 0.6, fClic: 2600, retard: 0.02, reverb: 0.2 }); },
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
  { k: 'tir', arg: 0.2, nom: 'Petit putt' }, { k: 'tir', arg: 1, nom: 'Coup à fond' }, { k: 'lob', arg: 0.7, nom: 'Coup lobé' }, { k: 'pose', arg: 0.7, nom: 'La balle retombe' }, { k: 'mur', arg: 0.3, nom: 'Muret (effleuré)' }, { k: 'mur', arg: 1, nom: 'Muret (fort)' },
  { k: 'mob', nom: 'Aile de moulin / chaloupe / pingouin' }, { k: 'champi', nom: 'Champignon : boïng' }, { k: 'choc', arg: 0.7, nom: 'Deux balles se cognent' },
  { k: 'plouf', nom: 'À l\'eau !' }, { k: 'plouf', arg: 1, nom: 'Avalée par le trou noir' }, { k: 'turbo', nom: 'Tapis turbo' }, { k: 'tuyau', nom: 'Tuyau' }, { k: 'canonIn', nom: 'Dans le canon' }, { k: 'canon', nom: 'Le canon tire' }, { k: 'porte', nom: 'Interrupteur et porte' },
  { k: 'boite', nom: 'Boîte à objet' }, { k: 'arme', nom: 'Objet armé' }, { k: 'malus', nom: 'Malus' }, { k: 'refus', nom: 'Impossible' }, { k: 'annule', nom: 'Coup annulé' }, { k: 'obstacle', nom: 'Farceur : obstacle' }, { k: 'plot', nom: 'Obstacle renversé' }, { k: 'rafale', nom: 'Farceur : rafale' },
  { k: 'sec', nom: 'Dernier au sec' }, { k: 'elim', nom: 'Éliminé' }, { k: 'record', nom: 'Record du trou' }, { k: 'meilleure', nom: 'Balle d\'équipe choisie' },
  { k: 'trou', arg: 0, nom: 'Dans le trou (bogey)' }, { k: 'trou', arg: 1, nom: 'Dans le trou (par)' }, { k: 'trou', arg: 2, nom: 'Birdie (applaudissements)' }, { k: 'trou', arg: 3, nom: 'Trou en un (ovation)' },
  { k: 'rate', nom: 'Trou non terminé' }, { k: 'delai', nom: 'Plus que 20 secondes' }, { k: 'suite', nom: 'Trou suivant' }, { k: 'count', nom: 'Décompte' }, { k: 'go', nom: 'C\'est parti' }, { k: 'win', nom: 'Victoire' },
];
