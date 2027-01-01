# Flows Maestro

Tous les flows pilotent **Cookez Dev** (`appId: com.v2.cookez.dev`), le build de debug local branché sur le backend local et la base de dev. Jamais `com.v2.cookez` : c'est l'APK preview, qui vise la prod.

- `common/` : sous-flows.
  - `launch` : état propre, permissions accordées, accueil. Utilisé par les flows `e2e/`, `ui-check/login` et `ui-check/signup`, qui déconnectent donc la session locale. Il efface aussi la langue posée par `--lang` : l'app reste en anglais.
  - `relaunch` : redémarre l'app sans effacer ses données (la session reste ouverte), remet le thème clair. Utilisé par les autres flows `ui-check/`, pour ne pas se reconnecter à chaque écran.
  - `login` : compte de test lu dans `MAESTRO_USERNAME` et `MAESTRO_PASSWORD`. Ne saisit rien si l'app est déjà connectée.
  - `search` : « egg » avec une quantité, jusqu'aux résultats.
  - `theme` : lien profond de dev `cookez-dev://dev/theme?name=<thème>`.
  - `capture` et `shoot` : une capture par thème.
- `ui-check/<écran>.yaml` : va jusqu'à un écran, le capture dans les cinq thèmes ou seulement dans `THEME` (`-e THEME=dark`), puis remet le thème clair. Écrans : `login`, `signup` (la modale d'inscription avec le refus d'un mot de passe trop court, sans requête), `kickoff`, `recap` (Recap après « egg », puis la modale nutritionnelle de cet ingrédient : `recap-nutrition`), `result`, `recipe`, `profile`, `dashboard`, `gallery`, `addRecipe` (le formulaire, puis la liste des unités ouverte : `addRecipe-unitSheet`), `recipe-comments` (le fil d'une recette, puis la feuille ouverte pour répondre et pour les options d'un commentaire : `recipe-comments-reply`, `recipe-comments-mention` (les comptes proposés après un `@`), `recipe-comments-menu` ; il ouvre la recette « Verify commented recipe », où le compte de test a reçu des réponses, ne publie rien et ne tourne pas en CI), `comment` (l'onglet Commentaires, puis l'autre tri avec un fil déplié, puis la feuille ouverte pour répondre : `comment-thread`, `comment-reply` ; il lui faut un commentaire du compte de test qui a reçu des réponses, ne publie rien et ne tourne pas en CI), `notifications` (l'accueil avec la pastille de l'onglet Profil, `notifications-dot`, puis la liste ; il lui faut une réponse, une mention et un commentaire sur sa recette, tous non lus, n'en lit aucun et ne tourne pas en CI), `settingsEmailTaken` (la modale « Informations personnelles » refusée par un 409 ; elle suppose que `test@mail.fr` appartient à un autre compte de la base de dev, et ne tourne pas en CI).
- `e2e/` : un flow par parcours utilisateur (`launch`, `login`, `search`, `profile`), rejoués par la CI E2E. Ils restent en lecture seule : pas de publication, de vote ni de suppression.
- `reference/` : captures de référence validées, comparées aux nouvelles captures.

Les sélecteurs sont des `testID` nommés `<écran>-<élément>` (`home-connect`, `kickoff-next`, `recipe-card`, `tabbar-Profile`…). Ce ne sont jamais des textes visibles, qui suivent la langue de l'appareil.

Pour remplacer le contenu d'un champ déjà rempli, tape sa fin, puis efface : `tapOn: { id: <champ>, point: 98%,50% }`, puis `eraseText: 100`. `eraseText` n'efface que ce qui précède le curseur, et un tap au centre le pose au milieu du texte. Le 2026-11-30, la fin de l'ancien email est restée collée au nouveau, qui était valide, et l'enregistrement a réussi sur la base de dev.

En local, avec le backend local sur la base de dev, Metro et le build de dev installé sur un émulateur (jamais le `.env`, qui vise la prod) :

```bash
MAESTRO_USERNAME=<compte de test> MAESTRO_PASSWORD=<mot de passe> maestro test [-e THEME=dark] .maestro/ui-check/kickoff.yaml
MAESTRO_USERNAME=<compte de test> MAESTRO_PASSWORD=<mot de passe> maestro test .maestro/e2e/search.yaml
```

Maestro enregistre le texte saisi, mot de passe compris, dans `commands.json` et ses logs : ne publiez jamais ces artefacts. `--test-output-dir` choisit où vont les captures.

En CI, `.github/workflows/e2e-android.yml` rejoue `e2e/` puis `ui-check/` (script `.github/scripts/e2e-run.sh`) sur une base remplie par le seed du backend, et publie seulement les captures et les rapports JUnit.
