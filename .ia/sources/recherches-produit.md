# Recherches produit (spécification, section 13)

Faites le 26/12/2026. Ce sont des recommandations (➜), pas des décisions. « Essayé » : mesuré ici. « Lu » : vu sur le site cité,
par un outil qui résume. Les essais utilisent des données inventées ou privées, qui restent hors du dépôt.

## 1. Présenter une semaine d'événements
**➜ Trier par intérêt, afficher chaque événement une seule fois avec son jour en gros, et offrir « Jour » en un geste.**

Ce qui existe :
- Eventbrite (lu, page de Christchurch) : raccourcis Today, Tomorrow, This weekend, This week, Next week, This month, Next month ;
  des groupes par thème, pas par jour ; une seule carte pour plusieurs séances, « Sun, 3 Jan, 10:00 am + 3 more ».
- Eventfinda (lu, page nationale, copie ancienne) : « Today 10:30am – more dates » ; festivals et tournées dans un bloc à part.
- Offices de tourisme (lu, Christchurch, Wellington) : à peu près par date de début, une ligne par festival, avec ses deux dates.
- Trumba (lu) sort les événements au long cours de la liste pour « keep them from cluttering up the main calendar ».
- Meetup : page refusée aux robots, pas étudiée.

| Option | Pour | Contre |
|---|---|---|
| **A. Une liste par intérêt, jour en gros** | montre l'important d'abord, comme décidé | l'ordre des jours se lit moins bien |
| B. Un bloc par jour | familier, bon pour une journée | un festival de 4 jours revient 4 fois, l'important se noie |
| C. Une grille jours × types | vue d'ensemble | illisible à 360 px ; c'est le rôle de la vue espace-temps |

Règles :
- Deux blocs : « Du lundi 8 au dimanche 14 », puis « Toujours là ».
- Festival : une ligne, « jeu 11 → dim 14 ». Expo de deux mois : « tous les jours », et moins rare.
- Séances répétées : une ligne, la prochaine date dans la plage, puis « + 3 dates ».
- Filtres en un geste : aujourd'hui, demain, ce week-end, cette semaine, plus les types.

## 2. Estimer l'intérêt
**➜ Additionner des points au lieu de multiplier.** La spécification proposait un produit ; l'addition se comprend mieux et répond mieux à l'araignée.

