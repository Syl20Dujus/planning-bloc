# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Éditeurs** : cadres IADE et MAR référent. Ils construisent et ajustent le planning du bloc (affectations des
  salles, programmation, plannings types, roulement, équipes, compétences, conformité). Ils travaillent **sur un PC**
  de l'hôpital, souvent longtemps et sur des vues denses (mois, semaine, toutes les salles).
- **Lecteurs** : IADE et MAR. Ils consultent surtout « Mon planning », **sur leur téléphone**, souvent rapidement
  (entre deux gardes, avant de partir) ; ils feront aussi leurs demandes et échanges eux-mêmes (étape 6).

Les droits viennent du mode du compte (`estEditeur(mode)`) ; un éditeur est aussi une personne du planning.

## Product Purpose

Planifier le bloc opératoire d'un établissement : chaque jour, chaque salle reçoit un chirurgien/spécialité, un IADE
et un MAR, en tenant compte des congés, du roulement, des habilitations et des règles de paie. Planning Bloc remplace
les tableurs de planning et l'ancienne appli « artifact ». Le projet est réussi quand les éditeurs ne recalculent plus
les règles à la main et que chaque IADE ou MAR trouve son planning à jour sans passer par un cadre.

## Positioning

Un outil sur mesure pour **un seul bloc et une seule équipe** (Perpignan, vacances scolaires zone C), pas un produit
générique. Ses règles métier (parité de semaine, gabarits, roulement, volant, RF, habilitations par secteur, horaires
IADE, vacations MAR) sont celles de ce bloc, portées de l'ancienne appli et figées par des tests de caractérisation.

## Operating Context

- Construction du planning par les éditeurs sur poste fixe ; consultation par les lecteurs sur mobile.
- Données de départ importées des tableurs de planning (2026, 2027, MAR) ; le « planning réel » importé est distinct
  du planning type.
- Exports prévus : PDF, Excel, ICS (calendrier personnel).
- Vocabulaire du terrain, en français : IADE, MAR, salle, secteur (bloc, crori, endo), gabarit / planning type,
  roulement, volant, vacation, RF, CP, habilitation. Glossaire : `docs/metier.md`.

## Capabilities and Constraints

- Faits (étapes 1 à 5b) : connexion par compte, changement de mot de passe, « Mon planning », planning du mois, salles,
  vue globale, vue d'ensemble, programmation, plannings types, conformité, équipes, compétences, menus d'affectation.
- À venir (étape 6) : demandes, échanges, réel, fiche personne, ancienneté et heures dues, répartition auto, Historique.
- Le serveur fait foi : le navigateur n'envoie que l'intention, l'API rejoue la règle du domaine.
- Les onglets visibles dépendent du mode (`ongletsVisibles(mode)`) ; ceux qui ne sont pas encore portés affichent
  « prochaine étape ».
- Coordonnées personnelles (tél., courriel, adresse) : en base seulement, visibles des éditeurs et de la personne
  elle-même ; jamais dans le dépôt ni dans des maquettes.

## Brand Commitments

- Nom : « Planning Bloc Opératoire » (« Planning Bloc »).
- Interface entièrement en français, avec le vocabulaire métier du bloc.
- Pas d'autre identité visuelle imposée à ce jour (pas de logo ni de charte d'établissement dans le dépôt).

## Evidence on Hand

- Règles métier et glossaire : `packages/domain`, `docs/metier.md`.
- Données de test : comptes fictifs (`apps/web/e2e/comptes.ts`), données « réel » synthétiques.
- Aucune donnée réelle de personnes ni d'absences dans le dépôt : ne pas en inventer qui pourraient passer pour réelles.

## Product Principles

1. **Les règles sont appliquées pour l'utilisateur** : habilitations, roulement, RF, conformité MAR et paie sont
   calculés par l'outil, pas recomptés à la main ; l'interface montre ce que la règle a décidé et pourquoi.
2. **Chacun voit son planning** : un IADE ou un MAR trouve en quelques secondes, sur téléphone, où et quand il
   travaille, sans dépendre d'un cadre.
3. **Densité pour les éditeurs, clarté pour les lecteurs** : les vues d'édition montrent beaucoup d'information à la
   fois sur grand écran ; la consultation mobile va à l'essentiel.
4. **Fiable et durable** : chaque comportement porté est testé ; mieux vaut un écran sobre et juste qu'un écran
   spectaculaire et fragile.

## Accessibility & Inclusion

WCAG 2.1 A et AA : vérifiés par axe dans les tests e2e (`apps/web/e2e/parcours.spec.ts`), contrastes AA compris.
