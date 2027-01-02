# Kairos : spécification

Référence du projet, en français parce que le mainteneur la relit. ✔ = décidé par lui · ➜ = proposé, modifiable avec une raison.
Le dépôt est public : aucune donnée récupérée, aucun token, aucune information personnelle ici. Le calendrier et l'adresse du site sont dans les consignes du projet Claude Code.

## 1. But
« Si je suis tel jour à tel endroit, qu'est-ce que je peux faire ? »
Pour voyager en Nouvelle-Zélande sans rien prévoir : l'app ne doit pas devenir un planning.

### Cas d'usage ✔
**1. Ici et maintenant (principal).** Je suis quelque part. Aujourd'hui ou demain, quels événements y a-t-il, et que puis-je faire autour de moi, en rando ou autre ?

**2. On me propose d'aller quelque part.** Des amis ou des gens rencontrés m'offrent d'aller dans une autre ville, à une autre période. Je choisis ce lieu et ce moment, et je vois vite s'il s'y passe des choses qui me donnent envie d'y aller.

**Le moment est une plage, pas un instant** : une journée, une partie de journée (14 h à 18 h), une semaine, ou toute autre plage.

En appui : chercher par type, garder ce qui plaît en favori. Plus tard : les horaires de bus.

## 2. Priorité numéro 1 : les données ✔
Avant de soigner les pages, le projet doit arriver vite dans un état où il **récupère un maximum d'informations**. Sans données, le produit ne sert à rien.

### Ce qui va où ✔
| Endroit | Contient | Ne contient jamais |
|---|---|---|
| Le dépôt GitHub, **public** | le code, et pour chaque source : où aller chercher quoi, et comment | données récupérées, comptes, tokens |
| Le site, sur le serveur | les données récupérées, les tokens, les favoris | — |
| Le téléphone | une copie des données pour le hors ligne, les favoris | tokens |

- ✔ Le mainteneur crée lui-même les comptes et génère les tokens. **Il les saisit dans le site**, jamais dans Git, ni dans une conversation.
- ➜ L'image Docker suit la même règle que le dépôt : ni donnée, ni token.
- ➜ Les exemples utilisés par les tests sont inventés, au même format que la vraie réponse.
- ➜ Le dépôt étant public, il ne contient pas non plus de dates de voyage, de prénoms, de codes personnels ni de détails du réseau du mainteneur.

### La page Sources ➜
Réservée aux admins. C'est le tableau de bord de la récupération, et la première page construite.
- Une ligne par source : nom, lien, ce qu'elle apporte, case (Automatique, Une fois, À débloquer, Pas réussi), dernière récupération, nombre d'éléments, erreur éventuelle.
- Un interrupteur : une source ne tourne que si le mainteneur l'a activée.
- « Tester » : une petite récupération réelle, qui montre un exemple, les champs trouvés et l'erreur s'il y en a une. Elle n'affiche jamais le token.
- « Récupérer maintenant ».
- Pour une source à débloquer : le lien d'inscription, les étapes, les droits à cocher, et **le champ où coller le token**. Une fois enregistré, il n'est plus jamais affiché ; on peut seulement le remplacer ou le supprimer.
- Pour une source « Une fois » : le lien du fichier à télécharger et le bouton pour l'importer.
- Les conditions d'utilisation : les phrases utiles, avec leur lien. Le mainteneur décide.

Les tokens sont chiffrés dans la base du serveur. La clé de chiffrement est un secret du cluster, créé une seule fois par le mainteneur.

