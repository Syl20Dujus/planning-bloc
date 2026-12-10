# ADR 0001 — Stack technique

- Statut : accepté, en partie remplacé par [0002](0002-sqlite.md) (SQLite, pas de Docker)
- Date : 2026-12-09

## Contexte

L'appli existante (~550 Ko de JavaScript global, sans serveur) est difficile à faire évoluer sans régression :
aucun typage, contrôle des mots de passe dans le navigateur, données stockées sur chaque appareil.
Objectif : maintenance durable, exécution locale d'abord, hébergement (UE, RGPD) plus tard.

## Décision

- **TypeScript strict** partout ; **monorepo pnpm** (`packages/domain`, `apps/api`, `apps/web`).
- **API** : Fastify, PostgreSQL, Drizzle ORM (migrations versionnées), Zod, OpenAPI.
- **Web** : React + Vite.
- **Tests** : Vitest (unitaires, intégration, composants), Playwright + axe (bout en bout, accessibilité).
- **Qualité** : ESLint, Prettier, CI GitHub Actions, Dependabot mensuel.
- **Local** : Docker Compose.

## Conséquences

- Outils très répandus : documentation abondante, facile de trouver de l'aide ou un développeur.
- Une seule langue (TypeScript) pour le métier, l'API et l'écran.
- Hébergement futur simple : les mêmes images Docker tournent chez n'importe quel hébergeur.
