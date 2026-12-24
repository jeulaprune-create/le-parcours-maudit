## Mise à jour — 30 missions (21 novembre 2026)

Le catalogue contient **30 missions**. Chaque viewer reçoit **8 missions uniques aléatoires**, voit seulement sa mission active, et dispose de **120 secondes** pour cliquer après validation du modérateur.

Missions supprimées : contrat terminé avec survivant, télévision, alarme voiture, micro parabolique, jouet déplacé, photo de l’os, objet maudit découvert.

Missions modifiées : **3 photos uniques sont prises** ; **Le fantôme chante/pleure pendant un événement paranormal**.

**Attention :** les parcours déjà enregistrés avec les anciens IDs peuvent contenir des missions supprimées. Démarrer une **nouvelle partie** après la mise à jour avant d’inscrire les viewers. Les tests de connexion Twitch, permissions et déploiement restent nécessaires.

---

# 🦇 Le Parcours Maudit de Gotham

Application Flask en français pour Twitch et Phasmophobia : 8 missions aléatoires par viewer, seule la mission actuelle visible, panneau privé des modérateurs, validation des événements par les modos et confirmation par chaque viewer sous 2 minutes, plusieurs enquêtes, gagnant automatique.

## Installation locale (Windows / Mac / Linux)

1. Installer Python 3.11 ou plus récent.
2. Ouvrir un terminal dans ce dossier et exécuter `python -m pip install -r requirements.txt`.
3. Copier `.env.example` en `.env`.
4. Sur https://dev.twitch.tv/console/apps, créer une application **Confidential** et ajouter `http://localhost:5000/callback` comme URL de redirection OAuth. Copier le Client ID et le Client Secret dans `.env`.
5. Dans `.env`, configurer une clé `FLASK_SECRET_KEY` longue et aléatoire, le pseudo de la chaîne, et les pseudos des modérateurs autorisés (`MODERATOR_LOGINS`, séparés par des virgules).
6. Démarrer avec `python app.py` puis ouvrir `http://localhost:5000`.
7. Se connecter avec Twitch sur le compte de la chaîne ou d'un modérateur, ouvrir `/mod`, puis démarrer la partie lorsque les inscriptions sont terminées.

## Commandes du chat (optionnelles)

Le bot IRC est facultatif. Pour l'activer, utiliser un compte bot Twitch, obtenir **son** jeton OAuth disposant des scopes `chat:read` et `chat:edit`, configurer `BOT_LOGIN`, `BOT_OAUTH_TOKEN`, `PUBLIC_BASE_URL` et `ENABLE_CHAT_BOT=true` dans `.env`, puis redémarrer l'application. Le jeton de bot ne doit jamais être partagé. Les commandes sont `!nid`, `!parcours` et `!carte`. `!nid` inscrit le compte Twitch du viewer (via son identifiant dans les tags IRC). Les commandes de chat ne sont pas nécessaires si le viewer s'inscrit via le site.

## Important pour une vraie diffusion

- `localhost` est visible seulement sur ton PC. Pour les viewers, héberger sur un serveur accessible en HTTPS, configurer `PUBLIC_BASE_URL` et `TWITCH_REDIRECT_URI` sur le domaine HTTPS, et enregistrer cette URI dans la console Twitch.
- Pour un hébergement permanent, préférer un serveur avec stockage persistant (SQLite ici) et exécuter **un seul processus serveur**. Ne pas utiliser plusieurs workers avec SQLite et le bot embarqué sans adapter l'architecture.
- L'accès modérateur utilise une liste de pseudos Twitch autorisés dans `.env` et une authentification OAuth. Ce n'est pas une synchronisation automatique des rôles Twitch : mettre à jour la liste si l'équipe change.
- La connexion Twitch utilise OAuth avec code et protection `state`; elle ne demande aucun scope pour la simple identification. Les secrets et tokens ne doivent pas être commités dans Git.
- Les données des parties sont conservées dans `game.db`. Sauvegarder ce fichier pour conserver les parties.
- Les commandes chat reposent sur l'IRC Twitch ; pour un déploiement de production avancé, préférer EventSub et l'API officielle, avec gestion des limites et reconnexions.
- La première version n'a pas de panneau de modification des événements ni de notifications push : le site rafraîchit l'affichage toutes les 4 à 5 secondes.
- Le bouton « Nouvelle partie » archive la précédente en base et ouvre de nouvelles inscriptions. Le bouton « Annuler » annule le dernier événement validé (même si la victoire avait été déclenchée).
- Les événements sont déclarés par un modo. L'application ne lit pas automatiquement l'état de Phasmophobia.

## Confidentialité des missions