## 3. Décisions
- ✔ Par défaut : position et date/heure actuelles. On peut choisir n'importe quel lieu et n'importe quelle plage de temps.
- ✔ Rayon de 30 km par défaut, réglable.
- ✔ Chacun règle l'importance de ses centres d'intérêt sur un **schéma araignée** : niveaux de 1 à 5, sept familles fixes dont les détails suivent le niveau, sauf s'ils sont réglés à part, et un bouton « Tout » (décidé le 30/12/2026, [ADR 0023](../../docs/adr/0023-interest-families.md)).
- ✔ Chaque type s'active ou se désactive d'un geste, depuis la liste.
- ✔ Aucune limite de quantité : tout ce qui entre dans le lieu et la plage choisis apparaît. Le réglage trie, il ne cache pas, sauf ce qui est coupé ou au niveau 1 (demande du 29/12/2026).
- ✔ Chaque info affichée porte le nom du site d'où elle vient et le lien vers sa page.
- ✔ Le site est privé : quelques personnes, avec un identifiant léger. Le code est public.
- ✔ Choisir un lieu sans réseau : recherche par nom dans une liste gardée sur le téléphone, tolérante aux fautes et aux accents, ou en touchant la carte. Partir d'une opportunité (« autour de ce festival ») : plus tard.
- ✔ Hybride : données fraîches avec du réseau, tout reste consultable sans réseau.
- ✔ Ne pas spammer les sites : le serveur garde les réponses en cache.
- ✔ App web installée sur le téléphone (PWA), pas d'APK, tant que le test hors ligne est bon.
- ✔ Trois vues : Carte, qui s'ouvre en premier, Horizon et Liste (demande du 01/01/2027). La carte réunit la maquette, les rues et l'espace-temps : inclinée, le temps monte, et la période choisie est la hauteur. Un radar viendra peut-être plus tard.
- ✔ Carte réelle nette à tous les zooms, avec les rues et les noms, « comme Maps » (demande du 29/12/2026) ; ouvrir Maps pour l'itinéraire.
- ✔ Rester simple : récupérer, stocker, afficher.
- ✔ Le code est écrit par Claude (« vibe code ») : le plus simple et le plus maintenable l'emporte sur le goût du langage.
- ✔ Le serveur est supposé fonctionner : le hors ligne couvre les pannes. Rien à rechercher là-dessus.
- ✔ Pas de météo dans la première version (section 14).
- ➜ Une chose ajoutée à la fois après la première version.

## 4. Architecture ➜
1. **Le serveur** : un conteneur sur un cluster Kubernetes, en HTTPS. Il récupère les infos, les stocke, sert la page.
2. **La page** : installée sur le téléphone, elle garde une copie de tout et lit toujours cette copie. Avec du réseau, elle demande seulement s'il y a plus récent.

Langages ✔ : **TypeScript partout, avec React Router**, un seul dépôt. Détails proposés :
- Page : React Router 8 en application monopage, Vite, et un petit service worker maison pour le hors ligne ([ADR 0013](../../docs/adr/0013-offline-copy.md)).
- Serveur : petit service TypeScript sur Node, stockage SQLite sur un volume.
- Une source = un dossier dans le dépôt : sa description (où, quoi, comment, fréquence, conditions) et le code qui transforme sa réponse en fiches.

Règles :
- Une source en panne ne bloque rien : on garde la dernière bonne réponse et sa date.
- Une mise à jour incomplète ne remplace jamais la copie en place.
- Rien n'est lisible sans identifiant : ni les données, ni le paquet hors ligne. Le site n'apparaît pas dans les moteurs de recherche.
- ➜ Un code personnel par personne, saisi une fois à l'installation. Il sépare les favoris et réglages de chacun, permet de les retrouver après réinstallation, et peut être retiré. ✔ Celui du mainteneur ouvre Sources et Personnes, et il peut donner ce droit admin à une personne (demande du 02/01/2027).
- L'adresse web est fixée avant la première installation : en changer efface les données du téléphone.
- Toutes les heures sont en heure néo-zélandaise (`Pacific/Auckland`).

## 5. La fiche « opportunité » ➜
Tout ce que l'app affiche a la même forme : un lieu, une règle de temps, une durée.

