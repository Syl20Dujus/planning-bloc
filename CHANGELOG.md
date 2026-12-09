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
- `packages/domain/src/planning` : planning daté porté de `js/03-salles.js`, `js/04-repartition.js` et
  `js/05-reel2026.js` (hors HTML) — lecture d'une salle à une date (gabarit, modifications récurrentes et ponctuelles,
  échanges, vacances des chirurgiens, planning réel), répartition automatique des IADE, repères éditeur, remplaçants
  compatibles, bilan annuel et volant, alerte de congé, fiche horaire et bilan réel du mois. Les globaux deviennent un
  `EtatPlanning` explicite et `creerPlanning(etat)` ; les modifications renvoient le nouvel état et les lignes du journal.
  Tests de caractérisation générés en exécutant les anciens fichiers sur un scénario synthétique
  (`tools/caracterisation/planning-legacy.mjs`) : aucune donnée réelle du tableur (absences, arrêts) dans le dépôt.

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
- Modification d'un IADE à partir du 4 janvier 2027 : le journal note la correction même quand la personne ne change
  pas (« IADE : Sylvain → Sylvain »).
- Deux modifications récurrentes de même date d'effet sur la même case : le tri ne départage pas (ordre dépendant du
  moteur JavaScript).
- `applyMarExchange` crée une journée de vacations vide pour une date sans vacation.

### Reporté

- Fiche horaire à partir du 3 janvier 2028 : elle dépend du planning du mois (`js/10`) et de la paie (`js/06`),
  portés à l'étape 6 ; d'ici là, `creerPlanning(etat, { ficheApresReel })` permet de la brancher.
