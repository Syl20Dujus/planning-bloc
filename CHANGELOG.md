# Journal des modifications

## [Non publié]

### Ajouté

- Socle du projet : monorepo pnpm, TypeScript strict, ESLint, Prettier, Vitest, Playwright + axe, CI, Docker Compose.
- `packages/domain` : module calendrier porté de l'ancienne appli (dates ISO, semaines et parité, jours fériés, vacances scolaires).
- `apps/api` : serveur Fastify avec `/health` et `/api/aujourdhui`.
- `apps/web` : écran d'accueil provisoire.
- Documentation : architecture, glossaire métier, ADR 0001.
- `packages/domain/src/referentiels` : module données porté de l'ancienne appli (salles, gabarit par parité, horaires,
  spécialités et chirurgiens, équipes IADE / MAR / bloc, roulement pair / impair, compétences, types de demandes),
  avec tests de caractérisation générés depuis l'ancien `js/01-donnees.js` (`tools/caracterisation/donnees-legacy.mjs`).
- `tools/import-tableur` : conversion des classeurs « Planning 2027 » et « Planning MAR 2027 » (.xlsx → JSON),
  port TypeScript des scripts Python (sortie identique, sauf correction des noms de l’onglet « Congés ») ; scripts d'origine archivés, chaîne 2026 non portée.

### Corrigé

- Import 2027 : les absences de l'onglet « Congés » passent par la table des IADE comme les autres colonnes
  (« Cyndie » → CINDY ; le script Python donnait CYNDIE).

### Retiré

- Coordonnées personnelles des IADE (`IADE_CONTACTS`, `applyIadeContacts`) : non reprises dans le dépôt, à saisir en base.

### Anomalies relevées dans l'ancienne appli (conservées pour l'instant)

- `isoWeekKey` utilise l'année civile au lieu de l'année ISO (2027-01-01 → `2027-S53`).
- Règles d'Alex et Raphaël : le texte parle du jeudi alors que le roulement change le mercredi.
- `findChirBySubstring` / `knownPersonName` : correspondance par sous-chaîne (« Munetone » → Muneton,
  « alexandre » → Alex ; pour « Berges / Pelissier », seul le premier chirurgien de la liste est retenu).
- `durToHours` renvoie 0 pour une durée sans minutes (« 7h »).
- L'esthétique s'appelle `plastie` dans les spécialités et `esthetique` dans les compétences.