| Champ | Contenu | Obligatoire |
|---|---|---|
| Identifiant | Stable d'une mise à jour à l'autre, sinon les favoris se perdent | oui |
| Type et tags | rando, course, musée, puis dormir, événement, marché… | oui |
| Nom | | oui |
| Lieu | ville ou région, île, latitude, longitude | oui |
| Règle de temps | voir ci-dessous | oui |
| Durée | en minutes, mini et maxi ; « plusieurs jours » possible | si connue |
| Prix | en NZ$ : montant, gratuit, payant sans montant, ou inconnu | si connu |
| Intérêt | 1 à 5, avec la mention « noté » ou « estimé » | non |
| Détails | propres au type : distance et D+, distances de course, points forts… | non |
| Lien officiel | page de l'organisateur ou du lieu, si différente de la source | si connu |
| Source | nom du site, lien exact de la page, date de relevé, date d'expiration | oui |

| Règle de temps | Exemple | Ce qu'il faut |
|---|---|---|
| Toujours | plage | rien |
| Récurrente | musée, parkrun | horaires, au format OpenStreetMap |
| Datée | course, festival | une ou plusieurs dates |
| Sous condition | rando | durée comparée aux heures de jour, lien vers les alertes |

S'y ajoute « fermé jusqu'au… », pour tous les types.
**Une info inconnue s'affiche « inconnue », jamais devinée.** Un musée sans horaires apparaît avec « horaires à vérifier », pas comme ouvert.

Données personnelles, à part : favori, fait, note. Gardées sur le téléphone et copiées sur le serveur.

## 6. Choix et tri ➜
On garde ce qui remplit ces conditions, sans limite de nombre :
1. Dans le rayon choisi, à vol d'oiseau. ➜ Sauf sur la carte, qui montre tout : on s'y déplace.
2. Possible pendant la plage choisie, même en partie : un festival de 15 h à 22 h apparaît pour « 14 h à 18 h ».
3. Pour une rando : elle tient dans la plage et avant le coucher du soleil, avec une marge. Aujourd'hui, si c'est trop tard, elle passe en « pour demain ».
4. Son type est activé.

**Score** : on additionne des points ([recherche](../sources/recherches-produit.md)), pour le niveau du tag sur l'araignée, la rareté (seulement pendant cette plage, certains jours, toujours là), la proximité et la note. Bonus si l'opportunité ressemble à mes favoris. Importance propre quand on sait la mesurer. La fiche dit en quelques mots pourquoi l'idée est bien placée.

**Sur une semaine** : ✔ on montre d'abord ce qui est intéressant et important pour la personne, pas les jours dans l'ordre. ➜ Le résumé en tête, puis ce qui est daté, trié par score, avec le jour bien visible. Ensuite, une seule fois, ce qui est toujours là (randos, musées).

**L'araignée** : tags plus fins que les types ✔, par exemple course officielle et course sociale. ➜ Au doigt, toucher ou glisser n'importe où dans le secteur d'une famille cale le point sur le niveau le plus proche. ✔ Toucher le nom d'une famille ouvre ses détails. ➜ Le cercle barré la coupe ou la remet, son niveau est gardé. ✔ Le niveau 1 la coupe aussi. ✔ « Tout » montre tout ; éteint, les réglages sont comme avant. ➜ La liste se réordonne aussitôt. Souhait du mainteneur : enregistrer plusieurs répartitions (« mode trail », « mode sortie ») ; ➜ une seule dans la première version, les profils juste après.

## 7. Pages et liens ➜
| Page | Rôle | Mène à |
|---|---|---|
| Explorer (accueil) | Ce qu'il y a à faire, pour un lieu et un moment. Vues : Carte (par défaut ; inclinée, elle montre le temps), Horizon, Liste | Lieu et moment, Fiche, Carnet, Réglages |
| Lieu et moment (panneau) | Choisir où et sur quelle plage. ✔ Les dates sont un seul bouton, en bas, qui ouvre un calendrier : premier jour, dernier jour ; pas de raccourcis (demande du 01/01/2027). ➜ Des heures si besoin. « Ici, aujourd'hui » en un geste | Explorer |
| Fiche | Infos, source et date, favori, fait, note | Carnet, Maps |
| Mes intérêts (panneau) | ✔ La légende des formes et des couleurs, qui coupe aussi un type, puis l'araignée : familles, détails, niveaux, puis profils (demande du 01/01/2027). Ouverte par-dessus la page | Explorer |
| Carnet | Ce que je garde : favoris, faits, notes. ✔ Export des favoris vers Google My Maps, à la main (30/12/2026) | Fiche, Carte |
| Réglages | Sources et Personnes pour les admins, puis l'état : prêt hors ligne ou non, date de chaque source, sources en panne, mise à jour | Sources, Personnes, Explorer |
| Sources (admins) | Section 2 | Réglages |
| Personnes (admins) | Donner un code à chacun, le retirer, donner le droit admin | Réglages |

