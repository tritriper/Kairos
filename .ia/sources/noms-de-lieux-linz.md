# Noms de lieux officiels (LINZ, New Zealand Gazetteer)

Lu le 26/12/2026 par un outil qui résume les pages : adresses, nombres et colonnes confirmés par une vraie réponse,
fichier complet pas encore téléchargé (réseau de la session). À retester depuis le serveur.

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

Requête : `where=feat_type IN ('City','Town','Suburb','Locality','Place')`, `returnGeometry=false`, `orderByFields=name_id`,
`resultOffset` par pas de 2 000 (3 appels), `outFields=name_id,name,status,feat_type,crd_latitude,crd_longitude,territorial_authority`.
La pagination n'a pas été testée.

## Pièges
- **Positions arrondies au degré** sur certains noms, comme Manukau (-36) ou Wanganui (-39) : écarter toute latitude ou longitude entière.
- **Anciens noms** (`status` « Unofficial Replaced ») : utiles pour chercher, à ne pas afficher comme nom actuel.
- **Homonymes** : 17 noms en double rien que dans nos 669 lieux (Avondale, Belmont, Lincoln…), et Taupiri est aussi
  le nom de plusieurs collines. Trancher avec `territorial_authority` ou la région de la source ; sinon, ne pas placer.
- Les noms officiels ont leurs macrons (Wānaka, Taupō), nos 669 lieux presque jamais : 2 seulement. Prendre l'orthographe officielle.
- `name_id` est l'identifiant stable. L'orthographe et le statut peuvent changer.
- Ce sont des lieux, pas des salles : « Town Hall » n'y est pas. Position de la ville, donc `exact: false`.
