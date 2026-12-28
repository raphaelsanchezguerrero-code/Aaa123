# AEGIS-9 — Drone Defense

## Pitch

**AEGIS-9** est un jeu de défense en vue subjective. Seul face à un essaim de drones, le joueur doit protéger sa position, gérer ses munitions et survivre à des vagues de plus en plus dangereuses.

## Boucle de jeu

Le joueur choisit une zone, une météo, un mode et une arme, puis affronte des drones éclaireurs et des unités lourdes. Les éliminations rapportent des points et alimentent les séries ; la concentration ralentit brièvement le combat et le dash permet d’esquiver. En Survie, les vagues s’enchaînent. La Mission demande d’abattre 15 drones, tandis que l’Entraînement permet de tester l’arsenal sans perdre d’armure.

## Contenu

- **Zones :** base militaire, ville abandonnée, désert aride et complexe industriel.
- **Arsenal :** MK-18, VX-9 Vector et M-82 Railgun, avec quatre finitions visuelles.
- **Conditions :** ciel clair, pluie, brouillard ou orage, avec cycle jour/nuit optionnel.
- **Interface tactique :** radar, viseur épaulé, état de l’armure, jauge de concentration, score, combo et records conservés sur l’appareil.
- **Accessibilité :** clavier et souris sur ordinateur, commandes tactiles sur mobile.

## Direction artistique

Une interface inspirée des consoles militaires, avec des panneaux sombres, des repères cyan et ambre, un radar circulaire et des effets lumineux dans l’arène.

## Technologies et lancement

Le projet utilise HTML, CSS, JavaScript et Three.js. Il ne nécessite ni installation ni compilation : ouvrir `Aegis-9_Drone_Defense_FPS.html` dans un navigateur récent connecté à Internet.

Le point d’entrée charge les styles depuis `src/styles.css` et le moteur de jeu depuis `src/game.js`. Les modèles, l’environnement et les sons sont générés côté client.
