# Design

Source : `dist/style.css` (jetons dans `:root`).

- **Couleurs** : fond crème `--bg`, cartes `--paper`, bandeaux `--band`, vert olive `--green`. Violet, terre cuite et vert désignent uniquement protéines, lipides et glucides. Terre cuite claire (`--warn-*`) pour les avertissements.
- **Sélection** : vert plein pour un choix de contenu (jour, horaire, petit déjeuner) ; vert pâle `--tint` pour la navigation et le profil.
- **Typographie** : Georgia pour le logo et les titres `h1`/`h2` ; police du système pour tout le reste, chiffres compris. 16 px pour les aliments et quantités, 14 à 15 px pour les précisions, 13 px minimum.
- **Mise en page** : mobile d'abord, navigation fixe en bas ; deux colonnes dès 700 px ; barre latérale dès 900 px.
- **Composants** : `.fold` (explication repliable, état conservé), `.notice.warn` (avertissement toujours visible), `.meal-picks` (choix protéine et glucides), `.segmented`, `.chip`, `.progress-panel` (reste visible dans les courses).
- **Mouvement** : 150 à 250 ms, uniquement pour un changement d'état.
