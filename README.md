<div align="center">

<img src="app/icon.png" width="104" alt="">

# Blocus

**Tes examens, un jour à la fois.**

Blocus prépare ton plan de révision, tes fiches et tes quiz à partir de tes propres cours.<br>
Gratuit, sans compte, et il marche même hors ligne.

[![Dernière version](https://img.shields.io/github/v/release/Kirato77/blocus?label=version&color=2d5a47)](https://github.com/Kirato77/blocus/releases/latest)
[![Tests](https://github.com/Kirato77/blocus/actions/workflows/ci.yml/badge.svg)](https://github.com/Kirato77/blocus/actions/workflows/ci.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-2d5a47.svg)](LICENSE)

**[Télécharger](#télécharger)** · [Ce qu'il fait](#ce-que-blocus-fait-pour-toi) · [Questions fréquentes](#questions-fréquentes) · [Guide](docs/guide.md) · [English](#english)

<a href="https://kirato77.github.io/blocus/"><img src="docs/images/demo.gif" width="860" alt="Démonstration de Blocus. Le plan du jour propose la fiche à étudier. Une fiche de biologie s'ouvre avec le schéma de la mitose. L'IA l'explique et cite la page 4 des slides. Des slides deviennent des fiches. Sur une tablette, un exercice de mécanique se résout au stylet."></a>

[Voir la vidéo complète (45 secondes, sans son)](https://kirato77.github.io/blocus/)

</div>

> Le *blocus*, en Belgique, ce sont les semaines de révision avant les examens. L'app sert à tous ceux qui ont des examens à préparer, quels que soient l'école et le pays. Son interface est en français.

## Télécharger

| Ton appareil | Fichier | Installation |
|---|---|---|
| **Windows** 10 et 11 | [Télécharger pour Windows](https://github.com/Kirato77/blocus/releases/latest/download/blocus-windows-x64-setup.exe) (116 Mo) | [Étapes](#windows) |
| **macOS** 13 et plus récent | [Télécharger pour Mac](https://github.com/Kirato77/blocus/releases/latest/download/blocus-macos-universal.dmg) (212 Mo) | [Étapes](#macos) |
| **Linux** 64 bits | [Télécharger pour Linux](https://github.com/Kirato77/blocus/releases/latest/download/blocus-linux-x64.AppImage) (113 Mo) | [Étapes](#linux) |
| **Android** 8 et plus récent | [Télécharger pour Android](https://github.com/Kirato77/blocus/releases/latest/download/blocus-android.apk) (5 Mo) | [Étapes](#android) |
| **iPhone et iPad**, iOS 17.5 et plus récent | [Télécharger pour iPhone et iPad](https://github.com/Kirato77/blocus/releases/latest/download/blocus-ios.ipa) (2 Mo) | [Étapes](#iphone-et-ipad) |

Ces liens donnent toujours la dernière version. Juste après une sortie, les fichiers pour téléphone et tablette arrivent un peu plus tard que les autres. Ton système affichera un avertissement au premier lancement : c'est normal, [voici pourquoi](#pourquoi-mon-ordinateur-affiche-t-il-un-avertissement-).

## Commencer en trois étapes

1. **Ajoute tes examens** : à la main, ou d'un coup depuis Moodle.
2. **Donne tes cours** : tes PDF, ou « Tout télécharger » pour les prendre sur Moodle.
3. **Clique sur « Préparer ce cours »** : l'IA que tu as déjà écrit les fiches. Tu peux aussi les écrire toi-même.

Blocus calcule ensuite ton plan jusqu'au dernier examen. Il ne te reste qu'à cliquer sur « Commencer ».

## Ce que Blocus fait pour toi

### Tu sais quoi étudier chaque jour

Blocus répartit toute la matière jusqu'à la veille de chaque examen. Chaque matin, tu vois la première fiche à ouvrir, le temps qu'il faut compter, les révisions et tes tâches.

<img src="docs/images/plan.webp" width="860" alt="L'écran Aujourd'hui : la fiche « Les phases de la mitose » pour commencer, un bouton « Commencer », et la liste de quatre examens avec la progression et les jours qui restent.">

### Un jour raté ne ruine pas ton plan

Ce que tu n'as pas fait se répartit sur les jours suivants, au lieu de s'entasser sur le lendemain. Le calendrier garde ce que tu as vraiment fait. Tu choisis tes heures et tes jours de repos.

<img src="docs/images/calendrier.webp" width="860" alt="Le calendrier : pour chaque jour passé, les fiches faites sur celles conseillées ; pour les jours à venir, les fiches prévues par cours et les quatre examens.">

### Des fiches que tu comprends

Chaque fiche va droit au but : l'essentiel, une intuition, l'énoncé exact, un exemple, les pièges. Tu y ajoutes des schémas, des photos ou des morceaux de tes slides.

<img src="docs/images/fiche.webp" width="860" alt="Une fiche de biologie, « Les phases de la mitose », avec un résumé de deux phrases et un schéma des quatre phases.">

### De tes slides aux fiches, sans rien oublier

L'IA lit tes fichiers un par un et écrit les fiches, les quiz et les exercices, avec les pages d'où ils viennent. Blocus vérifie ensuite quelles pages n'ont aucune fiche et te le dit.

<img src="docs/images/preparer.webp" width="860" alt="La page « Préparer le cours avec l'IA » : cinq fichiers d'un cours, ceux dont les fiches sont faites, et la page 7 du chapitre 2 signalée sans fiche.">

### Une IA qui cite tes cours

Une notion ne passe pas ? L'IA l'explique autrement, à partir de tes slides, et cite la page. Un clic ouvre le PDF au bon endroit, pour vérifier. Elle utilise ton propre compte Claude ou ChatGPT, et rien ne part sans ton clic.

<img src="docs/images/ia.webp" width="860" alt="L'IA explique la mitose avec un exemple de six chromosomes. Chaque étape cite une page des slides, par exemple [p. 4], et la réponse finit par une question.">

### Des quiz qui insistent là où il faut

Réponds de mémoire, puis compare. Ce que tu savais revient dans quelques jours, ce que tu as raté revient plus vite.

<img src="docs/images/quiz.webp" width="860" alt="Une question de quiz sur la mitose, la réponse de l'étudiant, celle de la fiche, et les boutons « Je savais » et « Je ne savais pas ».">

### Tes exercices au stylet, dans ton app de notes

Sur une tablette, Blocus découpe l'énoncé dans le PDF, sans la solution, et l'envoie dans Nebo, Goodnotes, Samsung Notes ou une autre app. Renvoie-lui ta copie : ton IA montre la première erreur et donne un indice.

<img src="docs/images/stylet.webp" width="860" alt="Une tablette avec l'énoncé d'un exercice de mécanique, les forces dessinées à la main sur le schéma et le calcul de l'accélération.">

### Le même planning sur tous tes appareils

Fiches, progression, notes et images passent tout seuls entre l'ordinateur, la tablette et le téléphone, chiffrés, par ton propre Wi-Fi. Pour les associer, compare le nombre affiché sur les deux écrans : rien à taper. Sans Wi-Fi commun, un fichier suffit.

<img src="docs/images/appareils.webp" width="860" alt="La même fiche ouverte sur un ordinateur, une tablette et un téléphone.">

### Et aussi

- **Tes cours et les anciens examens** : Blocus les cherche sur Moodle et sur le site de partage de ton école, puis les range par cours. Tu te connectes toi-même, avec ton compte.
- **Ton agenda** : les examens et les échéances s'exportent vers Google Agenda, Apple Calendrier ou Outlook.
- **Tes amis** : partage ton programme, sans tes notes ni ta progression.
- **Ta vue** : thème clair ou sombre, navigation au clavier, et une mise en page qui suit la taille de l'écran.

Tout est expliqué dans le [guide](docs/guide.md).

## Questions fréquentes

### Est-ce vraiment gratuit ?

Oui. Il n'y a ni publicité, ni version payante, ni compte à créer. Le code est ouvert, sous licence MIT.

### Faut-il une IA ?

Non. Le plan, les fiches, les quiz et le calendrier marchent sans. L'IA est un plus, avec le compte que tu as déjà : dans Blocus si [Claude Code](https://code.claude.com) ou [Codex](https://github.com/openai/codex) est installé sur ton ordinateur, sinon dans ton navigateur ou dans l'app de ton téléphone. Une IA peut se tromper : garde tes cours sous les yeux.

### Où vont mes données ?

Nulle part. Elles restent dans un dossier de ton ordinateur, ou dans l'app sur ton téléphone, avec une copie de sauvegarde chaque heure. Quand tu demandes quelque chose à l'IA, elle reçoit la fiche et les pages concernées. Le détail est dans [Vie privée et sécurité](docs/securite.md).

### Est-ce que ça marche avec mon école ?

Oui, dès que tu as tes cours en PDF. Le téléchargement automatique fonctionne avec Moodle, la page d'un prof ou un site de partage de documents : tu donnes l'adresse une fois. Blocus ne lit et n'enregistre jamais ton mot de passe.

### Pourquoi mon ordinateur affiche-t-il un avertissement ?

Pour retirer ce message, il faut un certificat payant, et Blocus est gratuit. Chaque version est construite et testée en public par GitHub, à partir du code de cette page, et ses empreintes sont publiées avec elle.

### Est-ce qu'il se met à jour ?

Tout seul sous Windows et Linux. Sur Mac, Android, iPhone et iPad, Blocus te prévient et tu installes la nouvelle version. Tes données restent en place.

## Installation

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

## Téléphone et tablette

La même app que sur l'ordinateur. Elle démarre vide : [associe-la à ton ordinateur](docs/guide.md#le-même-planning-sur-lordinateur-et-la-tablette) pour y retrouver ton planning, ou [importe un fichier](docs/guide.md#dun-appareil-à-lautre-par-un-fichier).

### Android

1. Télécharge `blocus-android.apk` sur ton téléphone ou ta tablette, puis ouvre-le.
2. Android demande d'autoriser ton navigateur (ou ton gestionnaire de fichiers) à « installer des applications inconnues » : accepte, puis reviens en arrière. Tu peux retirer cette autorisation ensuite.
3. Play Protect peut proposer d'analyser l'app ou prévenir qu'il ne la connaît pas : elle ne passe pas par le Play Store.
4. Sur un Samsung Galaxy, le « Bloqueur automatique » peut refuser l'installation : désactive-le le temps d'installer (Paramètres → Sécurité et confidentialité → Bloqueur automatique), puis réactive-le.

Pour une nouvelle version, installe le nouvel APK par-dessus l'ancien : tes données restent. Si Android refuse (« conflit avec un package »), n'efface pas l'ancienne app avant d'avoir exporté tes données.

### iPhone et iPad

Apple n'autorise pas l'installation directe. `blocus-ios.ipa` n'est pas signé : il faut un outil comme [SideStore](https://sidestore.io) ou [AltStore](https://altstore.io), qui le signe avec ton propre identifiant Apple.

- Avec un identifiant gratuit, l'app cesse de s'ouvrir après 7 jours : l'outil doit la renouveler avant (il le fait tout seul s'il est bien installé). Tes données restent, tant que tu ne supprimes pas l'app.
- Avec un identifiant gratuit, trois apps installées de cette façon au plus.
- L'app peut aussi se lancer dans LiveContainer. La clé API peut alors être refusée par le trousseau : Blocus te le dit, et tout le reste fonctionne.

## Aide et documentation

- [Guide](docs/guide.md) : chaque fonction en détail, et le [dépannage](docs/guide.md#dépannage).
- [Vie privée et sécurité](docs/securite.md) : ce qui est gardé, envoyé et chiffré.
- [Développer Blocus](docs/developper.md) : lancer l'app depuis son code, les tests, la publication.
- Un problème ou une idée ? [Ouvre une issue](https://github.com/Kirato77/blocus/issues). Pour une faille de sécurité, passe par [ce formulaire privé](https://github.com/Kirato77/blocus/security/advisories/new).

Blocus t'aide ? Une étoile sur cette page aide d'autres étudiants à le trouver.

## Avertissements

- Blocus est un projet personnel, sans lien avec une université, avec Moodle ni avec les fournisseurs d'IA cités.
- Moodle, Claude, Codex, ChatGPT, Le Chat, Gemini, Chrome, Edge, Brave, Windows et macOS sont des marques de leurs propriétaires respectifs.
- Le logiciel est fourni tel quel, sans garantie (voir la licence) : garde une copie de ton dossier Blocus si tes données sont importantes.

Les cours montrés sur cette page sont inventés.

## Licence

Blocus est distribué sous la [licence MIT](LICENSE) : tu peux l'utiliser, le copier, le modifier et le redistribuer, y compris dans un projet commercial. Garde la mention de copyright et le texte de la licence dans toute copie.

L'app livre aussi des composants tiers, chacun sous sa propre licence, avec leurs textes inclus dans les fichiers distribués :
- [Electron](https://www.electronjs.org) (MIT, `LICENSE.electron.txt`) ;
- Chromium (licences BSD et autres, `LICENSES.chromium.html`) ;
- [electron-updater](https://github.com/electron-userland/electron-builder) et ses dépendances (MIT, ISC et BSD, dans l'archive de l'app) ;
- [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0) ;
- sur téléphone, [Capacitor](https://capacitorjs.com) (MIT) et les polices [STIX Two Math](https://www.stixfonts.org) et [Noto Serif](https://fonts.google.com/noto) (SIL OFL 1.1).

## English

**Blocus turns your own course files into a study plan, revision sheets and quizzes. It is free, needs no account and works offline.** The interface is in French.

- **A plan for every day.** The material is spread until the day before each exam, and recalculated when you miss a day.
- **Clear sheets with pictures**, step-by-step exercises, quizzes and spaced review.
- **AI help with your own account** (Claude Code, Codex, or the Claude and ChatGPT apps). It writes the sheets of a whole course, tells you which pages have none, and cites the page of your slides in every answer.
- **Course files and past exams**, fetched from Moodle or from the sharing site of your school with your own login.
- **Exercises with a pen.** On a tablet, Blocus cuts the statement out of the PDF, without its solution, and sends it to your handwriting app.
- **Every device.** The computer, tablet and phone stay in sync over your own Wi-Fi, end-to-end encrypted. Your data never goes through a server.

**Install.** Download the file for [Windows](https://github.com/Kirato77/blocus/releases/latest/download/blocus-windows-x64-setup.exe), [macOS](https://github.com/Kirato77/blocus/releases/latest/download/blocus-macos-universal.dmg), [Linux](https://github.com/Kirato77/blocus/releases/latest/download/blocus-linux-x64.AppImage), [Android](https://github.com/Kirato77/blocus/releases/latest/download/blocus-android.apk) or [iPhone and iPad](https://github.com/Kirato77/blocus/releases/latest/download/blocus-ios.ipa).

- On Windows, choose "More info", then "Run anyway": the installer is not signed.
- On macOS, open it once, then allow it with "Open Anyway" in System Settings → Privacy & Security.
- On Android, allow your browser to install unknown apps.
- On iPhone and iPad, sideload the file with your own Apple ID (SideStore, AltStore). A free Apple ID must renew it every 7 days.

Windows and Linux copies update themselves, after checking a signed list. Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/Kirato77/blocus/security/advisories/new).

Licensed under the [MIT License](LICENSE). Not affiliated with any university, Moodle, Anthropic or OpenAI.