- Changer de vue garde le lieu, le moment, les filtres et la sélection.
- Le lieu, le moment et la vue sont dans l'adresse de la page : le bouton retour marche comme attendu.
- Les vues pas encore construites n'apparaissent pas.
- ✔ Un filtre « Favoris » sur la carte (30/12/2026), dans le volet des intérêts (01/01/2027). ➜ Il montre tous les favoris, même hors du lieu, des dates ou des intérêts choisis.
- ✔ Des icônes plutôt que des textes pour les boutons (demande du 29/12/2026). ➜ Une icône seule pour un signe connu, une icône et son nom pour les autres : les trois vues, Personnes, Sources. ✔ Sauf « Voir le temps », une icône discrète sur la carte (demande du 01/01/2027).

Contenu d'Explorer, première version :
- ✔ En haut, une seule ligne : chercher un lieu, l'araignée, le Carnet, les Réglages. En bas : les dates. Le reste de l'écran est à la carte (demande du 01/01/2027).
- ➜ Sur la carte, chercher un lieu y emmène, et rien n'est caché ailleurs. Horizon et Liste gardent le lieu et le rayon.
- ➜ Ce qu'on touche s'ouvre en bas, sous la carte : près du pouce, et le haut de la carte inclinée reste libre pour le temps.
- La liste, très visible ; la carte simple avec les mêmes points.
- Dans la fiche : infos, source et date, favori, note, « Ouvrir dans Maps ».
- En bas, discret : « Prêt hors ligne, stockage protégé, données du … ».

## 8. Données déjà là
À importer par la page Sources, pas à copier dans le dépôt.

| Données | Nombre | Bon état | À compléter |
|---|---|---|---|
| Randos | 705, de 5 à 65 km | position, distance, D+ pour 703, tracé, lien DOC pour 688 | durée en texte libre (« 3 h aller », « 2 jours ») à convertir, absente pour 44 ; intérêt estimé pour 643, noté à la main pour 62 ; 172 tracés « réseau » aux chiffres approximatifs |
| Courses | 37, de 10 à 40 km | dates, lieu, lien | prix inconnu pour 24 ; heures de départ absentes ; prix à relever de nouveau avant le départ |
| Musées | 55 | lieu, type, points forts | aucun horaire ; beaucoup de prix à vérifier |
| Grands événements | une vingtaine | dates, site officiel pour la plupart | positions, événements marqués 🟡 à confirmer |
| Jours fériés | 2027 entière | dates nationales et régionales, dans la page (`holidays.ts`) | 2028, quand elle sera publiée |
| Lieux | 669 | nom, position | à compléter par la liste officielle |
| Fond de carte | relief du pays, 14 Mo | déjà découpé pour le hors ligne | pas de rues |

Leur emplacement est dans les consignes du projet Claude Code.

## 9. L'agent données
Un agent dédié scanne Internet, trouve les sources, et dit comment récupérer chaque donnée. La spec liste les centres d'intérêt, l'agent trouve les sources ✔.

