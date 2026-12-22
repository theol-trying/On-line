// FANTÔME (22/12) : la voiture translucide de TON meilleur tour, à suivre ou à battre. Désactivé par défaut (bouton 👻 du salon).
// Tout reste dans le navigateur : le tour est relevé ici, d'après les positions reçues (10 points par seconde, 6 à 10 Ko par
// circuit et par sens), et rangé dans localStorage. Le serveur n'en sait rien, les autres joueurs ne le voient pas.
// Le relevé tourne même bouton éteint : à l'activation, le fantôme est déjà là. Compatible iOS 15 (ni « ?. » ni « ?? »).
const CLE = 'pong-lan-fantome', PAS = 0.095;                       // PAS : écart minimal entre deux points (s)
const lire = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };   // navigation privée, mémoire pleine : tant pis

export function creerFantome() {
  let actif = lire(CLE) === '1', cle = '', best = null, rec = null, prevPg = 0, i = 0, ecart = null;
  // best / rec : { s: temps du tour (s), p: [t, x, y, angle, …] en centièmes et en unités, g: [temps à chaque porte] }
  function charger(k) {
    cle = k; best = null; rec = null; prevPg = 0; i = 0; ecart = null;
    try { const d = JSON.parse(lire(CLE + ':' + k) || 'null'); if (d && d.s > 0 && Array.isArray(d.p) && d.p.length > 40 && d.p.length % 4 === 0 && Array.isArray(d.g)) best = d; } catch (e) {}
  }
  return {
    get actif() { return actif; },
    get temps() { return best ? best.s : 0; },
    basculer() { actif = !actif; ecrire(CLE, actif ? '1' : '0'); return actif; },
    // À chaque état reçu. k = circuit@version|sens (un record par tracé et par sens) ; renvoie 'record' quand le meilleur tour vient de tomber.
    suivre(m, siege, k, now) {
      if (k !== cle) charger(k);
      const p = siege >= 0 ? m.players[siege] : null;
      if (m.gs === 'paused') return '';
      if (m.gs !== 'play' || !p || !p.playing || !p.alive || p.bot) { rec = null; prevPg = p ? p.pg : 0; ecart = m.gs === 'play' || m.gs === 'over' ? ecart : null; return ''; }   // p.bot : absent, un bot conduit à sa place
      const K = m.K || 1; let out = '';
      if (p.pg !== prevPg) {
        const t = rec ? m.rt - rec.t0 : 0;
        if (p.pg % K === 1 || K === 1) {                             // ligne d'arrivée : tour bouclé, le suivant commence
          if (rec && rec.g.length >= K - 1 && p.ll > 0) {
            if (best) ecart = { d: p.ll - best.s, t: now };
            rec.p.push(Math.round(p.ll * 100), Math.round(p.x), Math.round(p.y), Math.round(p.a * 100));
            if (!best || p.ll < best.s) { best = { s: p.ll, p: rec.p, g: rec.g }; ecrire(CLE + ':' + cle, JSON.stringify(best)); out = 'record'; }
          }
          rec = p.fin ? null : { t0: m.rt, p: [], g: [], d: -1 }; i = 0;
        } else if (rec) {                                             // porte : l'écart avec le fantôme au même endroit
          const n = rec.g.length; rec.g.push(Math.round(t * 100) / 100);
          if (best && best.g[n] > 0) ecart = { d: t - best.g[n], t: now };
        }
        prevPg = p.pg;
      }
      if (rec) { const t = m.rt - rec.t0; if (t - rec.d >= PAS) { rec.d = t; rec.p.push(Math.round(t * 100), Math.round(p.x), Math.round(p.y), Math.round(p.a * 100)); } }
      return out;
    },
    // Où est le fantôme à `t` secondes du tour en cours ? null : éteint, pas encore de tour, ou déjà arrivé.
    position(t) {
      if (!actif || !best || !rec || !(t >= 0)) return null;
      const P = best.p, c = t * 100, n = P.length / 4; if (c > P[(n - 1) * 4]) return null;
      if (i > n - 2 || P[i * 4] > c) i = 0;
      while (i < n - 2 && P[(i + 1) * 4] <= c) i++;
      const a = i * 4, b = a + 4, u = Math.max(0, Math.min(1, (c - P[a]) / Math.max(1, P[b] - P[a])));
      if (Math.abs(P[b + 1] - P[a + 1]) + Math.abs(P[b + 2] - P[a + 2]) > 160) return { x: P[a + 1], y: P[a + 2], a: P[a + 3] / 100 };   // retour en piste après une chute : pas de glissade
      const da = (P[b + 3] - P[a + 3]) / 100;
      return { x: P[a + 1] + (P[b + 1] - P[a + 1]) * u, y: P[a + 2] + (P[b + 2] - P[a + 2]) * u, a: P[a + 3] / 100 + Math.atan2(Math.sin(da), Math.cos(da)) * u };
    },
    ecart(now) { return actif && ecart && now - ecart.t < 2600 ? ecart.d : null; },
  };
}
