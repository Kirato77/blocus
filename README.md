# Blocus

[![CI](https://github.com/Kirato77/blocus/actions/workflows/ci.yml/badge.svg)](https://github.com/Kirato77/blocus/actions/workflows/ci.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

Planificateur de blocus qui tourne sur ton PC, même hors ligne. Il réunit :
- tes examens et ce qu'il faut voir chaque jour ;
- des fiches de révision avec quiz ;
- les fichiers de tes cours Moodle, rangés au même endroit ;
- une IA qui s'appuie sur tes slides.

Tes données restent sur ton ordinateur, dans un dossier que tu choisis. Il n'y a ni compte ni serveur en ligne.

*English summary at the end.*

## Installer

Prends la dernière version dans [Releases](https://github.com/Kirato77/blocus/releases/latest) :

| Système | Fichier |
|---|---|
| Windows 10 et 11 (64 bits) | `blocus-windows-x64-setup.exe` |
| macOS 13 et plus récent (Apple Silicon et Intel) | `blocus-macos-universal.dmg` |
| Linux 64 bits (Ubuntu, Debian, Fedora, Arch…) | `blocus-linux-x64.AppImage` |

### Windows

Lance `blocus-windows-x64-setup.exe`. Blocus s'installe pour toi seul, sans droits administrateur, crée un raccourci dans le menu Démarrer et sur le bureau, puis s'ouvre.

L'installeur n'est pas signé (un certificat de signature coûte cher), donc Windows affiche d'abord « Windows a protégé votre ordinateur ». Clique sur « Informations complémentaires », puis sur « Exécuter quand même ». Si le « Contrôle intelligent des applications » est activé, il bloque les applications non signées sans proposer ce bouton : il faut alors le désactiver dans Sécurité Windows.

Pour désinstaller : Paramètres → Applications → Blocus. Ton dossier de données n'est pas touché.

### macOS

1. Ouvre `blocus-macos-universal.dmg`, puis glisse Blocus sur le dossier Applications.
2. Ouvre Blocus depuis Applications. macOS le bloque : Blocus n'est pas validé par Apple (il faut pour cela un compte développeur payant).
3. Ferme ce message sans mettre Blocus à la corbeille.
4. Va dans Réglages Système → Confidentialité et sécurité, descends jusqu'à « Sécurité » et clique sur « Ouvrir quand même » à côté de Blocus. Ce bouton reste affiché environ une heure après l'essai de l'étape 2.
5. Confirme avec ton mot de passe ou Touch ID.

C'est à faire une seule fois par version installée, et seulement pour un fichier pris sur la page Releases de ce dépôt. Laisse Gatekeeper activé : cette autorisation ne vaut que pour Blocus. Sur un Mac géré par une école ou une entreprise, l'administrateur peut avoir retiré ce bouton.

Si ton dossier Blocus est dans Documents, sur le Bureau ou dans Téléchargements, macOS peut te demander d'y autoriser Blocus : accepte, sinon il ne peut pas lire tes données.

Pour désinstaller : mets Blocus à la corbeille. Ton dossier de données n'est pas touché.

### Linux

Rien à installer : rends le fichier exécutable, puis double-clique dessus ou lance-le dans un terminal.

```sh
chmod +x blocus-linux-x64.AppImage
./blocus-linux-x64.AppImage
```

Il faut FUSE 3. Il est déjà présent sur Ubuntu, Fedora et la plupart des bureaux ; sinon, `sudo apt install fuse3` ou `sudo pacman -S fuse3`. Pour avoir Blocus dans le menu des applications, utilise par exemple Gear Lever ou AppImageLauncher.


### Quitter

Ferme la fenêtre : Blocus enregistre tout avant de se fermer. Sous macOS, Cmd+Q fait la même chose.

## Mises à jour

Sous Windows et Linux, à partir de la version 0.3.0, Blocus se met à jour tout seul :
1. il vérifie au démarrage, puis toutes les 6 heures, s'il existe une nouvelle version sur ce dépôt ;
2. il vérifie sa signature, puis la télécharge en arrière-plan ;
3. il te prévient quand elle est prête ;
4. il l'installe quand tu fermes Blocus (jamais pendant l'arrêt de Windows).

Sous macOS, Blocus vérifie de la même façon s'il existe une nouvelle version signée, mais il ne peut pas l'installer : macOS réserve cela aux applications signées avec un certificat Apple. Un message dans la fenêtre te prévient et ouvre la page de téléchargement. Quitte Blocus, remplace-le dans Applications, puis autorise-le comme au premier jour (voir [macOS](#macos)).

Tes données ne sont jamais touchées par une mise à jour.

- Sous Linux, l'AppImage est remplacée là où elle se trouve : son dossier doit t'appartenir (ton dossier personnel, par exemple, mais pas `/opt`).
- Les versions 0.2.x et plus anciennes ne se mettent pas à jour : installe la dernière version une fois à la main, comme au premier jour.
- Pour couper les mises à jour, lance Blocus avec la variable d'environnement `BLOCUS_UPDATE_URL` vide (`BLOCUS_UPDATE_URL= ./blocus-linux-x64.AppImage`).

## Premier lancement

1. Blocus te demande où ranger tes données. Choisis un dossier. Tu peux le synchroniser (Nextcloud, Drive, clé USB…) pour tout retrouver sur un autre PC, mais n'ouvre pas Blocus sur deux PC en même temps : le second voit que le fichier a changé et te demande de recharger.
2. Commence avec un planning vide, ou importe un fichier : un export Blocus, ou un programme partagé par un ami.
3. Ajoute tes cours à la main, ou importe-les depuis Moodle dans Réglages.

## Ce que fait Blocus

- **Aujourd'hui** : la prochaine chose à faire, les fiches du jour et le temps qu'elles demandent, les révisions et tes tâches.
- **Plan de révision** : la matière répartie jusqu'à la veille de chaque examen, recalculée chaque jour selon ta progression. Tu règles le temps par fiche, le nombre d'heures maximum et les jours de repos.
- **Calendrier** des examens, échéances et tâches, avec un export vers ton agenda (.ics).
- **Cours** : dates, consignes, liens, notes, tâches et fichiers du cours. Un PDF s'ouvre dans une fenêtre de Blocus ; un Word, un PowerPoint ou un zip, dans le programme habituel de ton PC.
- **Fiches de révision** (onglet Academy) : l'essentiel, une intuition, l'énoncé exact, un exemple, les pièges et des questions de rappel. Tu as aussi des quiz, des révisions espacées, et des démonstrations et exercices à dévoiler étape par étape.
  - Une fiche peut contenir des images du dossier du cours : écris `![légende](Schémas/exemple.png)` sur sa propre ligne.
- **Partage** : « Partager mon programme » donne à tes amis tes cours et tes liens, sans tes notes ni ta progression.

## Moodle

- **Tout télécharger**, dans un cours : cherche les nouveaux fichiers sur la plateforme et te les propose. Il télécharge ensuite ce qui manque, sans jamais remplacer un fichier déjà présent.
- **Importer mes cours depuis Moodle**, dans Réglages : ajoute tous les cours où tu es inscrit.

La connexion se fait dans une fenêtre de navigateur à part, avec ton propre compte. Tu tapes toi-même ton identifiant : Blocus ne le lit ni ne l'enregistre. Seule ta session reste dans le profil de ce navigateur, sur ton PC.

Il faut Chrome, Chromium, Edge ou Brave (Edge est déjà là sous Windows ; Safari ne convient pas). Si ton navigateur est installé ailleurs, lance Blocus avec la variable `CHROME=/chemin/vers/le/navigateur`.

Télécharge seulement ce à quoi ton inscription te donne accès, et respecte les règles de ton établissement : les supports de cours appartiennent à leurs auteurs.

## IA

Chaque bouton IA (expliquer une fiche, corriger ta réponse au quiz, donner un indice sur un exercice, résumer un fichier, écrire des fiches à partir de tes cours) fonctionne de deux façons :

- **Dans Blocus**, si [Claude Code](https://code.claude.com) (`claude`) ou [Codex](https://github.com/openai/codex) (`codex`) est installé et connecté sur ton PC.
  - Connecte-toi une fois dans un terminal (`claude`, puis `/login`), puis relance Blocus.
  - Sous Windows, Blocus utilise `claude.exe` ou `codex.exe` (l'installeur officiel de Claude Code en met un dans ton dossier `.local\bin`).
  - Pour que l'IA lise tes PDF, installe aussi `pdftotext` : `sudo apt install poppler-utils` (Ubuntu, Debian), `sudo pacman -S poppler` (Arch), `brew install poppler` (macOS, avec [Homebrew](https://brew.sh)), ou [Poppler pour Windows](https://github.com/oschwartz10612/poppler-windows) avec son dossier `bin` dans le PATH.
- **Sinon**, le bouton ouvre Claude, ChatGPT, Le Chat ou Gemini dans ton navigateur, avec le prompt prêt et copié.

L'IA tourne avec ton propre compte et selon les conditions de ton fournisseur.
- Elle ne reçoit que la fiche et le texte des pages du cours concernées.
- Ses outils sont coupés : elle n'a accès ni à tes fichiers ni à internet. Ce point a été vérifié sous Linux avec Claude Code et Codex.
- Elle cite ses pages : clique sur « [p. 34] » pour ouvrir le PDF à cette page.
- Rien ne part sans ton clic.

Une IA peut se tromper : vérifie ses réponses dans tes cours.

## Vie privée

- **Tes données** (`blocus.json`) et tes fichiers de cours restent dans ton dossier. Une copie de sauvegarde est faite chaque heure dans `.blocus-sauvegardes` (les 30 dernières sont gardées), et une autre juste avant un import ou un « Tout effacer ».
- **Les réglages de l'app** sont dans `~/.config/blocus-app` (Linux), `%APPDATA%\blocus-app` (Windows) ou `~/Library/Application Support/blocus-app` (macOS).
- **Connexions sortantes**, et rien d'autre :
  - les plateformes et les sites de cours que tu ajoutes, quand tu cherches ou télécharges des fichiers ;
  - l'IA, quand tu cliques sur un bouton IA ;
  - GitHub, pour les mises à jour. Blocus n'y envoie rien qui t'identifie, pas même un identifiant d'installation. GitHub voit seulement ton adresse IP, comme pour n'importe quel téléchargement.
- **Fiches Academy** : celles faites à partir de slides réservées aux inscrits ne sont jamais incluses dans « Partager mon programme ». Elles ne partent qu'avec « Exporter les fiches », si tu le choisis.

## Sécurité

- **Serveur local** : Blocus n'écoute que sur ton propre PC (127.0.0.1). Chaque lancement crée une clé de session, que le serveur ne donne qu'à la fenêtre de Blocus. Les liens vers internet s'ouvrent dans ton navigateur, jamais dans Blocus.
- **Mises à jour signées** : chaque release signe, avec une clé ed25519, la liste de ses fichiers et leur empreinte SHA-512.
  - La clé privée n'existe que dans les secrets de ce dépôt ; la clé publique est intégrée à l'app.
  - L'app vérifie la signature avant de télécharger (ou, sous macOS, avant de t'annoncer la version), puis l'empreinte du fichier reçu. Une liste ou un fichier modifié est refusé.
  - Cela protège contre un fichier remplacé sur GitHub ou en chemin, mais pas contre quelqu'un qui prendrait le contrôle du compte qui publie les releases.
- **Fichiers publiés** : leurs empreintes SHA-256 sont dans les notes de chaque release. Chaque release est construite et testée par GitHub Actions à partir du code de ce dépôt.
- **Bac à sable** : sur Ubuntu 23.10 et plus récent (et partout où les « user namespaces » sont coupés), celui de Chromium ne peut pas démarrer dans un AppImage. Blocus démarre alors sans lui ; sa fenêtre n'affiche que ses propres pages et tes fichiers de cours.
- **Signaler une faille** : passe par [Security → Report a vulnerability](https://github.com/Kirato77/blocus/security/advisories/new), pas par une issue publique.

## Dépannage

- **L'AppImage ne démarre pas** (« Cannot mount AppImage », « fuse ») : installe FUSE 3 (voir [Linux](#linux)).
- **« Le port 47635 est pris »** : un autre programme l'utilise. Ferme-le, ou lance Blocus avec `BLOCUS_PORT=47636` (par exemple).
- **Moodle demande de se connecter** : connecte-toi dans la fenêtre de navigateur ouverte par Blocus, puis réessaie. Si aucune fenêtre ne s'ouvre, installe Chrome, Chromium, Edge ou Brave.
- **Les boutons IA ouvrent le navigateur au lieu de répondre dans Blocus** : `claude` ou `codex` n'est pas trouvé, ou pas connecté. Lance-le une fois dans un terminal, puis relance Blocus.
- **macOS ne propose pas « Ouvrir quand même »** : essaie d'abord d'ouvrir Blocus depuis Applications, puis retourne tout de suite dans Confidentialité et sécurité.
- **« blocus.json est abîmé »** : dans ton dossier Blocus, remplace `blocus.json` par la copie la plus récente de `.blocus-sauvegardes` (dossier caché ; Cmd+Maj+. le montre sous macOS, Ctrl+H sous Linux), renommée `blocus.json`.
- **Une mise à jour ne s'installe pas sous Linux** : vérifie que le dossier de l'AppImage t'appartient.

## Depuis les sources

Il faut Node.js 22 ou plus récent.

```sh
npm ci
npm start        # l'app de bureau (Electron)
npm run serve    # la même app dans ton navigateur, sans fenêtre
npm test         # tests du serveur et des signatures de mise à jour
npm run dist     # construit le fichier de ton système dans dist/ (le .dmg demande un Mac)
npm run smoke -- dist/blocus-linux-x64.AppImage   # la lance comme un nouvel utilisateur
```

Chaque changement passe par GitHub Actions, sous Ubuntu 24.04, Windows et macOS (Apple Silicon et Intel) : construction, installation et lancement de chaque fichier, puis mise à jour vers une version plus récente (`scripts/update-test.mjs` ; sous macOS, l'annonce de cette version).

Pour publier, monte la version dans `package.json` : une fois sur `main`, la release se fait seule (`.github/workflows/release.yml`).
1. Les mêmes tests passent, puis les fichiers et leurs listes de mise à jour signées sont publiés, sans être proposés aux copies installées.
2. Les fichiers Windows et Linux de la release précédente se mettent à jour vers la nouvelle depuis GitHub.
3. La nouvelle version devient la dernière en date, et les copies installées la reçoivent.

Les contributions sont bienvenues : ouvre une issue pour en discuter, ou une pull request. La CI doit passer.

## Avertissements

- Blocus est un projet personnel, sans lien avec une université, avec Moodle ni avec les fournisseurs d'IA cités.
- Moodle, Claude, Codex, ChatGPT, Le Chat, Gemini, Chrome, Edge, Brave, Windows et macOS sont des marques de leurs propriétaires respectifs.
- Le logiciel est fourni tel quel, sans garantie (voir la licence) : garde une copie de ton dossier Blocus si tes données sont importantes.

## Licence

Blocus est distribué sous la [licence MIT](LICENSE) : tu peux l'utiliser, le copier, le modifier et le redistribuer, y compris dans un projet commercial. Garde la mention de copyright et le texte de la licence dans toute copie.

L'app livre aussi des composants tiers, chacun sous sa propre licence, avec leurs textes inclus dans les fichiers distribués :
- [Electron](https://www.electronjs.org) (MIT, `LICENSE.electron.txt`) ;
- Chromium (licences BSD et autres, `LICENSES.chromium.html`) ;
- [electron-updater](https://github.com/electron-userland/electron-builder) et ses dépendances (MIT, ISC et BSD, dans l'archive de l'app).

## English

Blocus is an offline exam-season planner for students, built as a desktop app for Windows, macOS and Linux. It covers:
- an exam calendar and a daily study plan;
- revision sheets with quizzes and spaced review;
- Moodle course file downloads with your own login;
- optional AI help through your local Claude Code or Codex.

The interface is in French. Download the Windows installer, the macOS disk image (Apple Silicon and Intel) or the Linux AppImage from [Releases](https://github.com/Kirato77/blocus/releases/latest). Your data stays in a folder on your computer.

The macOS app is not notarized by Apple: open it once, then allow it with "Open Anyway" in System Settings → Privacy & Security. On macOS, Blocus tells you when a new version is out, and you install it yourself.

On Windows and Linux, installed copies (0.3.0 and later) update themselves from this repository's releases. Every update list is signed with an ed25519 key, and the app checks the signature, then the SHA-512 of the file before installing. Report vulnerabilities privately through GitHub Security Advisories.

Licensed under the [MIT License](LICENSE). Not affiliated with any university, Moodle, Anthropic or OpenAI.
