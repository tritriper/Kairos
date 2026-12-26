---
title: Mode d'emploi
description: Utiliser chaque fonction.
sidebar:
  order: 2
---

## Entrer

Ouvre le site et saisis ton code personnel. Il n'est demandé qu'une fois par téléphone.

## La page Sources

Réservée au mainteneur. Une ligne par site d'où viennent les informations. Touche une ligne pour l'ouvrir.

| Case        | Ce que ça veut dire                                       |
|-------------|-----------------------------------------------------------|
| Automatique | le site la récupère tout seul, une fois activée           |
| À débloquer | il faut d'abord un compte et un token                     |
| Une fois    | tu importes un fichier                                    |
| Pas réussi  | rien n'a marché ; les essais sont listés                  |

- **L'interrupteur** active la récupération régulière. Désactivée, une source garde ses dernières données.
- **Tester** fait une petite récupération sans rien enregistrer, et montre un exemple ou l'erreur.
- **Récupérer maintenant** relance une récupération complète.
- **Le token** se colle une fois. Il n'est plus jamais affiché : tu peux seulement le remplacer ou le supprimer.
- **Importer un fichier** remplace ce que le fichier précédent avait apporté.

Beaucoup d'agendas ne donnent que la ville : l'événement est alors placé au centre de cette ville. Si la ville est
introuvable, si plusieurs portent le même nom ou si seule la région est donnée, il est refusé et la raison s'affiche.
Quand un agenda donne une position douteuse, elle n'est gardée qu'à moins de 15 km de la ville.

Une source en panne garde ses dernières données et affiche l'erreur en orange. Les autres continuent.
