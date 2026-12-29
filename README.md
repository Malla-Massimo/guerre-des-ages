# Guerre des âges

Stratégie en 3D de 1 à 8 joueurs, dans l'esprit d'Age of War : lève une armée, tiens les mines d'or, blinde ta base, allie-toi en secret et trahis au bon moment. Dix âges, de la préhistoire à l'ultra-futur. La dernière base debout gagne.

Le jeu est prêt pour [le Hub](https://github.com/KevinJordil/hub).

## Le mettre sur le Hub

L'admin du Hub ouvre « Admin », « Gérer les jeux », colle l'adresse de ce dépôt et clique sur « Ajouter ce jeu ». Si le dépôt est privé, le compte GitHub du serveur doit y avoir accès.

En arrivant dans le jeu, l'hôte choisit le nombre de bases (les bots complètent) et le niveau des bots, puis il lance la partie.

## Développer

Node 22 ou plus, rien à compiler.

```sh
npm install
npm test
PORT=3000 npm start      # http://localhost:3000 : le jeu seul, contre des bots
```

À plusieurs, depuis le dossier du Hub : `npm run essayer -- ../guerre-des-ages http://localhost:3000`

## Comment c'est fait

| Fichier | Rôle |
| --- | --- |
| `serveur.js` | Sert les fichiers et les connexions, une partie par table du Hub |
| `partie.js` | Une partie : places, retardataires, reconnexions, bots de remplacement, alliances secrètes, classement |
| `public/sim.js`, `public/map.js` | Les règles et la carte, partagées par le serveur et l'affichage |
| `public/hub-session.js` | Le lien entre la page du jeu et le serveur, quand on joue dans le Hub |
| `public/` (le reste) | L'affichage 3D, l'interface et les modèles |
| `hub/` | La fiche et l'image de la borne |

La simulation tourne sur le serveur. Après une coupure, un bot joue à la place du joueur jusqu'à son retour. Si tout le monde part, la partie se met en pause pendant 15 minutes.

Le serveur ne croit rien de ce qu'envoie un navigateur. Tout le monde voit l'identifiant des autres : pour retrouver sa base, il faut aussi la clé secrète que la page a tirée au sort en entrant. Chacun ne reçoit que son propre or, sa file et ses ordres. Les connexions et les parties sont limitées, en tout et par adresse (en haut de `serveur.js`).

Polices Lilita One et Nunito, licence OFL (dans `public/polices/`). Three.js, licence MIT.
