# Blocus

[![CI](https://github.com/Kirato77/blocus/actions/workflows/ci.yml/badge.svg)](https://github.com/Kirato77/blocus/actions/workflows/ci.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

Planificateur de blocus qui tourne sur ton PC, ton téléphone et ta tablette, même hors ligne. Il réunit :
- tes examens et ce qu'il faut voir chaque jour ;
- des fiches de révision avec quiz ;
- les fichiers de tes cours et les anciens examens, cherchés en ligne et rangés au même endroit ;
- sur une tablette, tes exercices envoyés dans ton app d'écriture (Nebo, Goodnotes, Samsung Notes…) ;
- une IA qui s'appuie sur tes slides.

Tes données restent sur ton appareil : sur un ordinateur, dans un dossier que tu choisis. Il n'y a ni compte ni serveur en ligne.

*English summary at the end.*

## Installer

Prends la dernière version dans [Releases](https://github.com/Kirato77/blocus/releases/latest) :

| Système | Fichier |
|---|---|
| Windows 10 et 11 (64 bits) | `blocus-windows-x64-setup.exe` |
| macOS 13 et plus récent (Apple Silicon et Intel) | `blocus-macos-universal.dmg` |
| Linux 64 bits (Ubuntu, Debian, Fedora, Arch…) | `blocus-linux-x64.AppImage` |
| Android 8 et plus récent | `blocus-android.apk` (voir [Téléphone et tablette](#téléphone-et-tablette)) |
| iPhone et iPad, iOS 17.5 et plus récent | `blocus-ios.ipa` (voir [Téléphone et tablette](#téléphone-et-tablette)) |

Les deux fichiers pour téléphone et tablette arrivent un peu après les autres sur une nouvelle version, et peuvent y manquer.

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

1. Blocus te demande où ranger tes données. Choisis un dossier. Tu peux le synchroniser (Nextcloud, Drive, clé USB…) pour tout retrouver sur un autre PC, même avec Blocus ouvert sur deux PC : celui qui enregistre en second réunit ses changements et ceux du premier. Laisse quand même ton outil finir sa copie avant de changer de PC.
2. Commence avec un planning vide, ou importe un fichier : un export Blocus, ou un programme partagé par un ami.
3. Ajoute tes cours à la main, ou importe-les depuis Moodle dans Réglages.

## Ce que fait Blocus

- **Aujourd'hui** : la prochaine chose à faire, les fiches du jour et le temps qu'elles demandent, les révisions et tes tâches.
- **Plan de révision** : la matière répartie jusqu'à la veille de chaque examen, recalculée chaque jour selon ta progression. Tu règles le temps par fiche, le nombre d'heures maximum et les jours de repos.
- **Calendrier** des examens, échéances et tâches, avec un export vers ton agenda (.ics).
  - **Suivi** : pour chaque jour passé, les fiches faites sur celles conseillées, et les révisions. Clique sur un jour pour la liste. Ce que tu n'as pas fait est réparti sur les jours suivants, pas entassé sur le lendemain.
- **Cours** : dates, consignes, liens, notes, tâches et fichiers du cours. Un PDF s'ouvre dans une fenêtre de Blocus ; un Word, un PowerPoint ou un zip, dans le programme habituel de ton PC.
- **Fiches de révision** (onglet Academy) : l'essentiel, une intuition, l'énoncé exact, un exemple, les pièges et des questions de rappel. Tu as aussi des quiz, des révisions espacées, et des démonstrations et exercices à dévoiler étape par étape.
  - Tu les écris toi-même, ou ton IA les écrit à partir de tes fichiers : voir [Préparer un cours](#préparer-un-cours).
  - Une fiche peut contenir des images : voir [Images dans les fiches](#images-dans-les-fiches).
- **Partage** : « Partager mon programme » donne à tes amis tes cours et tes liens, sans tes notes ni ta progression.

### Préparer un cours

Academy → ton cours → « Préparer ce cours » (« Ajouter des fiches » s'il en a déjà). Blocus fait lire tes fichiers à l'IA un par un, les cours avant les exercices et les examens, et range les fiches au fur et à mesure.

- **Rien n'est oublié en silence.** À côté de chaque fichier, Blocus affiche les pages qu'aucune fiche ne cite. L'IA les relit une fois. S'il n'y a rien à y apprendre (plan, bibliographie), elles sont écartées, et la liste te dit lesquelles. « Laisser » les écarte à la main.
- **Tu peux arrêter et reprendre.** Ce qui est écrit reste, même si ta limite d'usage est atteinte. « Préparer tout ce qui manque » repart de là, un autre jour ou sur un autre appareil.
- **Consignes trouvées dans les fichiers.** Quand un fichier dit ce qui est à connaître ou ce qui est permis à l'examen, Blocus te montre la phrase et sa page. Tu choisis si elle devient une consigne du cours.
- Compte une à trois minutes par demande, et une à trois demandes par fichier. Le nombre est affiché avant de commencer.
- « Les retirer » enlève d'un coup toutes les fiches de la dernière préparation.
- Un scan ou des notes manuscrites n'ont pas de texte : Blocus te dit quels fichiers il n'a pas pu lire.

Sans IA installée sur ton appareil, c'est le même parcours, un fichier à la fois : tu envoies le fichier à ton app d'IA, tu colles sa réponse, et Blocus propose le suivant.

### Images dans les fiches

Ouvre une fiche, clique sur « Modifier », place le curseur là où tu veux l'image, puis :
- clique sur « Ajouter une image » sous le texte ;
- ou colle une image copiée (Ctrl+V, ⌘V sur Mac), ou glisse un fichier dans le texte ;
- sur un téléphone ou une tablette, tu peux aussi « Prendre une photo », ou « Découper dans un PDF du cours » : place le cadre autour du schéma d'une slide. Sur un ordinateur, une capture d'écran collée fait la même chose.

Tape une légende si tu veux, puis « Ajouter ». L'image se range dans le dossier du cours, sous `Images`, sans jamais remplacer un fichier. Elle s'écrit dans le texte sur sa propre ligne, `![légende](Images/exemple.png)` : tu peux la déplacer ou l'effacer comme du texte.

- Formats : JPEG, PNG, GIF et SVG, et ce que ton appareil sait lire d'autre (WebP, HEIC sur iPhone et Mac), converti au passage.
- Une photo est réduite à 2400 pixels et perd ses informations cachées, dont l'endroit où elle a été prise. Un GIF ou un SVG est gardé tel quel.
- « Exporter » et « Exporter les fiches » emportent les images de tes fiches. « Partager mon programme » ne les contient jamais.

## Téléphone et tablette

La même app que sur l'ordinateur, sur Android, iPhone et iPad. Elle démarre vide. Sur une tablette, la liste des cours ou des fiches reste à côté de la page dès qu'il y a la place, et l'app suit l'écran quand tu le tournes ou que tu le partages en deux.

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

### Le même planning sur l'ordinateur et la tablette

Une fois les deux appareils associés, ce que tu fais sur l'un arrive sur l'autre tout seul : fiches, progression, tâches, notes, corrections et images.

1. Mets les deux sur le même Wi-Fi et ouvre Blocus sur les deux.
2. Sur la tablette ou le téléphone : Réglages → Sur cet appareil → « Associer à mon ordinateur ». Un code s'affiche.
3. Sur l'ordinateur : Réglages → Tablette et téléphone. Tape le code, puis « Associer ».

Ensuite :
- L'échange se fait tant que Blocus est ouvert sur les deux, sur le même Wi-Fi, en une dizaine de secondes. En haut, « Enregistré » devient « Synchronisé » quand l'autre appareil a tout : tu peux alors changer d'appareil.
- Sans réseau commun, chacun continue de son côté. Tout est réuni à la prochaine rencontre, selon les règles ci-dessous.
- Rien ne bouge pendant que tu écris, qu'une fenêtre ou un PDF est ouvert, ou que l'IA répond : l'échange attend.
- « Copier les fichiers des cours », sur l'ordinateur, envoie les PDF qui manquent de chaque côté. Blocus montre d'abord leur nombre et leur taille, et n'en remplace aucun.
- Un ordinateur s'associe à un seul appareil à la fois.

Si la tablette n'est pas trouvée, ouvre « La tablette n'est pas trouvée ? » et tape l'adresse affichée sous le code. Certains Wi-Fi (campus, résidence) empêchent les appareils de se voir : utilise le partage de connexion de ton téléphone, ou un fichier. Android 17 et iOS demandent l'autorisation d'utiliser le réseau local : accepte-la.

### D'un appareil à l'autre par un fichier

1. Sur le premier, Réglages → Exporter.
2. Envoie-toi le fichier (Drive, e-mail, câble, Quick Share…).
3. Sur le second, Réglages → Importer, puis « Fusionner ». Sur Android, « Partager » le fichier vers Blocus fait la même chose.

« Fusionner » réunit ce que tu as fait des deux côtés : fiches, progression, tâches, notes, corrections et images. Quand la même chose a changé des deux côtés :
- la plus récente est gardée ;
- pour une fiche révisée sur les deux, la dernière révision dit où tu en es, et tous les jours de révision comptent ;
- deux notes différentes sont gardées l'une sous l'autre.

Une chose supprimée d'un côté l'est aussi de l'autre. Blocus retient les dates de ces changements depuis la version 0.8.0 : installe-la sur les deux appareils. Entre deux copies plus anciennes, il garde tout et ne supprime rien. « Tout remplacer » efface d'abord ce qu'il y a sur l'appareil. Une copie de sauvegarde est faite avant, dans les deux cas.

Les PDF et les autres fichiers du cours ne sont pas dans l'export : « Tout télécharger », sur la page de chaque cours, reprend ceux qui viennent du web, et « Ajouter un fichier » sert pour les autres.

### Ce qui change sur un téléphone ou une tablette

- **Moodle et sites de partage** : la connexion se fait dans une page de l'app, que tu fermes avec « Terminé ». Certains comptes (Google, par exemple) refusent de se connecter dans une app : dans ce cas, télécharge le fichier avec ton navigateur, puis ajoute-le au cours avec « Ajouter un fichier ». S'il porte le nom d'un fichier cité par tes fiches, les liens vers ses pages marchent.
- **Fichiers** : les PDF (à la page citée), images et textes s'ouvrent dans Blocus ; un Word, un PowerPoint ou un son, dans une autre app.
- **Exports et agenda** passent par le menu de partage de l'appareil.
- **Sauvegardes** : une par heure d'utilisation, comme sur l'ordinateur. Tu les retrouves dans Réglages → Sur cet appareil.
- **Désinstaller l'app efface tes données** : exporte-les avant.
- **Mises à jour** : l'app te prévient quand une nouvelle version est sortie, et tu l'installes toi-même.

### Faire ses exercices au stylet

Blocus prépare l'énoncé, tu écris dans l'app que tu aimes : Nebo (devenu MyScript Notes), Goodnotes, Samsung Notes ou une autre.

**Un exercice.** Sur sa fiche, touche « Faire au stylet ». Blocus cherche l'énoncé dans le PDF cité par la fiche et le découpe, sans la solution.
1. Touche « Copier et ouvrir ». La première fois, choisis ton app dans la liste (à changer dans Réglages → Sur cet appareil). Sur iPhone et iPad, « Copier l'image », puis ouvre ton app toi-même.
2. Dans ton app : appui long sur la page, puis « Coller ».

Sur une tablette Android (12L ou plus récent), ton app s'ouvre à côté de Blocus. Si la tienne préfère l'ouvrir en grand, partage l'écran une fois à la main : Blocus garde ensuite les deux côte à côte. Pour ne plus le faire : Réglages → Sur cet appareil.

Le cadre n'est pas bon ? « Ajuster le cadre » : tire un bord ou un coin avec le doigt ou le stylet, déplace-le par son milieu, ou trace-en un autre. « + Morceau » ajoute la suite de l'énoncé, même sur une autre page. Blocus retient ton choix. Dans un doute (énoncé introuvable, solution mêlée au texte), il prend le texte de la fiche. Regarde quand même l'image avant de la copier : un corrigé mis en page autrement peut lui échapper.

**Une série.** Dans Academy, sur la vue d'ensemble du cours, « Exercices au stylet » fait un seul PDF avec un énoncé par page et de la place pour écrire (quadrillé, ligné ou blanc) : les exercices du jour, un chapitre, ou ceux que tu coches. « Envoyer à mon app » l'ouvre par le menu de partage. Si ton app n'y est pas, « Enregistrer sur l'appareil » (Android), puis importe le fichier depuis ton app.

**Corriger ma copie.** Dans ton app de notes, exporte la page (PDF ou image) et choisis « Partager » → Blocus. Il propose le dernier exercice envoyé ; tu peux en choisir un autre. « Faire corriger par mon IA » met l'énoncé et ta copie dans un PDF, et l'envoie avec la correction de la fiche. L'IA dit ce qu'elle lit, montre la première erreur et donne un indice, sans écrire la solution. Ensuite :
- « Coller la réponse », puis « À refaire », garde la correction dans le **carnet d'erreurs** du cours, à relire la veille de l'examen ;
- « Réussi » ou « À refaire » met ton plan à jour.

Le PDF d'une série, une fois rempli, se corrige de la même façon, en une fois. Sur iPhone et iPad, enregistre ta page dans Fichiers, puis « Corriger ma copie » → « Choisir un fichier ». Une photo d'une feuille marche aussi. Une IA lit parfois mal une écriture : regarde ce qu'elle a retranscrit.

**N'importe quelle page.** Dans un PDF ouvert, « Découper » fait la même chose sans fiche.

### IA sur un téléphone ou une tablette

- **Sans rien configurer** : chaque bouton IA prépare la question, avec le texte de la fiche et les fichiers du cours concernés, et l'envoie à ton app Claude, ChatGPT ou autre. Elle répond avec le compte que tu as déjà. La question est aussi copiée, au cas où l'app s'ouvrirait sans elle.
  - Sur Android, choisis ton app une fois : ensuite, un appui suffit, et sur une tablette elle s'ouvre à côté de Blocus.
  - « Nouvelle conversation », sous les boutons, devient « même conversation » quand tu le touches : Blocus copie la question et ramène ton app là où tu l'avais laissée. Il te reste à coller. Aucune app ne permet d'écrire à ta place dans une conversation ouverte.
  - **Créer des fiches** : Academy → « Préparer ce cours ». Envoie le fichier proposé, copie la réponse, puis « Coller la réponse » (voir [Préparer un cours](#préparer-un-cours)).
- **Avec ta propre clé API Claude (facultatif)** : les réponses arrivent dans Blocus, avec le texte de tes slides et les pages citées. Réglages → Intelligence artificielle.
  - **C'est payant, à part de tout abonnement** : un abonnement Claude ou ChatGPT ne paie pas l'API. Elle se facture à l'usage, sur un compte [platform.claude.com](https://platform.claude.com) avec du crédit prépayé. Fin 2026, un million de tokens coûte 2 $ en entrée et 10 $ en sortie avec Sonnet, 4 $ et 20 $ avec Opus ([tarifs](https://platform.claude.com/docs/en/about-claude/pricing)) : quelques centimes par question, davantage pour écrire des fiches. Mets-toi une limite de dépense.
  - La clé est gardée par le trousseau iOS ou l'Android Keystore. Si ce stockage ne marche pas, Blocus refuse la clé au lieu de la ranger ailleurs. Un bouton la supprime.
  - Les slides scannées ou manuscrites n'ont pas de texte à lire : envoie plutôt le fichier à ton app d'IA.

## Moodle et anciens examens

- **Tout télécharger**, dans un cours : cherche en ligne ce que tu n'as pas encore et te le propose. Il télécharge ensuite ce qui manque, sans jamais remplacer un fichier déjà présent.
- **Importer mes cours depuis Moodle**, dans Réglages : ajoute tous les cours où tu es inscrit.
- **Anciens examens et documents partagés**, dans Réglages : donne une seule fois l'adresse d'un site où les étudiants de ton école partagent leurs documents. Blocus y trouve la page de chaque cours d'après son code (« ABCD123 » est aussi « abcd-123 »).
  - Les examens récents sont cochés d'avance (5 dernières années, à régler). Le reste est listé, et tu coches ce que tu veux.
  - Seule l'année écrite dans le titre compte : un examen sans année n'est pas coché. Les titres viennent d'autres étudiants et peuvent se tromper.
  - Un examen se range avec ceux que tu as déjà, dans le dossier du cours qui leur sert. S'il est identique à un fichier que tu as sous un autre nom, il n'est pas gardé en double.

Blocus ne connaît aucun site d'avance : il part des adresses que tu donnes. Dans un cours (Modifier → Plateforme et sites du cours), tu peux mettre une page Moodle, la page d'un prof ou la page du cours sur un site de partage. Il lit les liens de fichiers d'une page ordinaire. Un site qui n'affiche ses fichiers que dans une visionneuse, ou les répartit sur plusieurs pages, ne sera lu qu'en partie.

La connexion se fait dans une fenêtre à part, avec ton propre compte. Tu tapes toi-même ton identifiant : Blocus ne le lit ni ne l'enregistre. Seule ta session y reste, sur ton PC.

Cette fenêtre est celle de Chrome, Chromium, Edge ou Brave si tu en as un (avec un profil à part de ton navigateur de tous les jours). Sinon, Blocus ouvre la sienne ; le site est écrit dans son titre. Si ton navigateur est installé ailleurs, lance Blocus avec la variable `CHROME=/chemin/vers/le/navigateur`.

Télécharge seulement ce à quoi ton inscription te donne accès, et respecte les règles de ton établissement : les supports de cours appartiennent à leurs auteurs.

## IA

Chaque bouton IA (expliquer une fiche, corriger ta réponse au quiz, donner un indice sur un exercice, résumer un fichier, écrire des fiches à partir de tes cours) fonctionne de deux façons :

- **Dans Blocus**, si [Claude Code](https://code.claude.com) (`claude`) ou [Codex](https://github.com/openai/codex) (`codex`) est installé et connecté sur ton PC.
  - Connecte-toi une fois dans un terminal (`claude`, puis `/login`), puis relance Blocus.
  - Sous Windows, Blocus utilise `claude.exe` ou `codex.exe` (l'installeur officiel de Claude Code en met un dans ton dossier `.local\bin`).
  - Elle lit le texte de tes PDF sans rien installer de plus. Des slides scannées ou manuscrites n'ont pas de texte : Blocus te le dit.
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
  - l'IA, quand tu cliques sur un bouton IA (sur un téléphone avec ta clé API : `api.anthropic.com`, et rien d'autre) ;
  - ta tablette ou ton téléphone, sur ton propre réseau, si tu les as associés (voir [Sécurité](#sécurité)) ;
  - GitHub, pour les mises à jour. Blocus n'y envoie rien qui t'identifie, pas même un identifiant d'installation. GitHub voit seulement ton adresse IP, comme pour n'importe quel téléchargement.
- **Tes connexions** à Moodle et aux sites de partage restent dans une fenêtre à part (sur un ordinateur) ou dans l'app (sur un téléphone). Blocus ne voit jamais ton mot de passe.
- **Sur un téléphone**, tout est dans l'espace privé de l'app. L'app ne demande aucune autorisation d'accès à tes photos ni à tes fichiers : tu choisis chaque image toi-même. Sur iPhone, elle demande l'appareil photo la première fois que tu prends une photo.
- **Fiches Academy** : celles faites à partir de slides réservées aux inscrits ne sont jamais incluses dans « Partager mon programme ». Elles ne partent qu'avec « Exporter les fiches », si tu le choisis.

## Sécurité

- **Tablette et ordinateur** : une fois associée, l'app de la tablette écoute sur ton réseau local (port 47636), et l'ordinateur l'appelle. Rien ne passe par internet. Chaque message est chiffré et signé (AES-256-GCM) avec une clé tirée du code de 12 caractères : sans lui, personne sur le même Wi-Fi ne peut lire tes données ni en envoyer, et un ancien message renvoyé est refusé. La clé reste dans les deux appareils, hors des exports. « Dissocier » l'efface.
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
- **« Le port 47635 est pris »** : un autre programme l'utilise. Ferme-le, ou lance Blocus avec `BLOCUS_PORT=47640` (par exemple).
- **Moodle ou un site de partage demande de se connecter** : connecte-toi dans la fenêtre ouverte par Blocus, puis réessaie. Si ton école passe par un compte Google, il faut Chrome, Chromium, Edge ou Brave : Google refuse les fenêtres intégrées aux apps.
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
npm test         # tests du serveur, de la recherche de fichiers (sous Linux, avec Chrome ou Chromium) et des signatures de mise à jour
npm run dist     # construit le fichier de ton système dans dist/ (le .dmg demande un Mac)
npm run smoke -- dist/blocus-linux-x64.AppImage   # la lance comme un nouvel utilisateur
npm run smoke -- node_modules/.bin/electron . --ozone-platform=headless   # sans construire, ni ouvrir de fenêtre (Linux)
```

Aucun bundler ni framework : les fichiers sont ceux que l'app exécute.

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

Les apps pour téléphone sont dans `mobile/` : la même page (`app/index.html`), avec un adaptateur (`mobile/src/blocus.js`) qui répond aux requêtes `/api/*` à la place du serveur, dans [Capacitor](https://capacitorjs.com). Il faut Node.js 24, et Android Studio ou Xcode.

```sh
cd mobile && npm ci
npm test
npm run sync     # copie la page dans mobile/android et mobile/ios, à ouvrir dans Android Studio ou Xcode
```

Chaque changement passe par GitHub Actions, sous Ubuntu 24.04, Windows et macOS (Apple Silicon et Intel) : construction, installation et lancement de chaque fichier, puis mise à jour vers une version plus récente (`scripts/update-test.mjs` ; sous macOS, l'annonce de cette version).

Pour publier, monte la version dans `package.json` : une fois sur `main`, la release se fait seule (`.github/workflows/release.yml`).
1. Les mêmes tests passent, puis les fichiers et leurs listes de mise à jour signées sont publiés, sans être proposés aux copies installées.
2. Les fichiers Windows et Linux de la release précédente se mettent à jour vers la nouvelle depuis GitHub.
3. La nouvelle version devient la dernière en date, et les copies installées la reçoivent.
4. Ensuite seulement, `.github/workflows/mobile.yml` construit et teste les apps pour téléphone (émulateur Android, simulateur iOS), puis les ajoute à la release. Un échec ici ne bloque jamais les ordinateurs. L'APK n'est publié que signé par la clé permanente du projet (secrets `BLOCUS_ANDROID_KEYSTORE` et `BLOCUS_ANDROID_KEYSTORE_PASSWORD`).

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
- [electron-updater](https://github.com/electron-userland/electron-builder) et ses dépendances (MIT, ISC et BSD, dans l'archive de l'app) ;
- [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0) ;
- sur téléphone, [Capacitor](https://capacitorjs.com) (MIT) et les polices [STIX Two Math](https://www.stixfonts.org) et [Noto Serif](https://fonts.google.com/noto) (SIL OFL 1.1).

## English

Blocus is an offline exam-season planner for students, built as a desktop app for Windows, macOS and Linux, with Android and iOS apps. It covers:
- an exam calendar and a daily study plan;
- revision sheets with quizzes and spaced review;
- course files from Moodle and past exams from the document-sharing site of your choice, with your own login;
- optional AI help through your local Claude Code or Codex, which can also write the sheets of a whole course and tells which pages have none;
- on a tablet, exercise statements cut out of the course PDFs, without their solutions, to copy into a handwriting app, or a whole series as one PDF with room to write.

The interface is in French. Download the Windows installer, the macOS disk image (Apple Silicon and Intel) or the Linux AppImage from [Releases](https://github.com/Kirato77/blocus/releases/latest). Your data stays in a folder on your computer.

The macOS app is not notarized by Apple: open it once, then allow it with "Open Anyway" in System Settings → Privacy & Security. On macOS, Blocus tells you when a new version is out, and you install it yourself.

On a phone, install `blocus-android.apk` (allow your browser to install unknown apps) or sideload the unsigned `blocus-ios.ipa` with your own Apple ID (SideStore, AltStore; a free Apple ID must renew it every 7 days). Pair the phone or tablet with the computer once, with a code, and both keep the same planner over your own Wi-Fi, end-to-end encrypted; without a common network, export on one and merge on the other. AI questions go to the Claude or ChatGPT app you already have, or are answered in the app with your own Claude API key, billed separately from any subscription.

On Windows and Linux, installed copies (0.3.0 and later) update themselves from this repository's releases. Every update list is signed with an ed25519 key, and the app checks the signature, then the SHA-512 of the file before installing. Report vulnerabilities privately through GitHub Security Advisories.

Licensed under the [MIT License](LICENSE). Not affiliated with any university, Moodle, Anthropic or OpenAI.
