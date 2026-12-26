# Sources de données

Où aller chercher quoi. Relevé le 25/12/2026, à reprendre de zéro : une seule source est branchée (N2, campings), et les avis sur les droits ne sont pas des décisions.

## Comment lire
**Accès** : API (interrogeable) · Fichier (à télécharger) · Site (à relever à la main ou à demander) · Lien (l'app ouvre juste la page).
**Hors ligne** : a-t-on le droit de garder la donnée sur le téléphone ? Oui · À demander · Non · ? (conditions pas lues).
**État** : ✅ vu sur la source officielle · 🟡 partiel, ou vu chez un tiers · ❓ pas vérifié.
Les conditions ont été lues via un outil qui résume les pages : relire l'original avant de brancher une source.

## À brancher en premier (proposé)
1. **Événements locaux** : Eventfinda (E1) et agendas régionaux (section 7). Demander la clé Eventfinda tôt, avec la question du stockage : c'est le seul délai qui ne dépend pas de nous.
2. **DOC open data (N2)** : licence ouverte, cœur du voyage.
3. **OpenStreetMap (D1)** : un seul fichier pour auberges, campings, douches, commerces.

Météo (C1 à C3) : pas dans la première version.

## 1. Conditions du moment
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| C1 | Open-Meteo, open-meteo.com | Prévisions météo par point | API sans clé, moins de 10 000 appels/jour, non commercial | Oui, CC BY 4.0 | Heures | ✅ |
| C2 | MetService stations, data.metservice.com/weather-station-api | Observations ; environ 50 stations dans l'offre gratuite | API en bêta, sur candidature | Oui, cache local | 3 h annoncées | 🟡 ne pas en dépendre |
| C3 | MetService Point Forecast, data.metservice.com/products | Prévisions officielles | API ; offre gratuite de test (50 000 unités/mois), puis dès 30 USD/mois | Oui, cache local | Heures | ✅ |
| C4 | LINZ marées, linz.govt.nz/node/10906 | Heures et hauteurs de marée | Fichiers CSV 2027 par lieu | ? | Annuel | ✅ |
| C5 | NZTA Traffic and Travel, nzta.govt.nz | Fermetures et incidents, routes nationales | API ; l'accueil dit « sans compte », les conditions parlent d'inscription | Non, sauf accord écrit : en ligne seulement | Minutes | 🟡 |
| C6 | GeoNet, api.geonet.org.nz | Séismes, niveaux d'alerte des volcans | API GeoJSON | Oui, CC BY 3.0 NZ (vu chez un tiers) | Minutes | ✅ |
| C7 | LAWA, lawa.org.nz | Qualité de l'eau, environ 850 sites | Site pour l'état actuel ; fichier pour l'historique seulement | À demander (info@lawa.org.nz) | Semaine | ✅ |
| C8 | Lever et coucher du soleil | Heures de jour | Calcul local | Oui | — | ✅ |
| C9 | NOAA SWPC, services.swpc.noaa.gov/json | Activité géomagnétique, aurores | Fichiers JSON | ? | Minutes | ❓ |
| C10 | Aurora Alert Otago, auroraalert.otago.ac.nz/aurora | Aurores vues de NZ | Site | ? | Heures | ❓ |
| C11 | MBIE, suivi des carburants, mbie.govt.nz | Prix moyens, pas par station | Site ou fichier | ? | Semaine | ❓ |

## 2. Nature et randos
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| N1 | DOC API, doc.govt.nz | Sentiers, huttes, campings ; alertes pas mentionnées | API sur demande de clé | ? | Jours | ✅ |
| N2 | DOC open data, doc-deptconservation.opendata.arcgis.com. **Branché : campings**, couche `DOC_Campsites` (services1.arcgis.com, GeoJSON, sans clé, 2 000 par page) | Mêmes objets, tracés, zones | Fichier (GPX, KML, GeoJSON…) ou API ; certaines adresses changent en 2026 | Oui, CC BY, mention « Crown Copyright: Department of Conservation Te Papa Atawhai » | Jours | ✅ |
| N3 | Nos 705 randos | Distances, D+, tracés | Déjà là | Oui | Fixe | ✅ |
| N4 | Herenga ā Nuku, walkingaccess.govt.nz/gis-data | Te Araroa, accès publics, pistes cyclables | Fichier ou API | ? | Rare | 🟡 |
| N5 | DOC alertes, doc.govt.nz/parks-and-recreation/know-before-you-go/alerts | Fermetures et dangers | Site | ? | Jour | ❓ |
| N6 | Plan My Walk (Mountain Safety Council) | Plus de 1 000 sentiers, alertes, météo | App gratuite, API pas trouvée : Lien | — | Jour | 🟡 |
| N7 | Sources chaudes : newswire.co.nz/data/hot-springs-nz (38 sites), hotspringsguides.com, OpenStreetMap | Lieux, prix, accès | Site ; OSM en fichier | OSM oui, sites à demander | Rare | 🟡 |

## 3. Dormir
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| D1 | OpenStreetMap, extrait NZ de Geofabrik | Auberges, campings, commerces, douches, horaires | Fichier quotidien | Oui, ODbL | Mois | ✅ |
| D2 | BBH | Plus de 80 auberges indépendantes | ⚠️ bbh.co.nz renvoyait vers un site sans rapport pendant l'audit. Ne pas ouvrir ni intégrer ce lien ; vrai site à retrouver | — | Mois | 🟡 |
| D3 | YHA, yha.co.nz/hostels | Auberges YHA. YHA a fermé ses auberges gérées en direct fin 2021 ; le réseau actuel est plus petit | Site | À demander | Mois | 🟡 |
| D4 | Hostelz, hostelz.com | 248 auberges, prix comparés | Lien | — | Jours | 🟡 |
| D5 | CamperMate (TripTech) | Campings, aires, services | API et conditions pas trouvées : demander, sinon Lien | À demander | Jours | ❓ |
| D6 | Rankers Camping NZ | Plus de 1 500 campings, 6 000 points d'intérêt | API pas trouvée ; carte personnalisée payante pour les pros. Demander à info@rankers.co.nz, sinon Lien | À demander | Jours | 🟡 |
| D7 | DOC, zones de freedom camping | Interdit ou réservé self-contained, terres DOC | API ArcGIS | Sans doute comme N2 | Mois | 🟡 |
| D8 | Règlements des districts | Freedom camping hors DOC | Un jeu par district (New Plymouth, Marlborough, Nelson, Whangārei vus), parfois anciens | ? | Année | 🟡 |

## 4. Événements
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| E1 | Eventfinda, eventfinda.co.nz/api/v2 | Concerts, festivals, expos, sport, ateliers | API, clé sur formulaire, usage non commercial admis | À demander | Jour | ✅ |
| E2 | Ticketmaster Discovery, developer.ticketmaster.com | Gros concerts et spectacles | API, clé, pays NZ | ? | Jour | ✅ |
| E3 | Tourism New Zealand (Tourism Business Database) | Activités et offres | API réservée aux utilisateurs approuvés | Selon accord | Semaine | ✅ |
| E4 | NZ Pocket Guide | Grands festivals | Site. Pour repérer, pas pour dater : une erreur de lieu et une date douteuse trouvées | — | Mois | 🟡 |
| E5 | NZ Herald, « 35 ways to fill your calendar » | Été 2027 | Site | — | Fixe | 🟡 |
| E6 | We Love Local, NZ Wine Directory | Fêtes food et vin | Site | — | Mois | 🟡 |
| E7 | Under the Radar, undertheradar.co.nz | Concerts indépendants | Site | À demander | Jour | 🟡 |
| E8 | Humanitix | Petits événements associatifs | Lien : l'API ne montre que les événements de son propre compte | — | Jour | ✅ |
| E9 | Agendas régionaux | Vie locale | Voir section 7 | À demander | Jour | 🟡 |
| E10 | Marchés : newzealand.com, OpenStreetMap | Marchés récurrents | Site ; OSM en fichier | OSM oui | Saison | 🟡 |

## 5. Sport, culture, transport
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| S1 | Nos 37 courses | 10 à 40 km, dates, prix | Déjà là | Oui | Semaine | ✅ |
| S2 | runningcalendar.co.nz | Environ 470 événements 2027 | Site | À demander | Semaine | 🟡 |
| S3 | gotrail.run, nzrunning.co.nz, running.life, wildthings.club | Trails et courses | Site | À demander | Semaine | 🟡 |
| S4 | parkrun.co.nz | 5 km gratuit le samedi matin | Site ; format et conditions pas trouvés | À demander | Semaine | 🟡 |
| K1 | Nos 55 musées | Lieu, type, prix | Déjà là ; horaires à collecter | Oui | Mois | 🟡 |
| T1 | NZTA, réseau de transport public (ArcGIS) | Lignes de bus | API | ? | Mois | ❓ |
| T2 | Auckland Transport ; Environment Canterbury | Transports d'Auckland et de Christchurch | Données ouvertes | ? | Semaine | ❓ |

## 6. Fonds de carte
| ID | Source | Donne | Accès | Hors ligne | État |
|---|---|---|---|---|---|
| F1 | Protomaps | Carte vectorielle, extrait NZ | Fichier | Oui, ODbL | ✅ |
| F2 | LINZ Basemaps, linz.govt.nz | Carte topo et photos aériennes | API gratuite, 1 000 tuiles/min sans inscription | À demander | ✅ |

## 7. Agendas régionaux
Adresses trouvées dans les résultats de recherche, pages pas encore ouvertes. Eventfinda alimente certains agendas : risque de doublons (confirmé pour le Waikato, probable pour le Manawatū, inconnu ailleurs).

| Région | Agenda |
|---|---|
| Northland | northlandnz.com/visit/events |
| Auckland | aucklandnz.com/events/all-events |
| Waikato | waikatonz.com/events |
| Bay of Plenty | bayofplentynz.com/events (guides de saison) |
| Rotorua | rotoruanz.com/whats-on |
| Taupō | lovetaupo.com/en/see-do/events |
| Gisborne | tairawhitigisborne.co.nz/events |
| Hawke's Bay | hawkesbaynz.com/events/whats-on |
| Taranaki | taranaki.co.nz/visit/whats-on |
| Whanganui | discoverwhanganui.nz/visit/whats-on |
| Manawatū | manawatunz.co.nz/explore/events |
| Wairarapa | wairarapanz.com/about-wairarapa/wairarapa-events |
| Wellington | wellingtonnz.com/visit/events |
| Nelson Tasman | nelsontasman.nz/events |
| Kaikōura, Hurunui | alpinepacific.nz/events |
| West Coast | westcoast.co.nz/live-visit-events |
| Christchurch | christchurchnz.com/visit/whats-on ; ccc.govt.nz/news-and-events/whats-on |
| Wānaka | lakewanaka.co.nz/revealing-wanaka/events |
| Queenstown | queenstownnz.co.nz/things-to-do/events/event-calendar |
| Dunedin | dunedinnz.com/visit/dunedin-events |
| Southland | southlandnz.com/events |

Pas trouvés : Coromandel, Ruapehu, Kāpiti, Marlborough, Mackenzie, Timaru, Central Otago.

## Règles
1. On teste chaque source le plus loin possible. Les conditions sont rapportées telles quelles, c'est le mainteneur qui décide. La colonne « Hors ligne » est une lecture de Claude, pas une décision.
2. Chaque donnée garde le nom du site, le lien de sa page d'origine, sa date de relevé et sa date d'expiration.
3. Deux sources en désaccord : le site officiel de l'événement l'emporte.
4. Une source tourne quand le mainteneur l'active dans la page Sources du site. Les tokens se saisissent là, jamais dans Git.

## Reste à faire
- Demandes à envoyer par le mainteneur : Eventfinda (clé et stockage), DOC (clé, alertes), CamperMate, Rankers, LINZ (stockage des tuiles).
- Retrouver le vrai site de BBH.
- Pas encore cherché : InterCity, ferries, navettes de rando, ciel étoilé, faune, bénévolat, sports à regarder.
- Horaires des 55 musées.
