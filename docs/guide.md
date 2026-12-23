# Guide de Blocus

Tout ce que l'app sait faire, en détail. Pour l'installer : [page d'accueil](../README.md#télécharger).

- [Premier lancement](#premier-lancement)
- [Ce que fait Blocus](#ce-que-fait-blocus) : [préparer un cours](#préparer-un-cours), [images dans les fiches](#images-dans-les-fiches)
- [Moodle et anciens examens](#moodle-et-anciens-examens)
- [IA](#ia) : [sur un téléphone ou une tablette](#ia-sur-un-téléphone-ou-une-tablette)
- [Faire ses exercices au stylet](#faire-ses-exercices-au-stylet)
- [Le même planning sur l'ordinateur et la tablette](#le-même-planning-sur-lordinateur-et-la-tablette) : [par un fichier](#dun-appareil-à-lautre-par-un-fichier)
- [Ce qui change sur un téléphone ou une tablette](#ce-qui-change-sur-un-téléphone-ou-une-tablette)
- [Mises à jour](#mises-à-jour)
- [Dépannage](#dépannage)

## Premier lancement

1. Blocus te demande où ranger tes données. Choisis un dossier. Tu peux le synchroniser (Nextcloud, Drive, clé USB…) pour tout retrouver sur un autre PC, même avec Blocus ouvert sur deux PC : celui qui enregistre en second réunit ses changements et ceux du premier. Laisse quand même ton outil finir sa copie avant de changer de PC.
2. Commence avec un planning vide, ou importe un fichier : un export Blocus, ou un programme partagé par un ami.
3. Ajoute tes cours à la main, ou importe-les depuis Moodle dans Réglages.

### Quitter

Ferme la fenêtre : Blocus enregistre tout avant de se fermer. Sous macOS, Cmd+Q fait la même chose.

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

### IA sur un téléphone ou une tablette

- **Sans rien configurer** : chaque bouton IA prépare la question, avec le texte de la fiche et les fichiers du cours concernés, et l'envoie à ton app Claude, ChatGPT ou autre. Elle répond avec le compte que tu as déjà. La question est aussi copiée, au cas où l'app s'ouvrirait sans elle.
  - Sur Android, choisis ton app une fois : ensuite, un appui suffit, et sur une tablette elle s'ouvre à côté de Blocus.
  - « Nouvelle conversation », sous les boutons, devient « même conversation » quand tu le touches : Blocus copie la question et ramène ton app là où tu l'avais laissée. Il te reste à coller. Aucune app ne permet d'écrire à ta place dans une conversation ouverte.
  - **Créer des fiches** : Academy → « Préparer ce cours ». Envoie le fichier proposé, copie la réponse, puis « Coller la réponse » (voir [Préparer un cours](#préparer-un-cours)).
- **Avec ta propre clé API Claude (facultatif)** : les réponses arrivent dans Blocus, avec le texte de tes slides et les pages citées. Réglages → Intelligence artificielle.
  - **C'est payant, à part de tout abonnement** : un abonnement Claude ou ChatGPT ne paie pas l'API. Elle se facture à l'usage, sur un compte [platform.claude.com](https://platform.claude.com) avec du crédit prépayé. Fin 2026, un million de tokens coûte 2 $ en entrée et 10 $ en sortie avec Sonnet, 4 $ et 20 $ avec Opus ([tarifs](https://platform.claude.com/docs/en/about-claude/pricing)) : quelques centimes par question, davantage pour écrire des fiches. Mets-toi une limite de dépense.
  - La clé est gardée par le trousseau iOS ou l'Android Keystore. Si ce stockage ne marche pas, Blocus refuse la clé au lieu de la ranger ailleurs. Un bouton la supprime.
  - Les slides scannées ou manuscrites n'ont pas de texte à lire : envoie plutôt le fichier à ton app d'IA.

## Faire ses exercices au stylet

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

## Le même planning sur l'ordinateur et la tablette

Une fois les appareils associés, ce que tu fais sur l'un arrive sur l'autre tout seul : fiches, progression, tâches, notes, corrections et images.

1. Mets les deux sur le même Wi-Fi et ouvre Blocus sur les deux (version 0.10.1 ou plus récente).
2. Sur la tablette ou le téléphone : touche « Associer à mon ordinateur » au premier lancement, ou dans Réglages → Sur cet appareil.
3. Sur l'ordinateur : Réglages → Tablette et téléphone → « Associer un appareil ». Il trouve l'autre tout seul.
4. Le même nombre s'affiche sur les deux écrans : réponds « Oui, le même » sur chacun. S'il est différent, réponds « Non ».

Ensuite :
- L'échange se fait tant que Blocus est ouvert sur les deux, sur le même Wi-Fi, en une dizaine de secondes. En haut, « Enregistré » devient « Synchronisé » quand tous tes appareils ont tout : tu peux alors changer d'appareil.
- Sans réseau commun, chacun continue de son côté. Tout est réuni à la prochaine rencontre, selon les règles ci-dessous.
- Rien ne bouge pendant que tu écris, qu'une fenêtre ou un PDF est ouvert, ou que l'IA répond : l'échange attend.
- « Copier les fichiers des cours », sur l'ordinateur, envoie les PDF qui manquent de chaque côté. Blocus montre d'abord leur nombre et leur taille, et n'en remplace aucun.
- Un ordinateur s'associe à autant d'appareils que tu veux : recommence les mêmes étapes pour chacun. Ils passent tous par lui : ce que tu fais sur le téléphone arrive sur la tablette quand l'ordinateur a vu les deux. À partir de deux, tous doivent avoir la version 0.10.1 ou plus récente.
- Si l'adresse d'un appareil change, l'ordinateur le retrouve tout seul sur le Wi-Fi.

Si l'appareil n'est pas trouvé, ouvre « L'appareil n'est pas trouvé ? » et tape l'adresse affichée dessus. Certains Wi-Fi (campus, résidence, box avec l'isolation des appareils activée) empêchent les appareils de se voir : utilise le partage de connexion de ton téléphone ou de ton ordinateur, ou un fichier. Android 17 et iOS demandent l'autorisation d'utiliser le réseau local : accepte-la.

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

## Ce qui change sur un téléphone ou une tablette

- **Moodle et sites de partage** : la connexion se fait dans une page de l'app, que tu fermes avec « Terminé ». Certains comptes (Google, par exemple) refusent de se connecter dans une app : dans ce cas, télécharge le fichier avec ton navigateur, puis ajoute-le au cours avec « Ajouter un fichier ». S'il porte le nom d'un fichier cité par tes fiches, les liens vers ses pages marchent.
- **Fichiers** : les PDF (à la page citée), images et textes s'ouvrent dans Blocus ; un Word, un PowerPoint ou un son, dans une autre app.
- **Exports et agenda** passent par le menu de partage de l'appareil.
- **Sauvegardes** : une par heure d'utilisation, comme sur l'ordinateur. Tu les retrouves dans Réglages → Sur cet appareil.
- **Désinstaller l'app efface tes données** : exporte-les avant.
- **Mises à jour** : l'app te prévient quand une nouvelle version est sortie, et tu l'installes toi-même.

## Mises à jour

Sous Windows et Linux, à partir de la version 0.3.0, Blocus se met à jour tout seul :
1. il vérifie au démarrage, puis toutes les 6 heures, s'il existe une nouvelle version sur ce dépôt ;
2. il vérifie sa signature, puis la télécharge en arrière-plan ;
3. il te prévient quand elle est prête ;
4. il l'installe quand tu fermes Blocus (jamais pendant l'arrêt de Windows).

Sous macOS, Blocus vérifie de la même façon s'il existe une nouvelle version signée, mais il ne peut pas l'installer : macOS réserve cela aux applications signées avec un certificat Apple. Un message dans la fenêtre te prévient et ouvre la page de téléchargement. Quitte Blocus, remplace-le dans Applications, puis autorise-le comme au premier jour (voir [macOS](../README.md#macos)).

Tes données ne sont jamais touchées par une mise à jour.

- Sous Linux, l'AppImage est remplacée là où elle se trouve : son dossier doit t'appartenir (ton dossier personnel, par exemple, mais pas `/opt`).
- Les versions 0.2.x et plus anciennes ne se mettent pas à jour : installe la dernière version une fois à la main, comme au premier jour.
- Pour couper les mises à jour, lance Blocus avec la variable d'environnement `BLOCUS_UPDATE_URL` vide (`BLOCUS_UPDATE_URL= ./blocus-linux-x64.AppImage`).

## Dépannage

- **L'AppImage ne démarre pas** (« Cannot mount AppImage », « fuse ») : installe FUSE 3 (voir [Linux](../README.md#linux)).
- **« Le port 47635 est pris »** : un autre programme l'utilise. Ferme-le, ou lance Blocus avec `BLOCUS_PORT=47640` (par exemple).
- **Moodle ou un site de partage demande de se connecter** : connecte-toi dans la fenêtre ouverte par Blocus, puis réessaie. Si ton école passe par un compte Google, il faut Chrome, Chromium, Edge ou Brave : Google refuse les fenêtres intégrées aux apps.
- **Les boutons IA ouvrent le navigateur au lieu de répondre dans Blocus** : `claude` ou `codex` n'est pas trouvé, ou pas connecté. Lance-le une fois dans un terminal, puis relance Blocus.
- **macOS ne propose pas « Ouvrir quand même »** : essaie d'abord d'ouvrir Blocus depuis Applications, puis retourne tout de suite dans Confidentialité et sécurité.
- **« blocus.json est abîmé »** : dans ton dossier Blocus, remplace `blocus.json` par la copie la plus récente de `.blocus-sauvegardes` (dossier caché ; Cmd+Maj+. le montre sous macOS, Ctrl+H sous Linux), renommée `blocus.json`.
- **Une mise à jour ne s'installe pas sous Linux** : vérifie que le dossier de l'AppImage t'appartient.
