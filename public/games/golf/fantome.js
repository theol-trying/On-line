// FANTÔME du mini-golf : la balle translucide de TA meilleure partie sur ce trou (le moins de coups, puis le temps), à suivre ou à battre.
// Tout reste dans le navigateur (localStorage, un relevé de 1 à 4 Ko par trou) ; relevé même bouton éteint. Jamais avec un objet ni en équipe.
// iOS 15 : ni « ?. » ni « ?? ».
const CLE = 'pong-lan-golf-fantome';
const lire = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
export function creerFantomeGolf() {
  let actif = lire(CLE) !== '0', cle = '', best = null, rec = null, i = 0;     // best : { c coups, t ticks, p: [tick, x, y, …] }
  const charger = k => { cle = k; best = null; rec = null; i = 0; try { const d = JSON.parse(lire(CLE + ':' + k) || 'null'); if (d && d.c > 0 && d.t > 0 && Array.isArray(d.p) && d.p.length >= 6 && d.p.length % 3 === 0) best = d; } catch (e) {} };
  return {
    get actif() { return actif; }, get coups() { return best ? best.c : 0; },
    basculer() { actif = !actif; ecrire(CLE, actif ? '1' : '0'); return actif; },
    // à chaque état reçu ; k = clé du trou ('' : pas de relevé). Renvoie 'record' quand la partie qui s'achève devient le nouveau fantôme.
    suivre(m, siege, k) {
      if (k !== cle) charger(k); const p = siege >= 0 ? m.players[siege] : null; if (!k || !p || m.gs !== 'play' || m.ph || !p.playing || !p.alive || p.bot || p.ai) { if (m.gs !== 'paused') rec = null; return ''; }
      if (p.st !== 2 && m.ht < 40 && !rec) rec = { p: [m.ht, Math.round(p.x), Math.round(p.y)] }; if (!rec) return '';
      const P = rec.p, n = P.length, bouge = Math.abs(P[n - 2] - p.x) + Math.abs(P[n - 1] - p.y) > 1; if (bouge && (m.ht - P[n - 3] >= 3 || p.st === 2)) { if (m.ht - P[n - 3] > 8) P.push(m.ht - 3, P[n - 2], P[n - 1]); P.push(m.ht, Math.round(p.x), Math.round(p.y)); }
      if (p.st !== 2) return ''; const fini = p.cs[p.cs.length - 1] === p.c, r = rec; rec = null; if (!fini || r.p.length > 3600) return '';
      if (best && (p.c > best.c || (p.c === best.c && m.ht >= best.t))) return ''; const prem = !best; best = { c: p.c, t: m.ht, p: r.p }; i = 1e9; ecrire(CLE + ':' + cle, JSON.stringify(best)); return prem ? '' : 'record';
    },
    position(t) {
      if (!actif || !best) return null; const P = best.p, n = P.length / 3; if (t < P[0] || t > P[(n - 1) * 3] + 12) return null; if (i > n - 2 || P[i * 3] > t) i = 0; while (i < n - 2 && P[(i + 1) * 3] <= t) i++;
      const a = i * 3, b = a + 3, u = Math.max(0, Math.min(1, (t - P[a]) / Math.max(1, P[b] - P[a]))), loin = Math.abs(P[b + 1] - P[a + 1]) + Math.abs(P[b + 2] - P[a + 2]) > 130; return loin ? { x: P[u < 0.5 ? a + 1 : b + 1], y: P[u < 0.5 ? a + 2 : b + 2] } : { x: P[a + 1] + (P[b + 1] - P[a + 1]) * u, y: P[a + 2] + (P[b + 2] - P[a + 2]) * u };
    },
  };
}
// records de tous les joueurs pour un trou, d'après le classement : { c, cn, s, sn } (0 : aucun)
export function recordsDuTrou(board, k) {
  const r = { c: 0, cn: '', s: 0, sn: '' }, own = (o, c) => (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, c) && o[c] > 0 ? o[c] : 0);
  for (const e of board) { const c = own(e.rc, k), s = own(e.rs, k); if (c && (!r.c || c < r.c)) { r.c = c; r.cn = e.name; } if (s && (!r.s || s < r.s)) { r.s = s; r.sn = e.name; } } return r;
}
