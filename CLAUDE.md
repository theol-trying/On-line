# On-line — plateforme multijeux

> Conventions communes aux deux sites de jeux (zéro dépendance, identité git, déploiement
> GitHub → Render, pièges Upstash) : **charger le skill `jeux-web`** avant de committer,
> pousser ou déployer. Ce fichier ne contient que ce qui est propre à ce repo.

État détaillé du projet, protocole réseau et fiche par jeu : **`PROJECT_STATE.md`** — le
tenir à jour quand l'architecture ou les règles d'un jeu changent.

## Spécifique à ce repo

- **Modules ES** (`"type": "module"`). Le client passe obligatoirement par le serveur
  (imports ESM → pas de `file://`). Après modification : Ctrl+F5.
- **Vieux iOS** — pièges vérifiés en vrai, tous rencontrés sur ce repo : pas de `clamp()`/`min()`
  ni de `gap` en flex ; `user-select` doit être écrit **aussi** en `-webkit-user-select` ;
  `-webkit-touch-callout:none` est **indispensable** sur tout ce qui se touche, sinon l'appui long
  ouvre la loupe, sélectionne le glyphe et **fige les commandes** ; Pointer Events n'existe que
  depuis iOS 13 (un shim tactile dans `app.js` prend le relais en dessous). Côté JS : pas
  d'optional chaining ni de `??`.
