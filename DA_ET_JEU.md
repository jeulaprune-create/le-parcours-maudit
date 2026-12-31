# Laprune88 : Le parcours maudit

DA et points connus du jeu. Site : **Laprune88**. Jeu : **Le parcours maudit**.

**Version : V1.0.1** (inchangée tant que le projet n’est pas publié)
Numérotation : Major.Minor.Bugfix
Source : code Python d’origine, remplacé dans la 1.0.1 (les règles ci-dessous restent à recoder).

## Direction artistique

### Univers
- Nom du site : **Laprune88**. Nom du jeu : **Le parcours maudit**.
- Chaîne : Laprune88. Jeu associé : Phasmophobia.
- Ambiance : Gotham, nocturne, paranormal.
- Emblème : 🦇 (🛡️🦇 pour la modération)
- Pied de page : « 🦇 Gotham City · Laprune88 »
- Les joueurs sont appelés les **Nidouilles** (classement et commande `!nid`).

### Ton
Français, tutoiement pour les viewers, messages courts avec emojis.
Vocabulaire : enquête, mission, parcours, « Centre de contrôle de Gotham ».

### Couleurs (thème sombre)
| Usage | Couleur |
|---|---|
| Fond | `#10151e`, halo radial `#263448` |
| Texte / texte discret | `#f1f4f9` / `#aebccc` |
| Titre principal | `#f5cc55` |
| Sous-titres et liens | `#f3d677` |
| Bouton principal | `#f5c84b`, survol `#f3d677` |
| Bouton secondaire / danger | `#a7b8cb` / `#db9b9b` |
| Panneaux / bordures | `#1b2635` / `#596575` |
| Mission et statut | `#28374a` |
| Étape réussie | `#3f725a` |

### Forme
- Police système (`system-ui`).
- Panneaux arrondis (20 px), boutons (12 px), ombre légère.
- En-tête centré. Largeur : 750 px (joueur), 1100 px (modération).
- Parcours affiché en 8 cases : ✓ réussie, 🦇 actuelle, 🔒 secrète.
- Statuts : 🟣 inscriptions, 👻 en cours, ⏸️ pause, 🏆 terminée.

## Règles connues

### Déroulement
1. Inscriptions ouvertes, par le site (connexion Twitch) ou `!nid`.
2. Chaque viewer reçoit **8 missions distinctes** tirées au hasard parmi **30**.
3. Il ne voit que sa mission actuelle. Les modérateurs voient tous les parcours.
4. Un modérateur démarre la partie. Les inscriptions se ferment.
5. Quand un événement se produit, un modérateur le valide.
6. Les viewers dont c’est la mission active ont **120 secondes** pour cliquer « Valider ma mission ».
7. Le premier qui réclame sa 8e mission gagne et la partie se termine.

### Précisions
- L’éligibilité est figée au moment de la validation.
- Une validation ne peut être réclamée qu’une fois par joueur.
- Délai dépassé : il faut une nouvelle validation de l’événement.
- En pause, personne ne peut réclamer, mais le délai continue de s’écouler.
- « Annuler » retire la dernière validation et les progrès qui en découlent.
- « Enquête suivante » augmente le numéro d’enquête ; les parcours sont conservés.
- « Nouvelle partie » archive la précédente ; il faut se réinscrire.

### Commandes du chat (version d’origine)
- `!nid` : s’inscrire.
- `!parcours` et `!carte` : recevoir le lien vers sa mission.

### Les 30 missions
1. 🏃 Une chasse commence
2. 👻 Événement paranormal
3. 🚪 Porte manipulée par le fantôme
4. 💡 Lumière éteinte par le fantôme
5. 🧂 Le fantôme marche dans le sel
6. ✝️ Un crucifix bloque une chasse
7. 🎯 Objectif secondaire validé
8. 🪑 Objet déplacé par le fantôme
9. 🔊 Son paranormal entendu
10. 📸 3 photos uniques sont prises
11. 💀 Un joueur meurt
12. 📻 Une réponse à la Spirit Box est obtenue
13. 📖 Une écriture apparaît dans le livre
14. 🌡️ Des températures glaciales sont constatées
15. 🟢 Une silhouette apparaît dans le D.O.T.S.
16. 🔦 Une empreinte UV est observée
17. 📟 Un EMF niveau 5 est relevé
18. 🔮 Un orbe fantomatique est observé
19. 🕯️ Le fantôme éteint une flamme
20. ⚡ Le fantôme coupe le disjoncteur
21. 🎵 Le fantôme chante/pleure pendant un événement paranormal
22. 🫥 Le fantôme se manifeste visuellement
23. 🏆 L’entité est correctement identifiée en fin de contrat
24. ✅ Tous les objectifs secondaires sont terminés
25. 🦴 Un os est découvert dans le lieu hanté
26. 🃏 Un objet maudit est utilisé
27. 📸 Une photo du fantôme est prise
28. 🌫️ Un encens est utilisé pendant une chasse
29. 🛡️ Un joueur survit à une chasse
30. ☠️ Tous les joueurs de l’enquête sont éliminés

## Points à décider
- Commande d’inscription : `!nid` (version d’origine) ou `!init` (prototype actuel).
- Règle de remplacement pour les missions impossibles pendant une enquête (preuves selon l’entité, objet maudit, os, élimination complète).
- L’ancien README annonçait 27 puis 37 missions à certains endroits ; le code en contenait 30.
