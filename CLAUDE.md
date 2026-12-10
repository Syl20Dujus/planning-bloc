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
  4 (js/12 → `apps/api` + `packages/domain/src/comptes`) : faites. Étape 5 découpée : 5a faite (écrans en lecture,
  connexion, « Mon planning », règles dans `packages/domain/src/ecrans`) ; prochaine : 5b — édition (menus
  d'affectation, programmation, plannings types, tableau de bord, conformité, compétences, fiche personne, équipe),
  avec l'état du planning servi par l'API (les écrans partent pour l'instant de `ETAT_VIDE`, `apps/web/src/planning.tsx`).
- Web : `App` (session) → `Connexion` / `ChangementMotDePasse` / `Coquille` (onglets = `ongletsVisibles(mode)`,
  onglets non portés = message « prochaine étape »). E2E : Playwright lance `pnpm --filter @planning/api e2e`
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
