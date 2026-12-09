# Journal des modifications

## [Non publié]

### Ajouté

- Socle du projet : monorepo pnpm, TypeScript strict, ESLint, Prettier, Vitest, Playwright + axe, CI, Docker Compose.
- `packages/domain` : module calendrier porté de l'ancienne appli (dates ISO, semaines et parité, jours fériés, vacances scolaires).
- `apps/api` : serveur Fastify avec `/health` et `/api/aujourdhui`.
- `apps/web` : écran d'accueil provisoire.
- Documentation : architecture, glossaire métier, ADR 0001.

### Anomalies relevées dans l'ancienne appli (conservées pour l'instant)

- `isoWeekKey` utilise l'année civile au lieu de l'année ISO (2027-01-01 → `2027-S53`).