L'API `/api/me` ne retourne que la mission en cours du viewer connecté. Le panneau `/mod` et ses API sont protégés par la connexion Twitch et la liste de modérateurs. La base SQLite reste privée sur le serveur.

## Nouvelle règle : validation en deux étapes (120 secondes)

1. Le modo clique sur un événement pendant la partie en cours. L’application enregistre les joueurs dont **la mission active à cet instant** correspond à cet événement.
2. Une fenêtre de **120 secondes** s’ouvre pour ces joueurs uniquement. Ils voient « Valider ma mission » sur leur carte et doivent cliquer eux-mêmes.
3. Après expiration, la case ne peut plus être réclamée. Il faudra qu’un modo valide une nouvelle occurrence de cet événement.
4. Un événement ancien ne peut pas valider une mission qui est devenue active plus tard. Chaque validation ne peut être réclamée qu’une fois par joueur.
5. « Annuler » retire la dernière validation et annule les progressions réclamées grâce à cette validation. En pause, les nouvelles réclamations sont bloquées ; le délai de 120 secondes continue toutefois de s’écouler.
6. Le premier joueur qui réclame sa huitième mission termine la partie. En cas de requêtes réellement simultanées, l’ordre de traitement du serveur détermine le gagnant.

Les API nouvelles sont `POST /api/claim` et le champ `claim` de `GET /api/me`. La migration SQLite ajoute les colonnes d’expiration/éligibilité à `events` et crée `claims`.


## Déploiement Render (version Gotham)

1. Créer un Web Service Python lié au dépôt privé GitHub.
2. Root directory : laisser vide si ces fichiers sont à la racine du dépôt.
3. Build command : `pip install -r requirements.txt gunicorn`.
4. Start command : `gunicorn --bind 0.0.0.0:$PORT --workers 1 app:app`.
5. Pour SQLite, choisir une offre Render avec disque persistant, monter `/var/data`, et définir `DB_PATH=/var/data/game.db`.
6. Dans Environment, définir les variables de `.env.example` avec les vraies valeurs, sans publier les secrets. `ENABLE_CHAT_BOT=false` pour commencer.
7. Configurer l’application Twitch Confidential avec l’URL de redirection exacte `https://VOTRE-SITE.onrender.com/callback`.
8. Tester les droits modérateurs et la validation de 120 secondes avant ouverture publique.

**Attention :** version prototype à tester et sécuriser avant un live public. Le bot de chat est optionnel et n’est pas lancé par Gunicorn.


## Banque de missions (mise à jour)

La banque contient désormais **27 événements** dans `EVENTS` (fichier `app.py`).
Chaque nouveau viewer reçoit **8 missions distinctes** tirées au hasard ;
les autres restent hors de son parcours. Seule sa mission actuelle est
transmise par l’API viewer. La validation par le modérateur ouvre un délai
de **120 secondes** pour que le viewer clique lui-même.

**Attention à l'équilibrage :** les missions liées à des preuves (Spirit Box,
EMF 5, D.O.T.S., orbes, UV, écriture, températures) ne sont pas possibles
avec toutes les entités et tous les réglages de difficulté. Pour une
compétition équitable, privilégier une sélection de missions accessibles
pendant chaque partie, ou ajouter plus tard un mécanisme de remplacement
des missions impossibles.


## Banque de missions — 37 événements

La banque comporte **37 événements distincts**. Chaque viewer reçoit toujours **8 missions aléatoires sans doublon**, avec une seule mission visible à la fois. Le modérateur autorise un événement, puis le viewer doit confirmer sa mission dans les **120 secondes**.

### Dix événements ajoutés

- Entité correctement identifiée en fin de contrat (`ghost_correct`)
- Tous les objectifs secondaires terminés (`all_objectives`)
- Os découvert (`bone_found`)
- Photo de l’os prise (`bone_photo`)
- Objet maudit découvert (`cursed_found`)
- Objet maudit utilisé (`cursed_used`)
- Photo du fantôme prise (`ghost_photo`)
- Encens utilisé pendant une chasse (`incense_hunt`)
- Joueur survivant à une chasse (`hunt_survived`)
- Tous les joueurs éliminés (`team_wipe`)

La mission **« Un joueur meurt »** (`death`) était déjà présente dans les 27 événements et a été conservée sans doublon.

**Arbitrage :** l'identification correcte n'est validée qu'après affichage du résultat de fin de contrat. Les missions liées à un objet maudit, un os, une photo ou une élimination complète peuvent ne pas être réalisables pendant certaines enquêtes. Les modérateurs devront convenir d'une règle de remplacement pour les missions impossibles.
