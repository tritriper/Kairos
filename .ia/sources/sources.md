# Sources de données

Où aller chercher quoi. Relevé le 25/12/2026 ; sections 4 et 7 testées le 26/12/2026. Les sources branchées portent la mention **Branché**. Les avis sur les droits ne sont pas des décisions.

## Comment lire
**Accès** : API (interrogeable) · Fichier (à télécharger) · Site (à relever à la main ou à demander) · Lien (l'app ouvre juste la page).
**Hors ligne** : a-t-on le droit de garder la donnée sur le téléphone ? Oui · À demander · Non · ? (conditions pas lues).
**État** : ✅ vu sur la source officielle · 🟡 partiel, ou vu chez un tiers · ❓ pas vérifié.
**Case** (sections 4 et 7) : celles de la spécification, section 9. « Automatique » y veut dire que de vrais événements ont été lus, mais par un outil qui résume les pages : HTML brut, robots.txt, anti-robot et débit restent à confirmer depuis le serveur, avec « Tester ».
Les conditions ont été lues via un outil qui résume les pages : relire l'original avant de brancher une source.

## À brancher en premier (proposé)
1. **Événements locaux** : d'abord les flux (E11, E7). Eventfinda (E1) dès que la clé existe : c'est la voie principale pour le Mackenzie, le Marlborough, Hawke's Bay et le Waikato, dont les agendas sont des reprises d'Eventfinda.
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
| N2 | DOC open data, doc-deptconservation.opendata.arcgis.com. **Branché : campings**, couche `DOC_Campsites` (services1.arcgis.com, GeoJSON, sans clé, 2 000 par page). **Branché : randos**, couche `DOC_WebsiteWalkingandTrampingPts_DTO` (milieu et identifiant de 1 304 randos), puis la page de chacune, `doc.govt.nz/link/<identifiant>.aspx` | Mêmes objets, tracés (`DOC_WebsiteWalkingandTrampingLns_DTO`), zones | Fichier (GPX, KML, GeoJSON…) ou API. Lu en direct le 29/12/2026 : `DOC_Walking_Experiences` et `DOC_Campsites` sont marquées « Deprecated » ; la première n'a pas bougé depuis un an, la seconde est remplacée par `DOC_Campsites_Open_Data` | Oui, CC BY, mention « Crown Copyright: Department of Conservation Te Papa Atawhai ». Pages du site : CC BY 4.0 (doc.govt.nz/footer-links/copyright). robots.txt permet les pages, pas `/api/`, d'où viennent les alertes | Jours | ✅ |
| N3 | Nos 705 randos | Distances, D+, tracés | Déjà là | Oui | Fixe | ✅ |
| N4 | Herenga ā Nuku, walkingaccess.govt.nz/gis-data | Te Araroa, accès publics, pistes cyclables | Fichier ou API | ? | Rare | 🟡 |
| N5 | DOC alertes, doc.govt.nz/parks-and-recreation/know-before-you-go/alerts | Fermetures et dangers | Site | ? | Jour | ❓ |
| N6 | Plan My Walk (Mountain Safety Council) | Plus de 1 000 sentiers, alertes, météo | App gratuite, API pas trouvée : Lien | — | Jour | 🟡 |
| N7 | Sources chaudes : newswire.co.nz/data/hot-springs-nz (38 sites), hotspringsguides.com, OpenStreetMap | Lieux, prix, accès | Site ; OSM en fichier | OSM oui, sites à demander | Rare | 🟡 |

## 3. Dormir
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| D1 | OpenStreetMap. **Branché : musées**, par Postpass, `postpass.geofabrik.de/api/interpreter` (requête SQL en POST, réponse GeoJSON, sans clé). Chercher un tag avec `tags @> '{…}'` : avec `->>`, la requête dépasse le temps permis | Auberges, campings, commerces, douches, horaires | Un appel par semaine, vu en direct le 29/12/2026. Postpass demande un usage léger et refuse les essais répétés d'agents : garder une réponse et travailler dessus. Overpass bloque pour des heures une adresse partagée. L'extrait NZ de Geofabrik reste possible, en fichier quotidien | Oui, ODbL, citer OpenStreetMap | Mois | ✅ |
| D2 | BBH | Plus de 80 auberges indépendantes | ⚠️ bbh.co.nz renvoyait vers un site sans rapport pendant l'audit. Ne pas ouvrir ni intégrer ce lien ; vrai site à retrouver | — | Mois | 🟡 |
| D3 | YHA, yha.co.nz/hostels | Auberges YHA. YHA a fermé ses auberges gérées en direct fin 2021 ; le réseau actuel est plus petit | Site | À demander | Mois | 🟡 |
| D4 | Hostelz, hostelz.com | 248 auberges, prix comparés | Lien | — | Jours | 🟡 |
| D5 | CamperMate (TripTech) | Campings, aires, services | API et conditions pas trouvées : demander, sinon Lien | À demander | Jours | ❓ |
| D6 | Rankers Camping NZ | Plus de 1 500 campings, 6 000 points d'intérêt | API pas trouvée ; carte personnalisée payante pour les pros. Demander à info@rankers.co.nz, sinon Lien | À demander | Jours | 🟡 |
| D7 | DOC, zones de freedom camping | Interdit ou réservé self-contained, terres DOC | API ArcGIS | Sans doute comme N2 | Mois | 🟡 |
| D8 | Règlements des districts | Freedom camping hors DOC | Un jeu par district (New Plymouth, Marlborough, Nelson, Whangārei vus), parfois anciens | ? | Année | 🟡 |

## 4. Événements
| ID | Source | Donne | Où et comment | Case | À savoir |
|---|---|---|---|---|---|
| E1 | Eventfinda. **Prêt, pas encore essayé avec un vrai accès** | Tout le pays, tous types | API `api.eventfinda.co.nz/v2/events.json`, HTTP Basic, `rows` (20 au plus), `offset`, `start_date`, `fields` ; accès : eventfinda.co.nz/api/v2/index | À débloquer | Conditions de l'API (eventfinda.co.nz/api/terms), accord à demander : « Your website/application will not aggregate Content with event listings from other sources ». S'ils refusent : désactiver, *Effacer ses données*, supprimer le mot de passe, puis retirer `sources/eventfinda/`. Elles demandent aussi un lien « Powered by Eventfinda » sur chaque page (fait) et de laisser passer les moteurs de recherche (non : Kairos est privé) ; rien trouvé sur la conservation des données. Conditions et documentation lues le 29/12/2026 par extraits d'un moteur de recherche : le site refuse les robots (réponse vide), ne pas contourner. 1 requête/s. Pièges : 20 séances au plus par événement, `count` donne le vrai nombre, redemander avec `id` et `start_date` ; dates demandées en UTC, rendues en heure locale ; description coupée à 220 caractères. À vérifier au premier essai : la forme du JSON (`@attributes.count`, `sessions.sessions`), le champ `price` des billets, les noms des catégories |
| E2 | Ticketmaster Discovery | Gros concerts et spectacles | API `app.ticketmaster.com/discovery/v2/events.json?countryCode=NZ`, clé : developer.ticketmaster.com | À débloquer | 5 000 appels/jour, 5/s, 1 000 résultats au plus par recherche : découper par mois ; stockage « for reasonable periods » |
| E3 | Tourism New Zealand (Tourism Business Database) | Activités, hébergement ; événements pas cités | API sur dossier : register@newzealand.com | À débloquer | Usage non lucratif |
| E4 | newzealand.com, pages « top events » | Grands festivals | Articles food, arts, musique | Une fois | Petite sélection |
| E7 | Under the Radar | Concerts indépendants | RSS `feeds.feedburner.com/UndertheradarconzShows` ; pages `/utr/gig-guide` et `/gig/<id>/…` | Automatique | RSS limité aux jours qui viennent : lire chaque jour. iCal par région publié sur /utr/feed, mais refusé par robots.txt. Flux complet possible sur demande |
| E8 | Humanitix | Petits événements associatifs | Pages `humanitix.com/nz/search/nz--<région>` ; fiche `events.humanitix.com/<slug>` avec position | Automatique | 32 par liste. L'API ne montre que son propre compte. Conditions : collecte automatique interdite sans accord écrit |
| E10 | Farmers Markets NZ. **Branché** | Marchés fermiers, jours et heures | Page `farmersmarkets.org.nz/find-a-market/`, dont le script donne l'adresse d'un tableur publié en CSV (docs.google.com) | Automatique | 25 marchés, vu en direct le 26/12/2026. Lire le tableur : la liste écrite dans le script est ancienne. Le texte de la page le contredit deux fois : Mount Pleasant (une demi-heure d'écart) et Katikati (au centre-ville en été ; signalé sur la fiche). Positions jusqu'à 2 km à côté de l'adresse, comparées à OpenStreetMap : gardées avec `exact: false`. Un seul marché saisonnier (Paihia, octobre à avril). Rien sur les jours fériés. Southern Farmers Market est aussi dans Southland : les deux fiches sont réunies ([ADR 0015](../../docs/adr/0015-duplicates.md)). Aucune condition d'utilisation publiée ; robots.txt permet la page et le tableur |
| E11 | Royal Agricultural Society. **Branché** | Foires A&P, concours équestres | JSON `ras.org.nz/wp-json/tribe/events/v1/events?start_date=…&end_date=…&per_page=50&page=N`, sans clé, plus complet que l'iCalendar | Automatique | Pas de position, ville seulement. 8 h à 17 h = valeur par défaut. Édition de série (`id` ≥ 10 000 000) dont le slug porte une année passée : date calculée par le site, à confirmer. Le slug change quand une édition est corrigée. Annulation écrite dans le titre. Ne pas garder `organizer` (données personnelles). Aucune condition d'utilisation publiée ; robots.txt n'interdit que `/wp-admin/` (vu en direct le 26/12/2026) |
| E12 | Moshtix | Concerts, festivals | Pages `moshtix.co.nz/v2/search?Page=N` | Automatique, **de côté** | Accès direct refusé le 26/12/2026 (403, même robots.txt) : ne pas contourner. Position absente ; écarter navettes et « Touring Nationally » ; conditions : usage personnel, « shall not duplicate, download, publish » |
| E13 | Ticketek | Spectacles, sport | Pages `premier.ticketek.co.nz/shows/myshows.aspx?page=N` | Automatique, **de côté** | Accès direct refusé le 26/12/2026 (403, même robots.txt) : ne pas contourner. Tournées « Nationwide » : dates sur la fiche ; écarter parkings et dons ; conditions : usage personnel, robots non autorisés interdits (paraphrase) |
| E14 | NZMCA | Fêtes, food, concerts, foires | Pages `nzmca.org.nz/events/<thème>` ; fiche avec position | Automatique | Certaines pages gardent l'année passée ; écarter « Rallies » (club) ; conditions : « personal or in-house use » |
| E15 | Ravers | Festivals électro | Page `ravers.co.nz/event-country/new-zealand/` | Automatique | 00:00 = heure inconnue ; conditions : copie interdite |
| E16 | Techno Airlines | Festivals et soirées électro | Pages `technoairlines.com/techno-festivals?country=New+Zealand`, `/events/north-island`, `/events/south-island` | Automatique | Doublons avec E15 et E18 |
| E17 | The Big Idea | Arts, expos | Page `thebigidea.co.nz/events` | Automatique | 12 par écran ; thebigidea.nz est périmé. Conditions (thebigidea.co.nz/terms-and-conditions, lues en direct le 26/12/2026) : ni copie, ni stockage sans accord écrit |
| E18 | Resident Advisor | Soirées électro | Fiches `ra.co/events/<id>` ; listes tronquées sans JavaScript | Automatique, partiel | Conditions : collecte automatique interdite |
| E19 | Eventbrite | Tous types | Pages `eventbrite.co.nz/d/new-zealand/events/?page=N` | Automatique | Recherche par API fermée depuis 2019 ; écarter les formations |
| E20 | Songkick | Concerts | Pages par ville `songkick.com/metro-areas/<id>` | Automatique | API refusée aux particuliers ; conditions : robots interdits |
| E21 | Tixel | Grosses dates | Pages `tixel.com/nz/discover/<ville>?page=N` | Automatique | Revente : sert à contrôler une date, pas un prix |
| E22 | AllEvents | Agrégateur | Pages `allevents.in/<ville>` | Automatique | Beaucoup de doublons ; conditions : collecte automatique interdite |
| E23 | Jours fériés | Nationaux et régionaux | Page employment.govt.nz, « public holidays and anniversary dates » | Une fois par an, à la main | **Dans la page**, pas une source : `page/explore/holidays.ts`, 2027 en entier, relevé le 30/12/2026. Ajouter 2028 quand le site la publie. Le site écrit « Saturday 25 April » pour ANZAC 2027 : c'est un dimanche. Les régions sont les anciennes provinces ; communes d'aujourd'hui d'après Wikipédia et RNZ (Tararua suit Wellington). Ruapehu et Kaikōura : incertain, les deux possibles sont affichés |
| E24 | iTICKET, TryBooking, Live Nation | Billetteries | Fiches lisibles, listes en erreur ou vides | À retester depuis le site | — |

Conditions pas citées dans une ligne : pas trouvées ou pas lues, ce qui ne veut pas dire « permis ».
Une fois, en contrôle : semaines nationales du DOC (doc.govt.nz/news/events/national-events), guides Rova / George FM (rova.nz). Faible intérêt : Theatreview, The Ticket Fairy. Pas réussi : Flicket, Bandsintown, data.govt.nz, AudienceView. À débloquer, sans intérêt pour l'instant : Meetup. À ne pas utiliser pour dater : NZ Pocket Guide, WineTourism.com (dates « Expected » fausses). NZ Herald : pas de guide 2027 trouvé. Pas testés : We Love Local, NZ Wine Directory.

## 5. Sport, culture, transport
| ID | Source | Donne | Accès | Hors ligne | Rythme | État |
|---|---|---|---|---|---|---|
| S1 | Nos 37 courses | 10 à 40 km, dates, prix | Déjà là | Oui | Semaine | ✅ |
| S2 | runningcalendar.co.nz. **De côté** | Environ 470 événements 2027 | Répond 403 à un programme (29/12/2026) : pas contourné | À demander | Semaine | — |
| S3 | running.life, qui contient aussi gotrail.run. **Branché** | Courses sur route, trails, orientation, triathlons ; distances, ville | Calendrier `running.life/running-calendar/new-zealand?page=N`, données JSON-LD dans la page. Vu en direct le 29/12/2026 : 26 pages, environ 280 courses et séries. Les dates « Expected » ne sont pas dans les données : laissées de côté | Aucune condition publiée, « All Rights Reserved » en bas de page ; robots.txt permet ces pages ; lues une toutes les 5 secondes | 3 jours | ✅ |
| S3b | nzrunning.co.nz. **De côté** | Environ 1 100 fiches avec JSON-LD, et les clubs | Plan du site, puis une page par course | Conditions, § 5 : reproduction interdite sans accord écrit. À demander | Semaine | — |
| S3c | wildthings.club. **De côté** | Trails | Site | Conditions : rien ne peut être copié sans accord écrit | Semaine | — |
| S5 | nzclubs.co.nz. **Branché** : courses sociales | 54 parkruns et 42 clubs de course, avec lieu, heure et environ deux mois de dates | Page `nzclubs.co.nz/running`, puis la page de chaque club (données JSON-LD). Vu en direct le 29/12/2026 : 97 clubs. Pièges : la fiche « parkrun NZ » réunit 18 parkruns sous une fausse adresse, laissée de côté (14 parkruns n'ont que celle-là) ; dates limitées à 25 par club ; adresse e-mail dans les données, jamais gardée | Ses conditions n'interdisent pas la lecture par un programme, et robots.txt permet ces pages. Mais les dates viennent de thecommunity.co.nz, de la même société, qui l'interdit pour son propre site : les deux phrases sont dans la page Sources | Semaine | ✅ |
| S4 | parkrun.co.nz. **De côté** | 5 km gratuit le samedi matin | Site | robots.txt et « Anti-Scraping Policy » demandent de ne pas lire le site avec un programme | Semaine | — |
| S6 | Autres calendriers de course. **De côté** (29/12/2026) | Courses et clubs | Refusent un programme : ahotu.com, letsdothis.com, run-club.app et runningcrews.com (contrôle anti-robot) ; my.raceresult.com (robots.txt) | Conditions qui interdisent la reprise : finishers.com, webscorer.com, trainerday.com, solemiles.com, thecommunity.co.nz | — | — |
| S7 | Petits calendriers. **Pas branchés** (29/12/2026) | Ultras du DUV (6 dates, toutes chez Running.life) ; Sri Chinmoy, Auckland Trail Series, Total Sport (déjà chez Running.life, au moins en partie) ; Lactic Turkey (9 dates, dont 5 en plus) ; Athletics NZ et ses régions (piste surtout, souvent sans lieu) ; orienteering.org.nz en panne ce jour-là (502), à réessayer | Sites lisibles ; peu ou rien de plus que Running.life | Pas de refus trouvé | — | — |
| K1 | Nos 55 musées | Lieu, type, prix | Déjà là ; horaires à collecter | Oui | Mois | 🟡 |
| T1 | NZTA, réseau de transport public (ArcGIS) | Lignes de bus | API | ? | Mois | ❓ |
| T2 | Auckland Transport ; Environment Canterbury | Transports d'Auckland et de Christchurch | Données ouvertes | ? | Semaine | ❓ |

## 6. Fonds de carte
| ID | Source | Donne | Accès | Hors ligne | État |
|---|---|---|---|---|---|
| F1 | Protomaps, build.protomaps.com. **Branché : rues de la carte** ([ADR 0022](../../docs/adr/0022-streets.md)) | Rues, noms, parcs, bâtiments, tirés d'OpenStreetMap | Fichier mondial par jour, gardé une semaine ; on n'en lit que la Nouvelle-Zélande | Oui, ODbL, citer OpenStreetMap ; copier chez soi plutôt que s'y brancher | ✅ |
| F2 | LINZ Basemaps, linz.govt.nz | Carte topo et photos aériennes | API gratuite, 1 000 tuiles/min sans inscription | À demander | ✅ |

## 7. Agendas régionaux
« Eventfinda » : le site dit qu'il en reprend les événements, ou ses liens y mènent. Risque de doublons avec E1.

| Région | Où et comment | Case | À savoir |
|---|---|---|---|
| Northland | wdc.govt.nz/Events/Whats-On (Whangārei), position sur la fiche | Automatique | Adresse de la page 2 à trouver ; conditions : usage personnel et non commercial, lien présenté comme le leur |
| Northland | northlandnz.com : sitemap.xml, puis fiches `/listing/…` | Automatique | Liste vide sans JavaScript ; garder les fiches qui ont une date. Eventfinda en partie |
| Auckland | ourauckland.aucklandcouncil.govt.nz/events/?page=N | À débloquer | La plus grosse de l'île du Nord. Contrôle anti-robot Cloudflare (403) sur toutes les pages, même robots.txt : ne pas le contourner (vu en direct le 26/12/2026). Conditions : usage personnel et non commercial, « make it available to third parties » interdit |
| Auckland | aucklandnz.com, **branché** : JSON `aucklandnz.com/api/events/get?isLiveSite=True&batchSize=500&batchNumber=1`, sans clé, puis la page de chaque événement (position, lieu, heures des séances) | Automatique | 439 événements, vu en direct le 26/12/2026. `Latitude` est toujours vide dans la liste. Séances sans année : le jour de la semaine la donne. 12am = toute la journée. Une page peut rester en erreur 500, une autre donne la position 0, 0. Conditions : réutilisation gratuite avec mention de la source, pas de vente |
| Coromandel | tcdc.govt.nz | À retester depuis le site | Sinon E1 ou E22 ; conditions de la mairie : pas de reproduction sans accord écrit (paraphrase). ⚠️ thecoromandel.com affiche des casinos en ligne le 26/12/2026 : ne pas ouvrir ni intégrer ce lien |
| Waikato | waikatonz.com : plan de site, puis fiches (aussi en Markdown, adresse + `.md`) | À débloquer (E1) | Lu en direct le 26/12/2026 : 169 fiches sur 171 viennent d'Eventfinda. Les conditions du site permettent de copier et stocker des extraits (« selected portions ») en citant la source, mais ne couvrent sans doute pas ce contenu |
| Waikato | waikatodistrict.govt.nz/events/upcoming-events | Automatique | Surtout des ateliers de bibliothèque ; conditions : usage personnel et non commercial, source citée |
| Bay of Plenty | whatsontauranga.co.nz/summer-events | Automatique | « FREE » affiché partout : prix sur la fiche seulement. Conditions de la mairie, propriétaire du site (tauranga.govt.nz/terms-of-use, lues en direct le 26/12/2026) : pas de diffusion du contenu à d'autres |
| Bay of Plenty | whakatane.com/events/EventGuide?page=N, puis une page par événement | À débloquer | Relu en direct le 26/12/2026 : 41 événements sur 19 pages, écrits sur place, sans Eventfinda ; la meilleure candidate suivante. Conditions (whakatane.com/site-details/website-terms-use) : usage non commercial permis en citant la source, mais « If you wish to link to any part of this website, you must obtain Whakatāne District Council's prior written consent » ; Kairos affiche toujours ce lien. Un accord écrit suffirait |
| Bay of Plenty | bayofplentynz.com/events | À retester depuis le site | Eventfinda probable |
| Rotorua | **Branché** : rotoruanz.com/sitemap.xml, puis une page par événement (`/visit/events/…`, blocs `event-detail__…`, dates dans la fenêtre « Date and times ») | Automatique | 47 fiches lues en direct le 26/12/2026, aucune trace d'Eventfinda ; robots.txt ouvert. La liste du site n'en montre que 42 : les fiches passées restent dans le plan. Dates saisies à la main, sous plusieurs formes ; « Paid » sans montant, le prix adulte est parfois dans le texte ; adresses avec une ligne en trop (« 178 Fairy Springs Road »), pas de position : la ville seulement. Le marché du soir n'a que ses prochaines dates. Volcanic Epic : 12 jours affichés pour une course de 5. Conditions : « only for your legal personal use », pas d'usage commercial ; consulter le site vaut accord |
| Taupō | lovetaupo.com/en/see-do/events | Automatique | Eventfinda ; « Free » parfois faux |
| Ruapehu | visitruapehu.com/events | Automatique | Très pauvre ; tester /event-finder depuis le site |
| Gisborne | gizzylocal.com/local-events | Automatique, **de côté** | Accès direct refusé le 26/12/2026 (403) : ne pas contourner. Pas de lien par événement |
| Gisborne | tairawhitigisborne.co.nz/events | Automatique | Petit |
| Hawke's Bay | hawkesbaynz.com/events/whats-on | À débloquer (E1) | Relu en direct le 26/12/2026 : répond, aucune condition publiée, mais les 210 fiches ont leur image chez Eventfinda et les billets vus y mènent. Prendre la clé Eventfinda plutôt que cette reprise. L'année dans l'adresse n'est pas celle de l'événement |
| Taranaki | npeventvenues.nz/whats-on?page=N ; pukeariki.com/whats-on/ | Automatique | Salles (billets souvent chez Eventfinda), musée, bibliothèques |
| Taranaki | taranaki.co.nz/visit/whats-on | À débloquer | Vide sans JavaScript, relu en direct le 26/12/2026. Conditions (taranaki.co.nz/site-policy) : « You must not copy, store, republish or redessiminate it in any form or medium » |
| Whanganui | discoverwhanganui.nz ; whanganui.govt.nz | À débloquer (E1) | En direct le 26/12/2026 : le premier n'a pas de liste d'événements datés, le second refuse l'accès (403). Sinon E1 ou E22 |
| Manawatū | pncc.govt.nz/News-Events/Events, position sur la fiche | Automatique | Palmerston North ; conditions : copie et adaptation permises |
| Manawatū | manawatunz.co.nz/explore/events | À retester depuis le site | — |
| Kāpiti | kapiticoast.govt.nz/explore-kapiti/things-to-do-in-kapiti/whats-on/events-in-kapiti/?page=N | Automatique | Liens des fiches à confirmer. Eventfinda ; conditions : pas de republication d'une part importante sans accord écrit, liens clairement présentés comme les leurs |
| Wairarapa | wairarapanz.com/about-wairarapa/wairarapa-events | Automatique | Dates dans la page, pas dans son JSON ; prix 0.00 = inconnu. Eventfinda |
| Wellington | events.huttcity.govt.nz, iCal par événement (`/ics?id=<n>`) | Automatique | Lower Hutt |
| Wellington | gw.govt.nz/your-region/events-and-meetings/?start=N | Automatique | Écarter les réunions du conseil |
| Wellington | **Branché** : admin.wellingtonnz.com/sitemap.xml, puis une page par événement (JSON-LD, textes sous le titre, liste des séances sous le texte) | Automatique | 82 fiches le 26/12/2026, écrites par l'office. Pas d'heures ni de position : la ville seulement. Prix : seulement la pastille « free event » (le texte en dit parfois plus, pas lu). Pièges : quand seul le mois est annoncé, le JSON-LD donne un faux jour, le texte affiché fait foi ; ville et code postal parfois inversés ; les jours d'une saison ou d'une série ne sont que dans les blocs `entry`, sans la ville du stade. Conditions : copie et stockage permis en citant la page, sauf logos et images ; consulter le site vaut accord |
| Wellington | wellington.govt.nz | À retester depuis le site | Conditions : collecte automatique interdite. Eventfinda |
| Nelson Tasman | nelsontasman.nz/explore/events ; fiches par nelsontasman.nz/sitemap.xml | À débloquer | La plus grosse de l'île du Sud. Conditions (nelsontasman.nz/disclaimer, lues en direct le 26/12/2026) : ni copie, ni stockage, ni lien vers le site sans accord écrit. Eventfinda |
| Marlborough | marlboroughnz.com/whatson | À débloquer (E1) | Vide sans JavaScript. Eventfinda |
| Marlborough | **Branché** : marlboroughwinenz.com/cellar-door-events, une page (Squarespace, liste `eventlist--upcoming`), plus la page de chaque événement de plusieurs jours | Automatique | 13 fiches lues en direct le 26/12/2026, écrites par Wine Marlborough et les domaines ; trois mènent à Eventfinda, pour leurs billets. robots.txt refuse `?format=json` et `?format=ical`, pas les pages ; plus d'une page par seconde donne 429. L'heure exacte est dans le lien Google Agenda. Pièges : une série est saisie comme une seule longue période, ses dates ne sont que dans le texte de sa page ; « 85 Budge Street » est l'adresse de l'organisation, mise par défaut ; 23:59 = heure non remplie ; la position de la carte est la même partout. Aucune condition d'utilisation publiée |
| Kaikōura | kaikoura.govt.nz/community/events-calendar | À retester depuis le site | — |
| Hurunui | visithurunui.co.nz/events | À débloquer | Conditions (visithurunui.co.nz/privacy-and-terms, lues en direct le 26/12/2026) : pas d'outil automatique pour extraire « substantial portions of the website without our written permission » |
| West Coast | westcoast.co.nz/events ; hokitika.org, JSON `hokitika.org/wp-json/tribe/events/v1/events?per_page=50` (même extension que E11) | Automatique | Lu en direct le 26/12/2026 : 11 événements à venir pour Hokitika, sans position, sans Eventfinda, aucune condition trouvée ; robots.txt refuse l'iCal, pas le JSON. westcoast.co.nz : une dizaine, conditions du site pas lues |
| Christchurch | christchurchnz.com/visit/whats-on | À débloquer | Répond en direct, robots.txt ouvert, mais ses conditions (christchurchnz.com/terms-of-use, lues en direct le 26/12/2026) interdisent, sans accord écrit, de reproduire le contenu (« you will not reproduce, publish, transmit or distribute in any way any content ») et de faire un lien vers le site. Sélection seulement |
| Christchurch | ccc.govt.nz/news-and-events/whats-on | Automatique, **de côté** | Anti-robot Imperva (403) sur toutes les pages, même robots.txt : ne pas contourner (vu en direct le 26/12/2026) |
| Christchurch | RSS christchurch.bibliocommons.com/events/rss/all, avec position | Automatique | Bibliothèques, à filtrer : 2 000 séances lues en direct le 26/12/2026, surtout tricot, contes et permanences, peu pour un voyageur ; lire `is_cancelled` ; conditions : collecte interdite, sauf par RSS ; les liens des fiches mènent à une adresse « sandbox », à vérifier |
| Mackenzie | mackenzienz.com renvoie vers Eventfinda | À débloquer (E1) | southcanterbury.org.nz couvre aussi la zone : à retester depuis le site |
| Timaru | visittimaru.nz/events/events-calendar ; guide d'été du même site | Automatique | L'agenda vient d'Eventfinda, pas le guide |
| Waitaki, Oamaru | waitaki.govt.nz/events, position sur la fiche | Automatique | Une expo ouverte s'affiche à la date du jour ; conditions : usage personnel et non commercial, source citée (paraphrase) |
| Wānaka | **Branché** : wanaka.co.nz/sitemap.xml, puis une page par événement (données de React Router, `streamController.enqueue`) | Automatique | 23 fiches lues en direct le 26/12/2026 ; une seule mène à Eventfinda, pour ses billets. Même outil que Southland (Simpleview), autre site. `dates` donne chaque jour déjà calculé, à la dernière seconde du jour. robots.txt demande 10 s entre deux appels : 4 minutes en tout, 3 fiches pour « Tester ». Pièges : un événement saisi deux fois (la fiche la plus récente est gardée) ; « 12:00pm - 12:00pm » = non rempli ; une position sur deux absente. La page « Terms & Conditions » (/terms) ne contient aucune condition |
| Queenstown | RSS queenstownnz.co.nz/event/rss/ | Automatique, **de côté** | Relu en direct le 26/12/2026 : répond, 30 éléments, sans position ; même outil que Southland, dont le lecteur resservirait. Conditions (queenstownnz.co.nz/legal), à accepter pour utiliser le site : « you may not in any form or by any means: use, copy, […] store, distribute » sans accord écrit. Le mainteneur décide |
| Central Otago | **Branché** : GraphQL sans clé dottie.centralotagonz.com/graphql, `paginatedListings(listingType: "Event", limit, offset)` | Automatique | 40 fiches le 26/12/2026, aucune reprise d'Eventfinda (`source` et `externalID` vides partout). Une seule requête. Pièges : une erreur répond quand même 200 ; prix à 0 = non rempli, lire `priceInfo` ; 4 fiches sans ville et 1 position dans la mauvaise ville ; dates en double ; sur plusieurs jours, les heures sont celles d'ouverture. Le site répond 403 à l'agent par défaut de curl, pas à celui de Kairos ; pas de robots.txt. Conditions (centralotagonz.com/terms-and-conditions, lues en direct) : reproduction, stockage et usage permis à titre personnel, informatif et non commercial, en citant la source et ses droits |
| Central Otago | The Central App, centralapp.nz/Menu/internal-link/5ba97a6c6e9e5e002a48139c | Automatique | Heures parfois décalées ; conditions : robots interdits |
| Dunedin | dunedinnz.com/visit/dunedin-events/upcoming-events | Automatique | Dates sans année |
| Dunedin | cityofliterature.co.nz/whats-on/show/AAAAMMJJ/AAAAMMJJ | Automatique | Lectures, théâtre, expos ; en direct le 26/12/2026, la page montre surtout des événements passés |
| Southland | **Branché** : southlandnz.com/sitemap.xml, puis une page par événement (objet `var data` et JSON-LD) | Automatique | 178 pages le 26/12/2026, contre 30 dans le RSS ; robots.txt demande 2 s entre deux appels. Pièges : position souvent fausse, gardée seulement près de la ville ; fin affichée au lendemain pour un événement d'un soir ; « Free » coché pour des payants ; formations professionnelles écartées. Pas de conditions générales trouvées, seulement celles des organisateurs, qui acceptent le partage avec des sites tiers |
| Southland | RSS whatsoninvers.nz/feed/ | Automatique | Concerts en texte libre |
| Stewart Island | rakiuracalendar.com | À retester depuis le site | iCal et API refusés par robots.txt |

Accès direct refusé le 26/12/2026 (403, ne pas contourner) : gizzylocal.com, kapiticoast.govt.nz, whanganui.govt.nz, ccc.govt.nz, wdc.govt.nz, pncc.govt.nz, dunedinnz.com, waitaki.govt.nz, nzmca.org.nz.

Petits compléments lisibles : bay-of-islands.co.nz, hamiltonlibraries.co.nz. À retester depuis le site : mairies du Far North, de New Plymouth, South Taranaki, Hastings, Napier et Upper Hutt.

## Règles
1. On teste chaque source le plus loin possible. Les conditions sont rapportées telles quelles, c'est le mainteneur qui décide. La colonne « Hors ligne » est une lecture de Claude, pas une décision.
2. Chaque donnée garde le nom du site, le lien de sa page d'origine, sa date de relevé et sa date d'expiration.
3. Deux sources en désaccord : le site officiel de l'événement l'emporte.
4. Une source tourne quand le mainteneur l'active dans la page Sources du site. Les tokens se saisissent là, jamais dans Git.

## Reste à faire
- Demandes à envoyer par le mainteneur : Eventfinda (clé et stockage), Ticketmaster (clé), Under the Radar (flux complet), DOC (clé, alertes), CamperMate, Rankers, LINZ (stockage des tuiles).
- Retrouver le vrai site de BBH.
- Pas encore cherché : InterCity, ferries, navettes de rando, ciel étoilé, faune, bénévolat, sports à regarder.
- Horaires des 55 musées.
