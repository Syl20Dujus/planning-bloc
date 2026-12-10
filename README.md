# Planning Bloc Opératoire

Application web de planification du bloc opératoire (salles, IADE, MAR, congés, paie) — refonte maintenable de l'ancienne appli « artifact ».

## Prérequis (une seule fois)

Windows (PowerShell) :

```powershell
winget install Git.Git OpenJS.NodeJS.LTS Microsoft.VisualStudioCode
# fermer puis rouvrir PowerShell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
npm install -g pnpm
```

Pas de Docker : la base de données est un simple fichier SQLite ([ADR 0002](docs/adr/0002-sqlite.md)).

## Démarrer en local

```powershell
pnpm install
Copy-Item .env.example .env              # puis adapter si besoin
pnpm --filter @planning/api amorcer      # une seule fois : crée la base et affiche les mots de passe temporaires des éditeurs
pnpm dev            # API sur http://localhost:3000, site sur http://localhost:5173
```

## Vérifier le code

| Commande         | Rôle                                               |
| ---------------- | -------------------------------------------------- |
| `pnpm lint`      | Règles de qualité (ESLint)                         |
| `pnpm format`    | Mise en forme automatique (Prettier)               |
| `pnpm typecheck` | Vérification des types TypeScript                  |
| `pnpm test`      | Tests unitaires et d'intégration (+ couverture)    |
| `pnpm test:e2e`  | Tests de bout en bout + accessibilité (Playwright) |

Tout est relancé automatiquement par GitHub Actions à chaque envoi (`.github/workflows/ci.yml`).

## Organisation

```
packages/domain   Règles métier pures (calendrier, salles, répartition, paie…) — aucun accès BDD/écran
apps/api          Serveur HTTP (Fastify) : authentification, droits, base de données
apps/web          Interface (React + Vite)
docs/             Architecture, glossaire métier, décisions (ADR)
```

Voir [docs/architecture.md](docs/architecture.md), [docs/metier.md](docs/metier.md) et [CONTRIBUTING.md](CONTRIBUTING.md).
