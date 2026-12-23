# Développer Blocus

Lancer l'app depuis son code, la modifier et la publier. Pour l'utiliser, voir la [page d'accueil](../README.md).

## Depuis les sources

Il faut Node.js 22 ou plus récent.

```sh
npm ci
npm start        # l'app de bureau (Electron)
npm run serve    # la même app dans ton navigateur, sans fenêtre
npm test         # tests du serveur, de la recherche de fichiers (sous Linux, avec Chrome ou Chromium) et des signatures de mise à jour
npm run dist     # construit le fichier de ton système dans dist/ (le .dmg demande un Mac)
npm run smoke -- dist/blocus-linux-x64.AppImage   # la lance comme un nouvel utilisateur
npm run smoke -- node_modules/.bin/electron . --ozone-platform=headless   # sans construire, ni ouvrir de fenêtre (Linux)
```

Aucun bundler ni framework : les fichiers sont ceux que l'app exécute.

## Où est quoi

| Fichier | Rôle |
| --- | --- |
| `app/index.html` | toute l'interface : données, calendrier, plan, fiches, quiz, IA. Chaque changement modifie `data`, enregistre, puis redessine la page (`update`, `render`) |
| `app/server.mjs` | serveur local : dossier Blocus, sauvegardes, téléchargements, fenêtre de connexion, `claude` et `codex` |
| `app/desktop.mjs` | fenêtre Electron, menus, fermeture sans perte, mises à jour |
| `app/sites.mjs` | recherche des fichiers sur Moodle, un site de partage ou la page d'un prof (PC et téléphone) |
| `app/course-text.mjs` | texte des cours donné à l'IA (PC et téléphone) |
| `app/update.mjs` | signature des mises à jour |
| `mobile/src/blocus.js` | les mêmes requêtes `/api/*`, sur le stockage du téléphone, et l'éditeur de cadre |
| `mobile/src/stylet.mjs` | énoncés pour le stylet : les trouver dans un PDF, les dessiner, en faire une série |
| `scripts/`, `mobile/tests/` | tests des vraies apps, avec de faux sites et une fausse IA |

Tout tient dans `blocus.json` : `settings` et `courses`. Dans un cours :
- `academy` contient les fiches ; dans un exercice, `cuts` garde les cadres choisis sur les PDF, en fractions de page (vide : le texte de la fiche ; absent : Blocus cherche) ;
- `academyState` note, par fiche, le premier jour d'étude (`first`), les révisions (`reviews`) et la prochaine (`next`) ;
- `planned` garde le nombre de fiches que le plan demandait chaque jour passé.

Le plan à venir n'est jamais enregistré : il se recalcule à chaque affichage. Ce qui est lu est vérifié champ par champ (`normalize`), et un champ inconnu est conservé (sauf dans une fiche).

## Apps pour téléphone et tablette

Les apps pour téléphone sont dans `mobile/` : la même page (`app/index.html`), avec un adaptateur (`mobile/src/blocus.js`) qui répond aux requêtes `/api/*` à la place du serveur, dans [Capacitor](https://capacitorjs.com). Il faut Node.js 24, et Android Studio ou Xcode.

```sh
cd mobile && npm ci
npm test
npm run sync     # copie la page dans mobile/android et mobile/ios, à ouvrir dans Android Studio ou Xcode
```

## Tests et publication

Chaque changement passe par GitHub Actions, sous Ubuntu 24.04, Windows et macOS (Apple Silicon et Intel) : construction, installation et lancement de chaque fichier, puis mise à jour vers une version plus récente (`scripts/update-test.mjs` ; sous macOS, l'annonce de cette version).

Pour publier, monte la version dans `package.json` : une fois sur `main`, la release se fait seule (`.github/workflows/release.yml`).
1. Les mêmes tests passent, puis les fichiers et leurs listes de mise à jour signées sont publiés, sans être proposés aux copies installées.
2. Les fichiers Windows et Linux de la release précédente se mettent à jour vers la nouvelle depuis GitHub.
3. La nouvelle version devient la dernière en date, et les copies installées la reçoivent.
4. Ensuite seulement, `.github/workflows/mobile.yml` construit et teste les apps pour téléphone (émulateur Android, simulateur iOS), puis les ajoute à la release. Un échec ici ne bloque jamais les ordinateurs. L'APK n'est publié que signé par la clé permanente du projet (secrets `BLOCUS_ANDROID_KEYSTORE` et `BLOCUS_ANDROID_KEYSTORE_PASSWORD`).

## Contribuer

Les contributions sont bienvenues : ouvre une issue pour en discuter, ou une pull request. La CI doit passer.
