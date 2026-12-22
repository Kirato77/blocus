# Blocus

Planificateur de blocus qui tourne sur ton PC, même hors ligne : tes examens, ce qu'il faut voir chaque jour, des fiches de révision avec quiz, les fichiers de tes cours Moodle rangés au même endroit, et une IA qui s'appuie sur tes slides.

Tes données restent sur ton ordinateur, dans un dossier que tu choisis. Aucun compte, aucun serveur en ligne.

## Télécharger

Prends la dernière version dans [Releases](../../releases/latest) :

| Système | Fichier |
|---|---|
| Windows 11 | `blocus-windows-x64.exe` |
| Linux (Ubuntu, Debian, Fedora, Arch…) | `blocus-linux-x64` |

Rien à installer : c'est un seul fichier.

**Windows.** Double-clique sur le fichier. Comme l'exécutable n'est pas signé, Windows affiche « Windows a protégé votre ordinateur » : clique sur « Informations complémentaires », puis « Exécuter quand même ». Une fenêtre noire s'ouvre avec Blocus dans ton navigateur ; laisse-la ouverte pendant que tu révises.

**Linux.** Rends le fichier exécutable, puis lance-le :

```sh
chmod +x blocus-linux-x64
./blocus-linux-x64
```

Si un message parle de `libatomic.so.1`, installe cette petite bibliothèque : `sudo apt install libatomic1` (Ubuntu, Debian) ou `sudo dnf install libatomic` (Fedora). Il faut une distribution avec glibc 2.28 ou plus récent.

Pour arrêter Blocus : le bouton ⏻ en haut de la page, ou Ctrl+C dans la fenêtre du terminal.

## Premier lancement

1. Blocus s'ouvre dans ton navigateur et te demande où ranger tes données. Choisis un dossier ; tu peux le synchroniser (Nextcloud, Drive, clé USB…) pour tout retrouver sur un autre PC.
2. Commence avec un planning vide, ou importe un fichier (un export Blocus, ou un programme partagé par un ami).
3. Ajoute tes cours à la main, ou importe-les depuis Moodle dans Réglages.

## Ce que fait Blocus

- **Aujourd'hui** : la prochaine chose à faire, les fiches du jour et le temps qu'elles demandent, les révisions et tes tâches.
- **Plan de révision** : la matière répartie jusqu'à la veille de chaque examen, recalculée chaque jour selon ta progression. Temps par fiche, heures max et jours de repos se règlent.
- **Calendrier** des examens, échéances et tâches, avec un export vers ton agenda (.ics).
- **Cours** : dates, consignes, liens, notes, tâches, et les fichiers du cours.
- **Fiches de révision** (onglet Academy) : l'essentiel, une intuition, l'énoncé exact, un exemple, les pièges et des questions de rappel. Quiz, révisions espacées, démonstrations et exercices à dévoiler étape par étape.
- **Partage** : « Partager mon programme » donne à tes amis tes cours et liens, sans tes notes ni ta progression.

## Moodle

« Tout télécharger » dans un cours cherche les nouveaux fichiers sur la plateforme, te les propose, puis télécharge ce qui manque, sans jamais remplacer un fichier déjà présent. « Importer mes cours depuis Moodle » (Réglages) ajoute tous les cours où tu es inscrit.

La connexion se fait dans une fenêtre de navigateur à part, avec ton propre compte : tu tapes toi-même ton identifiant, et Blocus ne le lit ni ne l'enregistre. Seule ta session reste dans le profil de ce navigateur, sur ton PC. Il faut Chrome, Chromium, Edge ou Brave (Edge est déjà là sous Windows 11). Navigateur ailleurs : lance Blocus avec `CHROME=/chemin/vers/le/navigateur`.

## IA

Chaque bouton IA (expliquer une fiche, corriger ta réponse au quiz, un indice sur un exercice, résumer un fichier, écrire des fiches à partir de tes cours) fonctionne de deux façons :

- **Dans la page**, si [Claude Code](https://code.claude.com) (`claude`) ou [Codex](https://github.com/openai/codex) (`codex`) est installé et connecté sur ton PC. Connecte-toi une fois dans un terminal (`claude`, puis `/login`), puis relance Blocus. Pour que l'IA lise tes PDF, installe aussi `pdftotext` : `sudo apt install poppler-utils` (Ubuntu, Debian), `sudo pacman -S poppler` (Arch), ou [Poppler pour Windows](https://github.com/oschwartz10612/poppler-windows) avec son dossier `bin` dans le PATH.
- **Sinon**, le bouton ouvre Claude, ChatGPT, Le Chat ou Gemini dans ton navigateur, avec le prompt prêt et copié.

L'IA tourne avec ton propre compte. Elle ne reçoit que la fiche et le texte des pages du cours concernées ; ses outils sont coupés, elle n'a accès ni à tes fichiers ni à internet. Elle cite ses pages : clique sur « [p. 34] » pour vérifier dans le PDF. Rien ne part sans ton clic.

## Vie privée et sécurité

- Blocus n'écoute que sur ton propre PC (127.0.0.1), et chaque lancement crée une clé de session que seule la page connaît.
- Tes données (`blocus.json`) et tes fichiers de cours restent dans ton dossier. Une copie de sauvegarde est faite chaque heure dans `.blocus-sauvegardes` (les 30 dernières).
- Les seules connexions sortantes : les plateformes de cours où tu te connectes, et l'IA quand tu cliques sur un bouton IA.
- Les fiches faites à partir de slides réservées aux inscrits ne sont jamais incluses dans « Partager mon programme » ; elles ne partent qu'avec « Exporter les fiches », si tu le choisis.

## Depuis les sources

Il faut Node.js 22 ou plus récent ; aucune dépendance à installer.

```sh
npm start        # lance Blocus
npm test         # tests intégrés du serveur
npm run build    # Node 26+ : construit dist/blocus-<système>-x64
npm run smoke -- dist/blocus-linux-x64   # lance l'exécutable comme un nouvel utilisateur
```

Chaque tag `v*` construit et teste les deux exécutables sur GitHub Actions, puis les publie ensemble.

## English

Blocus is an offline exam-season planner for students: exam calendar, a daily study plan, revision sheets with quizzes and spaced review, Moodle course file downloads with your own login, and optional AI help through your local Claude Code or Codex. The interface is in French. Download the Windows 11 or Linux executable from Releases; your data stays in a folder on your computer.

## Licence

[MIT](LICENSE)
