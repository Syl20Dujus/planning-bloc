# ADR 0002 — SQLite plutôt que PostgreSQL, sans Docker

- Statut : accepté (remplace les choix « PostgreSQL » et « Docker Compose » de l'ADR 0001)
- Date : 2026-12-10

## Contexte

Le développement se fait sur un poste Windows, sans Docker. L'appli sert une seule équipe de bloc (quelques dizaines
de comptes, quelques écritures par jour) : un serveur de base de données à installer, sauvegarder et mettre à jour
serait disproportionné.

## Décision

- **SQLite**, un simple fichier (`DATABASE_FILE`, par défaut `apps/api/data/planning.db`, ignoré par git),
  via **Drizzle ORM** (`drizzle-orm/libsql`, client `@libsql/client`).
- **Migrations versionnées** générées par `drizzle-kit` dans `apps/api/drizzle/`, appliquées automatiquement à
  l'ouverture de la base (au démarrage de l'API comme dans les tests, qui utilisent une base `:memory:`).
- **Mots de passe** : argon2id via `@node-rs/argon2`.
- Paquets natifs choisis pour fournir des binaires précompilés (N-API) : rien à compiler sous Windows, ni de script
  d'installation à autoriser dans pnpm, et compatibles avec toute version récente de Node.
- **Plus de Docker** : `docker-compose.yml`, les `Dockerfile` et `.dockerignore` sont supprimés.

## Conséquences

- Installation réduite à `pnpm install` ; sauvegarde = copie du fichier (API arrêtée, ou `VACUUM INTO`).
- Une seule instance d'API écrit dans la base : suffisant ici ; un hébergement à plusieurs instances demanderait de
  revenir à PostgreSQL (Drizzle le permet en changeant le dialecte et en régénérant les migrations).
- Les coordonnées personnelles (téléphone, courriel, adresse) vivent dans ce fichier : il ne doit jamais être
  versionné ni partagé (`data/` et `*.db` sont dans `.gitignore`).
