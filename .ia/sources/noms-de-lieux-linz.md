# Noms de lieux officiels (LINZ, New Zealand Gazetteer)

Récupéré en entier le 26/12/2026, en direct : `server/places.ts` s'en charge
([ADR 0011](../../docs/adr/0011-place-names.md)).

Sert à deux choses : choisir un lieu sans réseau, et donner une position aux événements qui n'ont qu'un nom de ville.

## Où
| Accès | Adresse | Remarque |
|---|---|---|
| **API, conseillée** | `https://services.arcgis.com/xdsHIIxuCWByZiCB/ArcGIS/rest/services/LINZ_NZ_Place_Names/FeatureServer/0/query` | Sans clé. JSON ou GeoJSON, 2 000 lignes par réponse. Dernière mise à jour vue : 19/10/2026 |
| Fichier complet | `https://gazetteer.linz.govt.nz/gaz.csv` | Une quarantaine de colonnes, sans clé |
| Fiche officielle | https://data.linz.govt.nz/layer/51681-nz-place-names-nzgb/ | Licence et date (04/12/2026) |

Licence : « Creative Commons Attribution 4.0 International », « You must attribute the creator in your own works ».
Citer Toitū Te Whenua Land Information New Zealand.

## Quoi prendre
54 747 noms en tout, surtout des rivières, collines et réserves. Garder `feat_type` parmi :

| Type | Nombre |
|---|---|
| City | 19 |
| Town | 164 |
| Suburb | 742 |
| Locality | 3 953 |
| Place | 346 |
| **Total** | **5 224** |

Taille estimée sur le téléphone : environ 60 Ko compressés (d'après les 669 lieux actuels, 7,8 Ko).

Le serveur prend aussi `Village` (24 : Franz Josef, National Park…) et `Island` (1 573 : Waiheke, Stewart…) : 6 821 noms.
La pagination par `resultOffset` marche, 2 000 lignes à la fois.

## Pièges
- **Positions arrondies au degré** dans `crd_latitude` et `crd_longitude` pour 334 noms, comme Manukau ou Wanganui : prendre
  la géométrie (`outSR=4326`), toujours précise. Dix petites îles n'en ont pas.
- **Types trompeurs** : Whitianga, Tākaka ou Clyde sont des « Locality », comme trois maisons au bord d'une route ; et
  l'ancien Oxford du Waikato est une « Town ».
- **Noms de régions** : Northland est aussi un quartier de Wellington, Marlborough un quartier d'Auckland.
- **Anciens noms** (`status` « Unofficial Replaced ») : utiles pour chercher, à ne pas afficher comme nom actuel.
- **Homonymes** : 17 noms en double rien que dans nos 669 lieux (Avondale, Belmont, Lincoln…), et Taupiri est aussi
  le nom de plusieurs collines. Trancher avec `territorial_authority` ou la région de la source ; sinon, ne pas placer.
- Les noms officiels ont leurs macrons (Wānaka, Taupō), nos 669 lieux presque jamais : 2 seulement. Prendre l'orthographe officielle.
- `name_id` est l'identifiant stable. L'orthographe et le statut peuvent changer.
- Ce sont des lieux, pas des salles : « Town Hall » n'y est pas. Position de la ville, donc `exact: false`.
