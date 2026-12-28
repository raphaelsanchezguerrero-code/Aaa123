# AEGIS-9 — Drone Defense

AEGIS-9 est un jeu de défense tactique en vue subjective, jouable dans un navigateur. Défends ta position contre des vagues de drones dans des zones de combat configurables.

## Démarrer

Ouvre `Aegis-9_Drone_Defense_FPS.html` dans un navigateur récent connecté à Internet. Three.js est chargé depuis un CDN ; aucune installation ni compilation n’est nécessaire. Clique sur **Déployer** pour commencer.

## Fonctionnalités

- Arène 3D et drones ennemis avec unités éclaireuses et lourdes
- Quatre environnements : base, ville, désert et zone industrielle
- Modes Survie, Mission (15 drones) et Entraînement
- Trois armes : fusil d’assaut, mitraillette et railgun
- Quatre finitions d’arme, météo, pluie, brouillard, orage et cycle jour/nuit
- Radar, armure, concentration au ralenti, dash, séries de points et records locaux
- Commandes tactiles avec joystick, visée par glissement et boutons d’action
- Effets sonores synthétisés dans le navigateur

## Commandes

| Action | PC | Écran tactile |
|---|---|---|
| Bouger | ZQSD ou flèches | Joystick gauche |
| Viser | Souris | Glisser sur l’arène |
| Viseur épaulé | Maintenir clic droit | Bouton Visée |
| Tirer | Clic gauche | Bouton Tir |
| Changer d’arme | Touches 1–3 | Bouton Arme |
| Recharger | R | Bouton Rech. |
| Concentration | Q | Maintenir Focus |
| Dash | E ou Espace | Bouton Dash |
| Pause | P ou Échap | Bouton pause |

## Structure du projet

```text
.
├── Aegis-9_Drone_Defense_FPS.html  # point d’entrée du jeu
├── src/
│   ├── game.js                     # scène 3D, gameplay, commandes et interface
│   └── styles.css                  # interface et adaptation mobile
├── PRESENTATION.md                 # présentation du projet
└── README.md
```

Les records sont enregistrés localement dans le navigateur. Les ressources Three.js sont chargées depuis `cdnjs.cloudflare.com`.