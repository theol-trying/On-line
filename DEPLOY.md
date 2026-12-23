# Déployer la plateforme en ligne (Render — gratuit)

> ℹ️ **Le site est déjà en ligne** (https://on-line.onrender.com) et se met à jour tout seul : voir
> « Mise en ligne au quotidien » juste ci-dessous. Le reste de ce document sert à **refaire l'installation de zéro**
> (nouveau compte Render, nouvelle base Upstash). Revu le 10/11/2026.

## Mise en ligne au quotidien (depuis le 28/10/2026)

Un `git push` sur `main` lance `.github/workflows/deploy.yml` : GitHub exécute `npm test` (10 jeux, fins de manche, sons,
12 circuits, 36 trous et 6 arènes de golf), puis appelle le **Deploy Hook** de Render. Des tests en échec = pas de mise en ligne.

- Secret GitHub **`RENDER_DEPLOY_HOOK`** (dépôt → Settings → Secrets and variables → Actions) = l'URL copiée dans Render →
  Settings → Deploy Hook.
- Render → Settings → Build & Deploy → **Auto-Deploy : Off** (sinon double déploiement, sans attendre les tests).
- Suivi : onglet **Actions** du dépôt, puis le site lui-même (le plan gratuit met ~1 min à redémarrer).
- Variable facultative **`ADMIN_KEY`** (Render → Environment) : la clé du game master. Ouvrir une fois le site avec
  `?admin=<clé>` l'enregistre sur l'appareil et fait apparaître le bouton « 👑 Game master » et la boîte Admin des Réglages.

> ⚠️ **Dossier unique** : ce dépôt est la **seule source de vérité** (fusion des anciens `pong-lan` + `pong-line`).
> Il contient les 10 jeux, les skins, et l'adaptation en ligne (Upstash + `wss://`).
> Ne garde qu'**un seul dossier** pour éviter les divergences.

## Adaptation « en ligne » déjà intégrée
| Fichier | Changement | Pourquoi |
|---------|-----------|----------|
| `public/app.js` | `ws://` → `wss://` automatique selon le protocole | Render sert en HTTPS ; un client HTTPS ne peut pas ouvrir une socket `ws://` (bloqué par le navigateur) |
| `package.json` + `.node-version` | `"engines": { "node": ">=20 <27" }`, version exacte 24 | Node récent (`fetch` natif requis), jamais une version majeure non testée |
| `leaderboard.js` | stockage Upstash Redis en option (sinon fichier local) | classement qui **survit** aux redémarrages sur Render gratuit |
| `render.yaml` | présent | déploiement automatique ("Blueprint") |

Le serveur (`server.js`) utilise **déjà** `process.env.PORT` → aucun changement nécessaire. 👍

> 💡 **Repli automatique** : sans variables Upstash, `leaderboard.js` retombe sur le fichier local `leaderboard.json` exactement comme avant. Donc le projet tourne toujours en LAN sans rien configurer.

## Méthode 1 — Render via GitHub (recommandée)

1. **Mets le dossier sur GitHub**
   ```bash
   git init
   git add .
   git commit -m "Plateforme multijeux en ligne"
   # crée un repo vide sur github.com puis :
   git remote add origin https://github.com/<ton-pseudo>/On-line.git
   git push -u origin main
   ```

2. **Sur [render.com](https://render.com)** (compte gratuit) :
   - *New* → *Web Service* → connecte ton repo GitHub
   - Render lit `render.yaml` et remplit tout seul. Sinon, en manuel :
     - Runtime : **Node**
     - Build Command : `node --version` ⚠️ (voir ci-dessous)
     - Start Command : `npm start`
     - Plan : **Free**
   - *Create Web Service*

   > ⚠️ **Surtout pas `npm install` ni `yarn install`.** Le projet n'a **aucune dépendance** : ces commandes
   > ne servent à rien, régénèrent un lockfile à chaque build et ouvrent une porte par laquelle une
   > dépendance pourrait s'introduire sans qu'on le veuille. Render **refuse un champ vide**, donc on y met
   > un no-op — `node --version` est le bon choix : il ne fait rien et **affiche dans le log la version de
   > Node réellement installée**, ce qui permet de vérifier que `.node-version` est bien pris en compte.
   >
   > Cette version est fixée par **`.node-version`** (24) et bornée par `engines` dans `package.json` :
   > sans ça, Render prend la **dernière** version publiée et un déploiement peut basculer tout seul sur un
   > Node majeur jamais testé.

3. Au bout de ~1 min tu obtiens une URL publique :
   `https://on-line.onrender.com` → partage-la, tout le monde peut jouer. 🎮

> **Une seule instance, toujours.** Le hub garde la salle et la partie **en mémoire** : avec deux instances,
> les joueurs tomberaient sur des serveurs différents et ne se verraient jamais. Ne pas activer l'autoscaling.
> (`WEB_CONCURRENCY` que Render positionne est sans effet ici : le serveur ne fait pas de clustering.)

## Méthode 2 — autres hébergeurs
Le code marche aussi sur **Railway**, **Fly.io**, **Glitch** : même principe (Node + `npm start` + WebSocket supporté).

## Classement persistant — Upstash Redis (gratuit)

### A. Créer la base (5 min, gratuit)
1. [upstash.com](https://upstash.com) → crée un compte.
2. *Create Database* → région **proche de ton service Render** → plan **Free**.
3. Onglet **REST API**, copie :
   - `UPSTASH_REDIS_REST_URL`  (ex. `https://eu1-xxxx.upstash.io`)
   - `UPSTASH_REDIS_REST_TOKEN`  (longue chaîne secrète)

### B. Donner ces valeurs à Render
Service Render → onglet **Environment** → *Add Environment Variable* :

| Key | Value |
|-----|-------|
| `UPSTASH_REDIS_REST_URL` | (l'URL copiée) |
| `UPSTASH_REDIS_REST_TOKEN` | (le token copié) |

Au démarrage, les logs doivent afficher : `[leaderboard] Stockage : Upstash Redis (en ligne).`
✅ Le classement est permanent. Les secrets restent dans Render, **jamais dans le code**.

## ⚠️ Limites du plan gratuit Render
1. **Mise en veille** après ~15 min sans visiteur : le 1ᵉʳ joueur attend ~30 s le réveil. (Normal en gratuit.)
2. **État en mémoire** (partie en cours, jetons de reconnexion, sièges) : réinitialisé à chaque redéploiement/réveil. Seul le **classement** (Upstash) est persistant.
3. **Une seule instance** recommandée (état mono-process).
4. **Local toujours possible** : `npm start` → `http://localhost:3000` (détection `ws`/`wss` automatique).
