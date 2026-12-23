# Vie privée et sécurité

Ce que Blocus garde, ce qu'il envoie, et comment il se protège. Voir aussi le [guide](guide.md).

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

- **Tablette et ordinateur** : une fois associée, l'app de la tablette écoute sur ton réseau local (port 47636), et l'ordinateur l'appelle. Rien ne passe par internet. Chaque message est chiffré et signé (AES-256-GCM) avec une clé que les deux appareils calculent ensemble au moment de l'association (ECDH P-256) et qui ne passe jamais sur le réseau. Le nombre de 6 chiffres affiché sur les deux écrans prouve que personne ne s'est glissé entre eux : c'est pour cela qu'il faut le comparer, et rien n'est échangé avant ton « Oui » sur les deux. Ensuite, personne sur le même Wi-Fi ne peut lire tes données ni en envoyer, et un ancien message renvoyé est refusé. Chaque appareil a sa propre clé, gardée hors des exports. « Dissocier » l'efface. Quand un appareil associé n'est plus à son adresse, l'ordinateur le cherche de lui-même sur ton réseau local, après une minute, puis de moins en moins souvent (jusqu'à une fois par heure).
- **Serveur local** : Blocus n'écoute que sur ton propre PC (127.0.0.1). Chaque lancement crée une clé de session, que le serveur ne donne qu'à la fenêtre de Blocus. Les liens vers internet s'ouvrent dans ton navigateur, jamais dans Blocus.
- **Mises à jour signées** : chaque release signe, avec une clé ed25519, la liste de ses fichiers et leur empreinte SHA-512.
  - La clé privée n'existe que dans les secrets de ce dépôt ; la clé publique est intégrée à l'app.
  - L'app vérifie la signature avant de télécharger (ou, sous macOS, avant de t'annoncer la version), puis l'empreinte du fichier reçu. Une liste ou un fichier modifié est refusé.
  - Cela protège contre un fichier remplacé sur GitHub ou en chemin, mais pas contre quelqu'un qui prendrait le contrôle du compte qui publie les releases.
- **Fichiers publiés** : leurs empreintes SHA-256 sont dans les notes de chaque release. Chaque release est construite et testée par GitHub Actions à partir du code de ce dépôt.
- **Bac à sable** : sur Ubuntu 23.10 et plus récent (et partout où les « user namespaces » sont coupés), celui de Chromium ne peut pas démarrer dans un AppImage. Blocus démarre alors sans lui ; sa fenêtre n'affiche que ses propres pages et tes fichiers de cours.
- **Signaler une faille** : passe par [Security → Report a vulnerability](https://github.com/Kirato77/blocus/security/advisories/new), pas par une issue publique.