### Centres d'intérêt ✔
| Thème | Ce qu'on cherche | Origine |
|---|---|---|
| Sortir (**en premier**) | festivals, concerts, événements locaux en tout genre | demandé |
| Courir | courses officielles 10 à 40 km, trails ; course sociale : parkrun, groupes de course | demandé |
| Marcher | randos à la journée, idéalement 20 à 60 km, dès 5 km | demandé |
| Culture | musées, expos | demandé |
| Dormir | auberges, campings, huttes, aires pour van | demandé |
| Conditions | heures de jour, marées, alertes | proposé |
| Musique électronique et arts visuels | clubs, soirées, installations lumineuses | proposé |
| Manger | marchés, food trucks, fêtes locales | proposé |
| Ciel et nature | étoiles, aurores, faune | proposé |
| Pratique | laverie, douche, courses, eau, essence | proposé |
| Eau (pas prioritaire) | quelques plages, baignade, sources chaudes | proposé |

Écartés : vélo, météo (section 14).

### Classement des sources
La case dit seulement ce qui marche techniquement. Les conditions d'utilisation vont à part et ne changent jamais la case.

| Case | Sens | Ce que l'agent livre |
|---|---|---|
| Automatique | Le serveur peut la récupérer seul : API, flux, fichier régulier ou page lisible | adresse, méthode, format, limites observées |
| Une fois | Le mainteneur télécharge un fichier et l'importe dans le site | lien exact, étapes, taille, format |
| À débloquer | Il manque un compte, un token, un paiement ou une réponse | le lien, les étapes pour le mainteneur, et ce qu'on obtient ensuite |
| Pas réussi | Tout ce qui a été essayé a échoué | la liste des essais et l'erreur obtenue |

Pour chaque source, un compte rendu : champs de la fiche remplis et manquants, nombre d'éléments, période couverte, un exemple ; nom du site et lien de la page d'origine de chaque élément ; phrases exactes utiles des conditions, avec leur lien, sans interprétation ; doublons avec une autre source.
➜ Le compte rendu complet, avec l'exemple réel, va dans les fichiers du projet Claude Code. Le dépôt reçoit la description de la source, sans donnée récupérée.

### Liberté de l'agent ✔
Aller à fond, le plus loin possible, sans se restreindre. L'agent ne juge pas les conditions légales et n'écarte aucune source pour cette raison. Il rapporte, **le mainteneur décide**.
- **Seul, sans demander** : chercher partout, appeler toute API qui répond, lire les pages publiques, repérer les flux et données qu'elles contiennent (RSS, calendriers, données structurées, appels faits par la page), télécharger les données ouvertes, essayer plusieurs chemins par source. Un premier échec n'est pas une réponse.
- **Taille des essais** : un échantillon suffit pour prouver que ça marche. La récupération complète démarre quand le mainteneur active la source dans le site.
- **Quand il faut un compte ou un token** : il ne renonce pas et n'hésite pas à demander, avec le lien exact, les étapes, les droits à cocher et ce que la source apportera. Il écrit le code d'après la documentation. Le mainteneur crée le compte, colle le token dans la page Sources et touche « Tester » ; le résultat affiché sert à corriger.
- **Demandes groupées** : une seule liste, triée par ce que chaque compte apporte. En attendant, il continue sur les autres sources.
- **Compte sans token** (il faut se connecter à la main) : signalé à part, avec ce que le mainteneur pourrait télécharger lui-même. Les mots de passe ne lui sont jamais donnés.
- **Messages à un site** (CamperMate, Rankers…) : il rédige, le mainteneur valide et envoie.
- **Limite technique** : il ne force pas une protection (connexion, paiement, contrôle anti-robot, blocage). Il la note et cherche un autre chemin.

« Automatique » veut dire testé avec une vraie réponse. Un test refusé par le réseau de la session se note « à retester depuis le site », pas « pas réussi ».

### Point de départ
[`sources.md`](../sources/sources.md), à reprendre de zéro : ses avis sur les droits ne sont pas des décisions.
- **Automatique** : GeoNet, DOC open data.
- **Une fois** : OpenStreetMap (extrait NZ de Geofabrik), marées LINZ 2027, et la section 8.
- **À débloquer** : Eventfinda, API du DOC et Ticketmaster (clé), Tourism New Zealand (accès sur demande).
- **Testés, à confirmer depuis le serveur** : agendas régionaux, billetteries, Humanitix, Under the Radar (sections 4 et 7 de `sources.md`). Pages publiques d'Eventfinda : à retester depuis le serveur.
- **À tester vraiment, rien n'a encore été essayé** : CamperMate, Rankers, NZTA, LAWA, BBH et YHA, calendriers de courses.

