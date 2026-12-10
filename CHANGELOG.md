# Journal des modifications

## [Non publié]

### Ajouté

- Socle du projet : monorepo pnpm, TypeScript strict, ESLint, Prettier, Vitest, Playwright + axe, CI.
- `packages/domain` : module calendrier porté de l'ancienne appli (dates ISO, semaines et parité, jours fériés, vacances scolaires).
- `apps/api` : serveur Fastify avec `/health` et `/api/aujourdhui`.
- `apps/web` : écran d'accueil provisoire.
- Documentation : architecture, glossaire métier, ADR 0001.
- `packages/domain/src/referentiels` : module données porté de l'ancienne appli (salles, gabarit par parité, horaires,
  spécialités et chirurgiens, équipes IADE / MAR / bloc, roulement pair / impair, compétences, types de demandes),
  avec tests de caractérisation générés depuis l'ancien `js/01-donnees.js` (`tools/caracterisation/donnees-legacy.mjs`).
- `tools/import-tableur` : conversion des classeurs « Planning 2027 » et « Planning MAR 2027 » (.xlsx → JSON),
  port TypeScript des scripts Python (sortie identique, sauf correction des noms de l’onglet « Congés ») ; scripts d'origine archivés, chaîne 2026 non portée.
- `apps/api` : comptes et droits portés de `js/12-comptes.js` (hors HTML) — connexion par identifiant et mot de passe
  (session dans un cookie httpOnly SameSite=Strict, jeton haché en base, 12 h), déconnexion, changement de son mot de
  passe ; fiches des personnes (mode / droits, téléphone, courriel, adresse, date d'entrée, reprise d'ancienneté) en
  lecture pour tout compte connecté et en modification pour les éditeurs ; mot de passe saisi par un éditeur ou
  temporaire (réinitialisation, 8 caractères sans ambiguïté), à changer à la connexion suivante. Validation Zod de
  toutes les entrées. Amorçage d'une base vide depuis les référentiels (`pnpm --filter @planning/api amorcer`).
- Base **SQLite** (fichier) via Drizzle, migrations versionnées dans `apps/api/drizzle/` (ADR 0002).
- `packages/domain/src/comptes` : modes autorisés par équipe, éditeur, personnes non retirables, mot de passe
  temporaire, comptes de référence ; tests de caractérisation générés depuis l'ancien `js/12-comptes.js`
  (`tools/caracterisation/comptes-legacy.mjs`).

### Modifié

- Mots de passe : argon2id côté serveur au lieu de SHA-256 dans le navigateur ; les empreintes SHA-256 de l'ancienne
  appli restent acceptées une fois puis sont converties, sauf celles des mots de passe de démonstration (« demo »).
- Mot de passe choisi : 8 caractères au moins (l'ancienne appli acceptait tout mot de passe non vide).
- Coordonnées personnelles visibles seulement par les éditeurs et par la personne elle-même.
- Il reste toujours au moins un éditeur : le dernier ne peut ni perdre ses droits ni être retiré.
- Pas d'envoi de courriel (« Envoyer identifiant », réinitialisation) : le mot de passe temporaire est renvoyé une
  seule fois à l'éditeur, à transmettre par un canal sûr.

### Corrigé

- Import 2027 : les absences de l'onglet « Congés » passent par la table des IADE comme les autres colonnes
  (« Cyndie » → CINDY ; le script Python donnait CYNDIE).

### Retiré

- Docker : `docker-compose.yml`, `apps/*/Dockerfile`, `.dockerignore` et variables PostgreSQL de `.env.example`.
- Coordonnées personnelles des IADE (`IADE_CONTACTS`, `applyIadeContacts`) : non reprises dans le dépôt, à saisir en base.

### Anomalies relevées dans l'ancienne appli (conservées pour l'instant)

- `isoWeekKey` utilise l'année civile au lieu de l'année ISO (2027-01-01 → `2027-S53`).
- Règles d'Alex et Raphaël : le texte parle du jeudi alors que le roulement change le mercredi.
- `findChirBySubstring` / `knownPersonName` : correspondance par sous-chaîne (« Munetone » → Muneton,
  « alexandre » → Alex ; pour « Berges / Pelissier », seul le premier chirurgien de la liste est retenu).
- `durToHours` renvoie 0 pour une durée sans minutes (« 7h »).
- L'esthétique s'appelle `plastie` dans les spécialités et `esthetique` dans les compétences.
