// LE PLUS BEAU COUP : chaque coup de la manche est relevé d'après les états reçus ; le plus spectaculaire (distance, rebonds, canon, lob,
// trou en un…) qui finit dans le trou est rejoué à la fin, avant le podium. Purement local, une seule trajectoire gardée.
const MAX_PTS = 700;
export function creerBeauCoup() {
  let cours = [], best = null, lect = null;
  return {
    vider() { cours = []; best = null; lect = null; },
    evenement(f, m) {
      const s = f.seat; if (f.type === 'tir') { cours[s] = { i: m.trous[m.ti], ti: m.ti, seat: s, p: [[m.ht, f.x, f.y, 0]], reb: 0, plus: f.l ? 4 : 0, lob: f.l, c: 0 }; return; }
      const q = cours[s]; if (!q) return; if (f.type === 'mur' || f.type === 'champi' || f.type === 'mob') q.reb++; else if (f.type === 'canon' && f.k === 1) q.plus += 5; else if (f.type === 'tuyau') q.plus += 2; else if (f.type === 'plouf' || f.type === 'ko' || f.type === 'annule') cours[s] = null;
      else if (f.type === 'trou') {
        q.p.push([m.ht, f.x, f.y, 0]); cours[s] = null; let L = 0; for (let i = 1; i < q.p.length; i++) L += Math.min(60, Math.hypot(q.p[i][1] - q.p[i - 1][1], q.p[i][2] - q.p[i - 1][2]));
        q.c = f.c; q.par = f.par; q.note = L / 90 + Math.min(8, q.reb) * 1.3 + q.plus + (f.c === 1 ? 12 : 0) + Math.max(0, f.par - f.c) * 2.5; if (L > 130 && (!best || q.note > best.note)) best = q;
      }
    },
    suivre(m) { for (const p of m.players) { const q = cours[p.seat]; if (!q || p.st !== 1) continue; const d = q.p[q.p.length - 1]; if (m.ht > d[0] && q.p.length < MAX_PTS) q.p.push([m.ht, p.x, p.y, p.z || 0]); } },
    get meilleur() { return best; },
    lancer(now) { if (!best || lect) return false; const P = best.p, n = P[P.length - 1][0] - P[0][0]; lect = { t0: now, n, ms: Math.max(2200, Math.min(5200, n * 33.3 * 1.15)), i: 0 }; return true; },
    actif: now => !!lect && now - lect.t0 < lect.ms + 900,
    passer() { if (lect) lect.t0 = -1e9; },
    image(now) {                                         // { x, y, z, ht, u, trace } : où est la balle rejouée ; u 0..1
      if (!lect || now - lect.t0 >= lect.ms + 900) return null; const u = Math.min(1, (now - lect.t0) / lect.ms), P = best.p, t = P[0][0] + lect.n * u; let i = lect.i; while (i < P.length - 2 && P[i + 1][0] <= t) i++; lect.i = i;
      const a = P[i], b = P[i + 1], k = Math.max(0, Math.min(1, (t - a[0]) / Math.max(1, b[0] - a[0]))), saut = Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 130; return { x: saut ? b[1] : a[1] + (b[1] - a[1]) * k, y: saut ? b[2] : a[2] + (b[2] - a[2]) * k, z: a[3] + (b[3] - a[3]) * k, ht: t, u, i, coup: best };
    },
  };
}