## 10. Hors ligne : ce qui est exigé
- La page, la carte et toutes les données s'ouvrent en mode avion, après un redémarrage.
- L'app demande le stockage persistant et affiche s'il est accordé. Chrome décide seul ; une fois accordé, seule une suppression manuelle efface les données.
- MapLibre, three.js et les polices sont embarqués, rien ne vient d'un autre site.
- La date des données est dans les Réglages et en bas de la liste. Ailleurs, seulement quand elles sont vieilles ou que la mise à jour a raté (demande du 01/01/2027). Avant une rando, l'app rappelle de vérifier les alertes DOC.
- Google Maps hors ligne ne guide pas à pied : proposer aussi l'ouverture dans une app de rando comme Organic Maps.

## 11. Style
Point de départ : design system « Cartes NZ », https://claude.ai/artifact/1UZDxzMnQvk6Gk3wJSvPrY, puis on le fait évoluer ✔. Lire son `project/README.md` ; le gabarit est dans `project/assets/Gabarit/`.
- Téléphone d'abord, dense et fin : petits textes, traits de 1 à 2 px, pas de gros boutons. Police Overpass.
- Carte low-poly en isométrie, interface entièrement plate. Magenta réservé à la sélection.
- Le mainteneur aime la vue latitude/temps de la page Courses : latitude en hauteur, nord en haut, dates en largeur.
- Un onglet qui ne fait que zoomer sur l'élément choisi fait doublon avec la carte.
- La page Randos sert pour ses données et sa carte, pas pour son look.

## 12. Étapes ➜
1. En parallèle : mise en place du dépôt ; agent données sur les événements locaux ; exploration de la vue espace-temps ; recherches de la section 13.
2. **Le site récupère** : serveur en ligne, page Sources, données déjà là importées, premières sources automatiques.
3. En continu : une source à la fois, au rythme des comptes créés par le mainteneur.
4. Première version pour les deux cas d'usage, testée en mode avion. Si le test hors ligne échoue encore quelques jours après : APK avec le même code.
5. Une source ou une vue à la fois : auberges, vue espace-temps, latitude/temps, isométrique.

### « Le site récupère » est atteint si ➜
1. Le mainteneur colle un token dans la page Sources, touche « Tester », et voit un vrai exemple. Le token n'apparaît ensuite nulle part : ni page, ni journal, ni dépôt.
2. Il importe un fichier depuis son téléphone et voit le nombre d'éléments ajoutés.
3. Couper une source n'empêche pas les autres de tourner, et garde ses dernières données.
4. Le dépôt et l'image Docker ne contiennent ni donnée récupérée, ni token, ni information personnelle.

### La première version est acceptée si ➜
Cas 1, ici et maintenant
1. À l'ouverture, l'app montre sans rien toucher ce qu'il y a autour de ma position aujourd'hui ; « demain » est à deux touchers : les dates, puis le jour.
2. En fin d'après-midi, une rando de 6 h n'est pas proposée pour aujourd'hui.

Cas 2, on me propose un endroit
3. Depuis n'importe où, je choisis Rotorua, du lundi 8 au dimanche 14 février : le résumé s'affiche, et la course Tarawera (13 et 14) arrive avant les randos.
4. Même lieu, samedi 13 de 14 h à 18 h : une rando de 6 h disparaît, une de 2 h reste.

