# Architecture

## Contexte (C4 niveau 1)

```mermaid
flowchart LR
  IADE[IADE / MAR<br/>lecteurs] --> APP[Planning Bloc]
  CADRES[Cadres IADE, MAR référent<br/>éditeurs] --> APP
  APP --> EXPORTS[Exports PDF / Excel / ICS]
  TABLEURS[Tableurs de planning<br/>2026, 2027, MAR] -. import .-> APP
```

## Conteneurs (C4 niveau 2)

```mermaid
flowchart LR
  WEB[apps/web<br/>React + Vite] -->|HTTP JSON /api| API[apps/api<br/>Fastify]
  API --> DB[(SQLite<br/>fichier local)]
  WEB --> DOMAIN[packages/domain<br/>règles métier]
  API --> DOMAIN
```

## Principes

1. **Le métier est isolé** dans `packages/domain` : fonctions pures, sans écran ni base, testées à ≥ 90 %.
   Le web et l'API l'importent ; on ne duplique jamais une règle.
2. **Le serveur fait foi** : droits, mots de passe (argon2) et données sont contrôlés côté API, jamais seulement dans le navigateur.
3. **Validation aux frontières** : toute donnée entrante est validée (Zod) avant d'atteindre le métier.
4. **Migration progressive** : chaque module de l'ancienne appli est porté avec des tests qui figent son comportement.
   `tests/reference.json` de l'artifact ne contient que des empreintes d'écrans : pour le métier, on exécute l'ancien
   fichier dans Node et on fige ses sorties (`tools/caracterisation/`, fixtures dans `__fixtures__/`).
5. **Pas de données personnelles dans le dépôt** : téléphones, courriels et adresses sont en base (SQLite, hors git),
   visibles seulement par les éditeurs et par la personne elle-même.

## Correspondance avec l'ancienne appli

| Ancien fichier           | Nouveau module                           | Statut                                              |
| ------------------------ | ---------------------------------------- | --------------------------------------------------- |
| js/02-calendrier.js      | packages/domain/src/calendrier           | ✅ porté (hors affichage HTML)                      |
| js/01-donnees.js         | packages/domain/src/referentiels         | ✅ porté (sans les coordonnées)                     |
| tests/outil-tableur/*.py | tools/import-tableur                     | ✅ 2027 porté, 2026 archivé                         |
| js/03 → 05               | packages/domain/src/planning             | ✅ porté (hors HTML ; fiche 2028+ : 7f)             |
| js/12-comptes.js         | apps/api (auth, rôles) + domain/comptes  | ✅ porté (« Mon planning » : étape 5a)              |
| js/09, 10                | apps/web + domain/ecrans, domain/edition | ✅ 5a lecture, 5b édition (fiche personne : 6)      |
| js/07 (+ échanges de 03) | domain/demandes + api + web              | ✅ 6a : demandes, échanges, souhaits                |
| js/06                    | domain/paie + api + web                  | ✅ 6b : ancienneté, heures, paie, fiche             |
| js/08                    | domain/mar + api + web                   | ✅ 6c : vacations, règles et fiche MAR              |
| js/11, 13, 14            | domain/exports + api + web               | ✅ 6d : exports, historique, sauvegarde, aide       |
| (nouveau)                | domain/ecrans, domain/paie + web         | ✅ 7a : onglets renommés, « Mes compteurs »         |
| (nouveau)                | domain/compteurs + web                   | ✅ 7b : CP en deux soldes, contingent               |
| (nouveau)                | domain/demandes, compteurs + api + web   | ✅ 7c : agenda, bourse, équité, « À traiter »       |
| js/04 (carte)            | domain/edition + web                     | ✅ 7d : carte de la répartition automatique         |
| js/04 (ajustement)       | domain/edition + web                     | ✅ 7e : bilan du roulement souple, volant           |
| js/05 + 10 (fiche 2028+) | domain/paie + api + web                  | ✅ 7f : fiche horaire d'après le planning           |
| (nouveau) restauration   | domain/exports + api + web               | ✅ 7g : restauration d'une sauvegarde, annulée      |
| js/12 (droits)           | domain/comptes + web                     | ✅ 8a : onglet Comptes et droits                    |
| js/12 + 99 (chirurgiens) | domain/edition + api + web               | ✅ 8b : Équipe chirurgicale, congés                 |
| js/09 + index (légende)  | domain/ecrans + web                      | ✅ 8c : onglet Légende                              |
| js/05 (écran Réalisé)    | domain/ecrans + web                      | ✅ 8d : Réalisé 2026, bilan des chirurgiens         |
| (mise en ligne)          | api + deploy/                            | ✅ 9 : VPS UE (Varsovie), Caddy, systemd (ADR 0003) |

Les décisions structurantes sont dans [adr/](adr/).
