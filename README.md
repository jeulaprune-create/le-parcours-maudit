# Laprune88 : Le parcours maudit

Version 1.0.1 (inchangée tant que le projet n’est pas publié).
Numérotation Major.Minor.Bugfix. DA et règles du jeu : DA_ET_JEU.md.

## Essai sur votre ordinateur (Node 18 ou plus)
    npm install
    INIT_KEY=test123 npm start            # macOS / Linux
    $env:INIT_KEY="test123"; npm start    # Windows PowerShell

Page de test : http://localhost:3000
Faux appel : http://localhost:3000/init?id=111&name=Joueur1&key=test123

## Mise en ligne sur Render
1. Déposer ces fichiers sur GitHub.
2. Render : New > Web Service, choisir le dépôt.
3. Build Command : `npm install` ; Start Command : `npm start`
4. Ajouter la variable `INIT_KEY` (longue, lettres et chiffres seulement).

## Commande WizeBot `!init` (à valider)
    $urlcall(https://VOTRE-API.onrender.com/init?id=$(user_id)&name=$(nick)&key=VOTRE_CLE)

Vérifier que `$(nick)` donne bien le pseudo et que la réponse de l'API s'affiche dans le chat.

## Limites du prototype
- La liste s'efface à chaque redémarrage.
- La page de test est publique (pseudos et identifiants visibles).
- La clé passe dans l'adresse : ne pas la montrer à l'écran, et la changer après les essais.