Commun
5. Monter « randos » de 2 à 5 sur l'araignée les fait remonter dans la liste ; les désactiver les fait disparaître d'un geste, et les réactiver retrouve le niveau 5. Les mettre à 1 les fait disparaître aussi.
6. Chaque fiche affiche le nom du site source et ouvre sa page.
7. En mode avion et après redémarrage, tout ce qui précède marche, GPS compris ; seuls les liens vers les sites demandent du réseau.
8. Un favori survit à un redémarrage et se retrouve après réinstallation.
9. Le serveur coupé, l'app continue de marcher.
10. Sans code personnel, aucune donnée n'est accessible. Deux personnes ont chacune leurs favoris et leur araignée.
11. L'araignée des sept familles se règle au doigt sur un téléphone, sans zoomer et sans toucher la mauvaise famille.
12. Le nombre d'éléments de la liste correspond au résumé : rien n'est caché.
13. Sans réseau, je trouve une ville par son nom.
14. Un même festival venu de deux sources n'apparaît qu'une fois, avec les deux liens.

## 13. Recherches à confier au projet
Pour chaque sujet : ce qui existe, deux ou trois options, une recommandation courte.
1. **Présenter une semaine d'événements.** Comment font Eventbrite, Eventfinda, Meetup et d'autres agendas ? Ordre, regroupement, festival sur plusieurs jours, filtres en un geste.
2. **Estimer l'intérêt.** Niveaux, favoris, tags, importance de l'événement. Simple, explicable et calculable sur le téléphone, sans réseau.
3. **L'araignée au doigt.** Exemples modifiables sur mobile, lisibilité des noms avec 10 tags, accessibilité. Prévoir le repli : des crans à toucher.
4. **Trouver un lieu sans réseau.** La liste officielle des noms de lieux du pays, sa licence et sa taille, pour compléter les 669 lieux ; une recherche tolérante légère, qui trouve Wānaka en tapant « wanaka » ou « wanka ».
5. **Fusionner les doublons.** Piste : même date, lieux proches, noms ressemblants. Garder tous les liens ; le site officiel l'emporte en cas de désaccord ; dans le doute, ne pas fusionner.

## 14. Plus tard
**Météo.** Le mainteneur craint qu'elle noie le reste. À définir avant tout développement : où elle apparaît, si elle informe seulement ou change le tri, ce qu'on montre hors ligne et au-delà de la portée des prévisions. Source pressentie : Open-Meteo.

**Aussi plus tard** : horaires de bus, profils d'araignée, partir d'une opportunité.

**Hors périmètre** : itinéraire jour par jour, réservation, guidage, site ouvert au public, échanges entre utilisateurs, publication sur un store.

## 15. La vue espace-temps ✔
Demande du mainteneur : c'est **la** fonction qui doit lui permettre d'absorber beaucoup de données d'un coup. Une IA lit une base de données ; lui doit comprendre d'un regard **ce qu'il peut faire, à quelle distance, et quand**.

Point de départ : une vue 3D où l'on navigue, avec le lieu sur deux dimensions et le temps en profondeur, les journées qui défilent.

Pistes à explorer, et à dépasser :
- ✔ La couleur porte une dimension de plus : le jour, ou le type (soirée, course à pied…).
- ➜ La couleur ne peut dire qu'une chose à la fois. Comparer « couleur = type », « couleur = jour », et un bouton pour passer de l'un à l'autre.
- ➜ Autres signes disponibles : taille (intérêt), forme ou icône (type), hauteur, transparence (loin dans le temps), mouvement, regroupement.
- ➜ La distance se lit mal en perspective : tester des cercles de distance autour de moi, ou un axe « distance depuis ici » à la place de la carte.
- ➜ Se déplacer dans le temps au doigt, jour après jour, et revenir à « maintenant » en un geste.

Méthode ✔ : pousser la réflexion le plus loin possible, avec deux ou trois rôles qui se challengent. Un qui imagine, un qui teste, un qui juge la lisibilité.
➜ Le juge ne voit que des captures, sans explication, et répond : qu'est-ce qui ressort, qu'est-ce qui est le plus près, qu'y a-t-il samedi, qu'est-ce qui est rare ? Une vue qui n'aide pas mieux que la liste ou la carte est écartée. À la fin, le mainteneur essaie deux ou trois prototypes sur son téléphone et choisit.

➜ L'exploration commence dès le début, avec des données inventées ou déjà là, car elle ne dépend pas des nouvelles sources. La vue entre dans l'app quand un prototype convainc, et la première version n'attend pas après elle.