- Repo GitHub : `theol-trying/On-line` · prod : https://on-line.onrender.com
  (le `name: pong-line` du `render.yaml` est un reste, ce n'est pas le service live).
- `buildCommand: node --version` — no-op volontaire, **surtout pas** `npm install`.
- **Déploiement** (depuis le 28/10/2026, comme Soirée) : un push sur `main` lance `.github/workflows/deploy.yml`,
  qui fait `npm test` puis appelle le Deploy Hook de Render (secret GitHub `RENDER_DEPLOY_HOOK`). Un push dont les
  tests échouent n'est **pas** déployé. L'auto-déploiement natif de Render ne se déclenchait plus depuis la
  recréation du dépôt (26/10) : il doit rester coupé (sinon double déploiement, sans attendre les tests).
- Hub **autoritatif**, une seule salle et une seule partie active à la fois, état **en
  mémoire** → une seule instance Render.
- **Ajouter un jeu** = `games/<id>/server.js` + `public/games/<id>/{client.js,shared.js}`,
  puis l'enregistrer dans l'objet `GAMES` de `hub.js` — c'est le minimum pour qu'il tourne.
  Pour une identité complète comme les 10 jeux actuels (le Sumo sert de modèle ; le Foot, ajouté le 25/09, la Patate chaude, le 30/09, Micro Machines, le 22/10, et le Mini-golf, le 22/12, l'ont suivi) :
  racine `#<id>-root` dans `index.html` (canvas dans un `.stage`), `body.game-<id>` + onglet + fond
  plein écran dans `style.css`, `setGameSkin`/`GAME_SUB`/`GAME_TITLE`/`CELEB` dans `app.js`, `CARTES`
  dans `joystick.js`, un `jouer('<id>', …)` dans `test/smoke.mjs`, une fiche dans `PROJECT_STATE.md`.
- **Taille du plateau** : jamais de formule maison dans un jeu → `arenaSize()` de `public/layout.js`.
  En partie sur grand écran (`body.playing.dock`, posé par `layoutArena()` dans `app.js`) elle **mesure**
  la colonne centrale `.stage` ; sinon elle applique la formule en fractions de fenêtre. Un jeu avec des
  commandes **latérales** (les flèches ▲▼ de Pong) doit être déclaré dans `SIDE_JEU` d'`app.js`, sinon
  les colonnes lui volent cette largeur.
- **Manette tactile** : le joystick (`public/joystick.js`) actionne les boutons `.touch` des jeux par leur
  `id`. Un nouveau jeu doit garder ces boutons (même masqués) et s'inscrire dans `CARTES` — ou exposer
  `joy(dx, dy)` dans son module s'il lui faut une projection propre, comme Pong.
- **Ne pas supprimer `/manette.html`** : page d'essai permanente, demandée par l'utilisateur.
- **Pas d'avatar dessiné sur les pièces de jeu** (refusé par l'utilisateur le 23/09 : il gâche les visages
  travaillés, surtout à Bomberman). L'avatar reste sur les cartes joueurs (HUD) et les classements.
- **Briques graphiques partagées** (à réutiliser, pas à réinventer dans un jeu) : `lumiere.js` (lueurs additives sur le sol), `crepuscule.js`
  (étalonnage jour → crépuscule en mort subite), `finpartie.js` (journal de manche → courbe + meilleure
  action, textes échappés), `vitrine.js` (accueil en cartes animées), `echo-virage.js` (chevron immédiat du
  virage enregistré, jeux à pas discret), `exploits.js` (« DOUBLÉ ! », arrêt sur image, éclat, vignette de danger,
  pastille numérotée, `readable`/`hudK` pour des textes lisibles sur téléphone), `ralenti.js` (ralenti du moment décisif),
  `podium.js` (podium canvas de fin), `camera-duel.js` (zoom doux sur le duel final), `ecran-fin.js` (fin de manche en
  plein écran + boutons Relancer / Accueil : un jeu NE calcule PAS lui-même son `inGame`), `match.js` (UI du match en N
  manches). Côté serveur, le match passe par `creerMatch()` de `games/match.js`. Côté serveur, les places de fin de
  manche passent TOUJOURS par `classerManche()` de `games/fin-manche.js` (vérifié par `test/fins-de-manche.mjs`). Un nouveau jeu doit aussi avoir sa mini-scène dans `vitrine.js`.
- **Joueur absent** : tout jeu expose `onAbsent(seat, v)` (le hub fait tenir le siège par un bot, `p.bot` vrai avec `p.member`, puis rend la
  main) : relâcher les touches dans les deux sens, et ne jamais supposer que `p.bot` veut dire « pas d'humain ».
- **Clés venant du réseau** (pseudo, id de jeu, direction…) : jamais `obj[cle]` nu sur un objet ordinaire —
  `Object.hasOwn` côté serveur (`Object.prototype.hasOwnProperty.call` côté client) ou `Object.create(null)`.
  Un simple `{t:'pick', id:'constructor'}` tuait le serveur (corrigé le 24/09). Tout appel au code d'un jeu hors
  tick/onMessage passe par `garde()` de `hub.js`.
- Le snapshot renvoyé par `tick()` **doit** contenir `gs` (utilisé par le throttle du hub). Il ne doit **jamais** avoir de clé
  `t`, `g`, `fx`, `shz`, `surp`, `sx` ou `pd` à lui : le hub les pose sur le message (un chrono nommé `t` écrasait `t: 'state'` — Micro Machines,
  22/10 ; seul le test de fumée le voit, `fins-de-manche.mjs` appelle `tick()` en direct).
- **Protocole delta, 3 endroits à garder identiques** : l'envoi (`hub.js` · `step()`), la reconstitution (`public/app.js` · message `state`)
  et sa réplique dans `test/smoke.mjs`. `pd` = `[siège, {champs changés}, {champ: [longueur gardée, éléments ajoutés]}]` : la 3e partie
  (« suites », tableaux qui s'allongent par la fin) ne part que si tous les clients se sont annoncés avec `v=2` dans l'URL.
- Un **fx poussé depuis `onMessage`** est perdu si le `tick()` du jeu repart d'un tableau neuf : passer par la file
  `pend` du jeu ou poser un drapeau consommé dans le tick (objet d'un humain à Micro Machines, corrigé le 23/10 : seuls
  les bots, qui agissent dans le tick, produisaient l'effet visuel).
- **Bruitages** : jamais de synthèse locale dans un client (plus de `tone()` / `noise()` maison). Boîte partagée
  `public/sfx.js` (`creerSfx` : bus, réverbération, primitives, moteur) + recettes `public/games/<id>/sons.js` (`SONS`,
  `SALLE`, `NIVEAU`, `DEMO`). Écoute sur `/sons.html`, contrôle `node outils/verifier-sons.mjs <id>` (inclus dans `npm test`).
- **Musique = fichiers** (`public/music/`, seule exception à « aucun binaire ») : un nouveau morceau passe TOUJOURS par
  `node outils/importer-musique.mjs <dossier>` (retire ID3/APE/C2PA, nomme par empreinte), puis nom + `debut`/`fin` dans
  `public/pistes.js` (`outils/points-de-boucle.js` dans la console). Jamais de mp3 déposé à la main : le cache est
  `immutable`, un contenu changé sous le même nom ne serait jamais re-téléchargé. Un jeu branche ses morceaux par
  `MUSIC_THEME.piste = '<id>'` et appelle `music.setIntensity(inten, m.gs)` (la phase menu/partie vient de `gs`).
  `stop()` / `dispose()` ne coupent pas le morceau : le jeu suivant enchaîne dessus (`public/piste.js`, contexte unique).
- **Règles surprises** (23/12) : liste dans `public/regles.js`, tirage dans `games/surprise.js`, annonce et obscurité dans `public/surprise.js`.
  Un nouveau jeu s'inscrit dans `REGLES_DE`, lit `room.regle` au départ de la manche (taille : `tailleRegle`, bonus) et appelle `creerNoir()` dans
  son rendu. Vitesse et inversion viennent du hub. `REGLE_SURPRISE=noir node server.js` impose une règle, `jamais` les coupe. Contrôle : `test/surprise.mjs`.
- **Succès** (23/12) : une ligne dans `BADGES` de `public/fiche.js` ; si la statistique n'existe pas, la compter dans `games/succes.js`. Champ
  `best…` = maximum à la fusion des pseudos, autre nombre = somme (`fusionEntree`). Un nom de succès est sa clé : unique. Contrôle : `test/succes.mjs`.
- **Plus belle action** : `creerJournal({ ralenti: RL })` et des `J.moment(…, poids)` bien pesés (3 et plus = rejouable ; bilan de manche : 5e argument vrai).
- **Joystick analogique** : un jeu qui veut le vecteur du stick (et non des boutons) exporte `joyAna(dx, dy, fin)` dans son
  module ; `app.js` le passe à `joystickPour(id, mod.joy, mod.joyAna)` (Micro Machines : cap absolu).
- **Circuits de Micro Machines** : un fichier par circuit, `public/games/micro/circuits/<id>.js`, inscrit dans
  `circuits/index.js` (toutes les définitions : serveur, galerie, outils) ET dans `circuits/fiches.js` (id, nom, emoji, sous,
  v — la seule chose que le navigateur charge d'office ; il prend ensuite le circuit joué par `import()`). Les deux listes
  doivent correspondre, dans le même ordre : le vérificateur le contrôle. Les dessins propres à un circuit vont dans sa
  propriété `dessin` (points d'accroche en tête de `rendu.js`).
  Tout circuit nouveau ou retouché passe `node outils/verifier-circuits.mjs <id>` (géométrie + courses de bots dans les deux
  sens) et se regarde sur `/circuits.html?id=<id>` (options en tête de la page). Un tracé modifié prend `v: n + 1` : les
  records de tour sont rangés par `id@v`, l'ancien record ne vaut plus.
- **Trous du Mini-golf** : une ligne par trou dans `public/games/golf/parcours.js` (format en tête), puis
  `node outils/verifier-golf.mjs [n°…]` ; pour jouer un trou précis, `GOLF_TROUS=5,11 node server.js`. `physique.js` est commun au serveur,
  aux bots et à la ligne de visée : jamais de hasard ni de DOM dedans, sinon la ligne ment. Règles et objets : `test/golf.mjs`.
- **Décors qui changent à chaque manche** (`bornes.js`, `secteurs.js`, `saisons.js`, `scenes.js`, `meteo.js`…) : déduits du numéro de
  manche du snapshot, purement visuels, un fichier par jeu. Sol discret, rien qui ressemble à un objet de jeu ; tout s'éteint avec
  « Réduire les effets » et se simplifie en contraste renforcé.

## Lancer et tester

```
npm test                      # smoke.mjs (10 jeux, vrais clients WebSocket), fins-de-manche.mjs, bomberman-coincement.mjs, salle.mjs, sons.mjs, ralenti.mjs, surprise.mjs, succes.mjs, golf.mjs, verifier-circuits.mjs, verifier-golf.mjs — AVANT CHAQUE PUSH
node server.js                # :3000, ou preview_start via .claude/launch.json
HUB_TRACE=1 node server.js    # journalise chaque diffusion
```

En local, les suites se lancent **en parallèle** (~1 min 30 au lieu de ~6) : elles sont indépendantes, et le test de fumée se coupe en
trois avec `SMOKE_PARTIE=jeux1|jeux2|salon` et un `SMOKE_PORT` différent chacune. `FINS_JEUX=golf` ne rejoue qu'un jeu des fins de manche.

`npm test` (`test/smoke.mjs`, zéro dépendance) démarre le serveur sur le port 3999, joue une
manche dans chaque jeu et vérifie : pas de plantage, l'état « play » atteint, la reconstitution
du protocole delta, les tailles d'arène, le ratio de raquette de Pong, l'arrivée d'un joueur
en cours de partie, les protections et un bloc « robustesse » (messages qui tuaient le serveur, reprise
de connexion, amplificateurs, « Rejouer = Prêt », file de virages). Son serveur écrit dans un dossier
temporaire et ne reçoit jamais `UPSTASH_*`. Sort en code 1 au moindre échec. Il affiche aussi la **cadence réelle** de
chaque jeu — un écart au `tickHz` signale une régression de la boucle serveur.

`node --check` ne détecte **pas** les `ReferenceError` à l'exécution : c'est exactement ce qui a
mis le site à terre le 21/09 (`CELL is not defined` dans Bomberman). D'où le test de fumée.

⚠️ **Piège de test récurrent** : un onglet navigateur laissé ouvert sur `localhost:3000` reste
connecté **et se reconnecte tout seul**. S'il s'est connecté en premier, c'est *lui* le game
master : un script de test se prend alors des `denied` sur `pick`/`bots` et des `notready` sur
`start`, et la partie ne démarre jamais. **Fermer l'onglet avant de lancer une sonde.**
Idem côté processus : sous Git Bash `pkill` ne tue pas node, utiliser
`Get-Process node | Stop-Process -Force` en PowerShell.
