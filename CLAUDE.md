# Repères pour Claude

Refonte de l'artifact « Planning Bloc Opératoire » (slug `65c844ed-a647-4fb1-86f4-398fb9b017af`) en web app.
Plan en 7 étapes : voir `docs/architecture.md` (tableau de correspondance). Une conversation par étape.

## Commandes

`pnpm install` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm test:e2e` · `pnpm format`

## Règles

- Métier = `packages/domain`, fonctions pures, couverture ≥ 90 % (seuil bloquant dans `vitest.config.ts`).
- Porter un module : lire seulement le fichier js/ concerné de l'artifact (`read_file` path), garder le comportement,
  ignorer les fonctions qui produisent du HTML (elles iront dans `apps/web`).
- Ne jamais lire en entier `data/*.json` de l'artifact (très gros) : seulement leur structure.
- Toujours terminer par lint + typecheck + test verts, mettre à jour CHANGELOG et le tableau de `docs/architecture.md`.

## Environnement

- Développement **en local sur Windows** : `C:\Users\Tinou\code\planning-bloc` (Claude Code desktop). Commandes PowerShell.
- **Pas de Docker** : base **SQLite** (fichier `apps/api/data/planning.db`, hors git) via Drizzle + libsql (ADR 0002).
  Après une modification de `apps/api/src/db/schema.ts` : `pnpm --filter @planning/api db:generer` (migration versionnée).
- pnpm installé par `npm install -g pnpm` (Node récent sans corepack).

## État

- Étapes 1 (socle), 2 (référentiels, import tableur), 3 (js/03 → 05 → `packages/domain/src/planning`) et
  4 (js/12 → `apps/api` + `packages/domain/src/comptes`) : faites. Étape 5 : 5a (écrans en lecture, connexion,
  « Mon planning », `packages/domain/src/ecrans`) et 5b (édition : menus d'affectation, programmation, planning types,
  conformité, vue d'ensemble, équipe, compétences ; `packages/domain/src/edition`, routes `/api/planning*`) faites.
  Étape 6 découpée : 6a (js/07 + dépôt d'échange de js/03 → `packages/domain/src/demandes`, routes `/api/demandes`,
  `/api/echanges`, `/api/souhaits`, onglets Demandes / Échanges / Souhaits) et 6b (js/06 → `packages/domain/src/paie`, routes
  `/api/paie*`, `/api/reel`, `PUT /api/planning/fiche`, onglets Mon contrat / Compta / Alertes) et 6c (js/08 → `packages/domain/src/mar`, routes `/api/planning/mar/*`,
  onglets Vacations MAR / Équipe MAR, fiche MAR, règles MAR dans Conformité) et 6d (js/11, 13, 14 + générateurs PDF de
  js/05, 06, 10 → `packages/domain/src/exports`, routes `/api/historique`, `/api/sauvegarde`, boutons d'export, onglet
  Historique, aide « ? ») faites. Étape 7 (améliorations) : 7a (onglets regroupés et renommés via `libelleOnglet`,
  bandeau « Mes compteurs », report des fériés `ferieRecupSolde`) et 7b (`packages/domain/src/compteurs` : CP en deux
  soldes N-1 / en cours, arrêts et sans solde, fractionnement, contingent ; paramètres `PARAMETRES_COMPTEURS`) et 7c
  (abonnement agenda `/api/agenda`, bourse aux échanges `demandes/bourse.ts` avec accord du collègue, équité des
  heures hors roulement, onglet « À traiter » = id `alertes`, `demandes/a-traiter.ts`), 7d (carte de la répartition
  automatique en tête de Conformité, `edition/repartition.ts`) et 7e (ajustement du roulement : bilan annuel et
  volant à la demande, `edition/roulement.ts`) et 7f (fiche horaire 2028+ d'après le planning du mois,
  `paie/fiche-planning.ts` ; web et API créent le planning par `creerPlanningComplet`) et 7g (restauration d'une
  sauvegarde : planning et paie, copie d'avant gardée sous la clé `avantRestauration` de `planning_donnees`,
  `exports/sauvegarde.ts`) faites. Étape 8 (écrans encore annoncés « prochaine étape ») : 8a (Comptes et droits,
  `comptes/ecran.ts`, API `/api/personnes` existante) et 8b (Équipe chirurgicale : congés et spécialités enregistrés,
  clés `chirVacances` / `specialitesChir`, `edition/chirurgiens.ts`) et 8c (Légende, `ecrans/legende.ts`) et 8d
  (Réalisé 2026, `ecrans/realise.ts` ; `DonneesReel.colonnes` / `bilanChirurgiens` à réimporter) faites : tous les
  onglets sont portés.
- Copie locale des js/ de l'artifact : `read_file` avec `paths` les enregistre sur disque (scratchpad) sans les lire ;
  les scripts `tools/caracterisation/*.mjs` prennent ce dossier en argument.
- État du planning : l'API enregistre `DonneesPlanning` (modifications, `casesGabarit`, demandes, échanges, souhaits,
  `souhaitsCfg`, `marExtra`, `marProfils`) dans `planning_donnees` (une ligne JSON par clé, sans migration), via `creerMagasin`
  (`apps/api/src/routes/donnees.ts`, file d'écriture unique) ; le web le charge via `FournisseurPlanning`
  (`apps/web/src/planning.tsx`) puis `etatDepuisDonnees` → `creerPlanning`. Écriture : le navigateur n'envoie que
  l'intention, le serveur rejoue la règle du domaine. `ficheCorrections` fait partie de `DonneesPlanning` ; le réel est la clé `reel` (`DonneesReel`,
  importé par `pnpm --filter @planning/api reel:importer`), la paie la clé `paie` (`DonneesPaie` : écritures, soldes
  de départ, clôtures, visas — servie filtrée selon le rôle). Côté web : `etatComplet(donnees, reel)`, `FournisseurPaie`
  (`apps/web/src/paie.tsx`) → `creerPaie`.
- Production (étape 9, ADR 0003) : VPS OVHcloud à Varsovie (UE), Debian 13, Caddy + systemd (fichiers `deploy/`, guide
  `docs/mise-en-ligne.md`) ; l'API sert l'appli web construite (`WEB_DIR`). Limite des connexions en mémoire (`auth/limite-connexion.ts`), copies de la base par
  `cli/sauvegarder.ts`.
- Exports : générés dans le navigateur par le domaine (octets identiques à l'ancien code, comparés par SHA-256) puis
  `telecharger` (`apps/web/src/telechargement.ts`). Aide : progression en localStorage (`planning-bloc:aide:<id>`) ;
  les E2E la pré-remplissent (sauf le parcours « visite de bienvenue »).
- Web : `App` (session) → `Connexion` / `ChangementMotDePasse` / `Coquille` (onglets = `ongletsVisibles(mode)`). E2E : Playwright lance `pnpm --filter @planning/api e2e`
  (base en mémoire, comptes fictifs de `apps/web/e2e/comptes.ts`) et `vite preview` avec proxy `/api`.
- Planning daté : `creerPlanning(etat)` (moteur.ts) regroupe les fonctions mutuellement récursives de l'ancienne appli ;
  l'état n'est jamais modifié. js/03 → 05 lisent aussi des globaux de 06 → 13 : le script de caractérisation charge
  01 → 08, 10 et 13. Données « réel » des tests = synthétiques (pas d'absences réelles dans le dépôt).
- Comptes : sessions par cookie httpOnly (`/api/auth/*`), droits = `estEditeur(mode)`, fiches `/api/personnes`.
  Coordonnées personnelles en base seulement, renvoyées aux éditeurs et à la personne elle-même.
- Caractérisation : `tests/reference.json` = empreintes d'écrans, inutilisable pour le métier. Méthode : exécuter l'ancien
  fichier js/ dans une VM Node et figer ses sorties (modèle : `tools/caracterisation/donnees-legacy.mjs`).
  Les fichiers js/ dépendent des précédents (globaux) : charger 01, 02… avant le fichier porté.
- Jamais de coordonnées personnelles (tél., courriel, adresse) dans le dépôt.