| Ce qui compte | Points |
|---|---|
| Niveau du tag sur l'araignée (le plus haut s'il y en a plusieurs ; 3 si le tag n'y est pas) | 1 à 5 |
| Rareté : seulement ces dates / certains jours ou plus de 14 jours / toujours là | +2 / +1 / 0 |
| Distance divisée par le rayon choisi | 0 à −1 |
| Intérêt noté à la main, de 1 à 5 (moitié moins s'il est estimé) | −0,5 à +0,5 |
| Ressemble à un favori (même tag principal) | +0,5 |
| Annoncé par trois sources ou plus | +0,5 |

La fiche dit pourquoi avec les mêmes mots : « Festival 5/5, seulement ces dates, 4 km ».

Essayé autour de Rotorua (30 km, 9 randos réelles, 1 course, 4 fiches inventées ; les deux derniers bonus n'ont pas été essayés).
Produit = niveau × rareté (4, 2 ou 1) × distance (de 1 au centre à 0,5 au bord) :

| Réglage | Addition | Produit |
|---|---|---|
| Tout à 3 | la course 1re, première rando 6e | pareil |
| Randos à 5 | la course 1re, première rando 2e | première rando 5e seulement |
| Randos à 5, courses à 1 | première rando 1re | première rando 4e |

Avec le produit, monter les randos au maximum ne les fait pas passer devant un marché laissé à 3. Autre option, un modèle qui
apprend des favoris : écarté, il faut beaucoup d'exemples et on ne peut pas l'expliquer. Une
[étude](https://ar5iv.arxiv.org/html/1407.0153) (lue) va dans le sens d'un mélange thème, distance et note, et prévient que les gens
estiment mal le poids de chaque critère : garder des poids fixes, ne régler que l'araignée.

## 3. L'araignée au doigt
**➜ La dessiner nous-mêmes en SVG, avec un onglet « Crans » qui règle la même chose.**

| Option | Pour | Contre |
|---|---|---|
| **A. SVG maison** | secteur entier sensible, noms touchables, aucune dépendance | une centaine de lignes à tenir |
| B. Chart.js et chartjs-plugin-dragdata | radar et tactile prévus (lu, version 2.3.1, MIT) | il faut attraper le point ; pas de clavier mentionné ; deux dépendances |
| C. Crans seuls | le plus sûr | perd la forme, que le mainteneur veut |

Les roues de vie trouvées en ligne se règlent hors du dessin : boutons de 1 à 10 (amCharts), « − » et « + » (goalsandprogress.com).

Essayé dans Chromium, écran tactile simulé, 10 tags, 50 réglages × 4 directions d'écart :

| Écart du doigt | Bon niveau, 360 px | Bon niveau, 390 px | Aucun autre tag touché |
|---|---|---|---|
| 0 px | 200/200 | 200/200 | 200/200 |
| 8 px | 200/200 | 200/200 | 200/200 |
| 12 px | 131/200 | 164/200 | 182/200 |

Aucun nom ne se chevauche ni ne sort de l'écran, à 360 comme à 390 px.

À reprendre dans l'app :
- Le tag est choisi quand le doigt se pose, puis ne change plus : glisser ne règle que le niveau. Corriger se fait donc sans viser.
- Le niveau 1 est à 28 px du centre, pas au centre, sinon les tags s'y confondent.
- Le geste se juge à sa position, pas à l'élément touché : sinon le bord du niveau 5 coupe le nom voisin.
- La zone tactile est un élément fixe, hors du SVG redessiné : sinon le glissement s'interrompt et la page défile.
- Près du centre, les cibles font moins de 24 px : c'est l'onglet « Crans » qui respecte
  [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Toucher sans glisser suffit partout
  ([WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements)). Les flèches du clavier marchent sur les noms.

## 4. Trouver un lieu sans réseau
**➜ La liste officielle LINZ, réduite à 5 224 lieux habités, et MiniSearch pour chercher.** Détails et pièges : [noms-de-lieux-linz.md](noms-de-lieux-linz.md).

Essayé : 34 recherches mal tapées (« wanka », « rotoura », « queenstwon »…) dans nos 652 noms, plus un.

| Recherche | Bon lieu en 1er | Dans les 5 premiers |
|---|---|---|
| **MiniSearch 7.3** (MIT) | 29 | **34** |
| Code maison, 40 lignes | 30 | 33 |
| Fuse.js 7.5 (Apache-2.0) | 28 | 34 |
| uFuzzy 1.0 (MIT) | 25 | 28 |

« wanaka » et « wanka » trouvent Wānaka. MiniSearch pèse 6,1 Ko compressés, est mis à jour (décembre 2026), et servira aussi à chercher
une opportunité par son nom. Réglage essayé : `prefix: true`, `fuzzy: 0.25`, accents retirés avant l'index et la recherche.
Mettre villes et bourgs avant les quartiers et localités. À revérifier avec les 5 224 noms : plus de noms, plus de voisins.

**Pour les agendas sans coordonnées, chercher le nom exact, jamais approché** (accents et majuscules ignorés), dans la région de
la source. Une position devinée est pire qu'une fiche refusée. Résultat : `exact: false`.

## 5. Fusionner les doublons
**➜ Trois réponses : même événement, peut-être, différent. On ne fusionne que « même événement ».** « Peut-être » garde deux fiches, reliées par « peut-être le même que… ».

Dans l'ordre :
1. Même lien officiel ou même identifiant Eventfinda : même événement. Deux éléments d'une même source : jamais fusionnés.
2. Dates sans jour commun, heures écartées de plus de 1 h 30, ou lieux trop loin (2 km si les deux positions sont exactes, 25 km sinon) : différent.
3. Comparer les noms sans accents, année, ville ni mots vides (« festival », « market »… comptent peu).
   Sans mot fort en commun (« Summer Market », « Summer Night Market ») : peut-être si noms et dates sont identiques, sinon différent.
   **Même événement** s'ils partagent au moins un mot fort, que l'un contient l'autre, qu'il ne reste aucun mot fort, que les plages se recouvrent à 60 % au moins et que
   deux positions exactes sont à moins de 300 m.
4. Noms en partie semblables : peut-être. Sinon : différent.

Essayé sur 58 paires écrites à la main d'après de vraies annonces. Les étapes 2 à 4 seulement. La règle a été réglée sur les 34 premières, puis vérifiée sur 24 autres :

| | Fusionnées | Peut-être | Séparées |
|---|---|---|---|
| 30 vrais doublons | 20 | 8 | 2 |
| 28 événements différents | **0** | 19 | 9 |

Les deux doublons manqués ont des noms différents (« A&P Show » et « Agricultural & Pastoral », ou deux noms de lieu) : une courte
liste de synonymes suffit pour le premier. La colonne « peut-être » est large : 10 doublons sur 30
montreraient encore deux fiches, alors que le critère 14 de la première version en veut une seule. À resserrer avec les vraies données ;
l'étape 1 (même lien, même identifiant), pas essayée, devrait en rattraper une partie.

Fiche fusionnée : tous les liens gardés ; le site officiel l'emporte en cas de désaccord, sinon la source la plus précise ; un champ
inconnu est rempli par l'autre source. La fusion se calcule après chaque récupération et ne réécrit pas les données des sources, donc
elle se corrige. L'identifiant du groupe doit rester stable pour garder les favoris.

Autres options : un score unique avec un seuil (un [brevet sur les réseaux sociaux](https://patents.justia.com/patent/10713320), lu, cite 0,9 et compare
titre, heure, distance et description), qui demande des exemples pour être réglé ; ou ne jamais fusionner, contraire à la spécification.
