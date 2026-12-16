# À table — Mon carnet alimentaire

Carnet web statique (HTML, CSS, JavaScript natifs) pour consulter un programme alimentaire de quatre journées, cocher sa liste de courses et suivre le batch cooking.

- `dist/` : site publié (aucune compilation requise)
- **Deux profils**, au choix dans la barre du haut (choix mémorisé sur l'appareil, ou lien direct `/?profil=maxime`) :
  - `dist/data.json` : Elodie, programme « À table », généré par `prepare_data.py` ;
  - `dist/data-maxime.json` : Maxime, recomposition, généré par `prepare_data_maxime.py` (sources dans `maxime/`).
- **Menus de Maxime calculés selon ses aliments** : `dist/planner.js` recalcule les 4 journées types dans le navigateur à partir des aliments cochés dans « Mes courses » (catalogue et cibles dans `data-maxime.json`, clé `engine`), avec une répartition des féculents et des protéines équilibrée sur la semaine.
- **Séance le matin ou l'après-midi (Maxime)** : choix par journée de séance dans « Mes menus », mémorisé sur l'appareil ; `planner.js` réordonne les prises autour de la séance, à cibles du jour égales.
- **Protéine et glucides au choix, par repas** : au déjeuner et au dîner, dans « Mes menus », pour les deux profils. Les quantités sont recalculées sur la cible du repas, la liste de courses suit, et un avertissement s'affiche si la cible n'est pas atteignable. Choix mémorisés sur l'appareil (`atable-<profil>-repas-v1`).
- **Fruits, whey et créatine (Maxime)** : huit fruits à ajouter dans « Mes courses » (groupe « Autres fruits », non cochés au départ) et un choix de fruit dans chaque collation ; 2 prises de whey par jour au maximum ; créatine en 2 scoops de 22,5 g les jours de séance (un le matin, un avant la séance).
- **Application installable (PWA)** : `dist/manifest.webmanifest`, `dist/sw.js` (hors connexion, réseau d'abord) et `dist/icons/`.
- `dist/downloads/` : PDF A4 imprimables

Déploiement : Vercel, dossier de sortie `dist` (voir `vercel.json`).

Les valeurs nutritionnelles sont des estimations issues de références alimentaires (Ciqual 2025, étiquettes produits) et ne constituent pas un avis médical.
