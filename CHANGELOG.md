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
- `packages/domain/src/planning` : planning daté porté de `js/03-salles.js`, `js/04-repartition.js` et
  `js/05-reel2026.js` (hors HTML) — lecture d'une salle à une date (gabarit, modifications récurrentes et ponctuelles,
  échanges, vacances des chirurgiens, planning réel), répartition automatique des IADE, repères éditeur, remplaçants
  compatibles, bilan annuel et volant, alerte de congé, fiche horaire et bilan réel du mois. Les globaux deviennent un
  `EtatPlanning` explicite et `creerPlanning(etat)` ; les modifications renvoient le nouvel état et les lignes du journal.
  Tests de caractérisation générés en exécutant les anciens fichiers sur un scénario synthétique
  (`tools/caracterisation/planning-legacy.mjs`) : aucune donnée réelle du tableur (absences, arrêts) dans le dépôt.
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
- Étape 5a — `apps/web` : écrans en lecture portés de `js/09-ecrans.js`, `js/10-planning-mois.js` et de la fin de
  `js/12-comptes.js` : connexion, changement obligatoire du mot de passe temporaire (ou à la demande), déconnexion ;
  barre d'onglets selon le mode de la personne ; salles du jour (bloc, coro, endoscopie) par demi-journée ; planning
  global du jour ou de la semaine (vacances scolaires, fériés) ; planning du mois IADE / MAR (ligne « Postes sans
  IADE » réservée aux éditeurs, ouverture d'un jour) ; « Mon planning » (semaine IADE ou MAR). Les écrans non encore
  portés annoncent leur étape. Tests de composants (Vitest + Testing Library) et parcours Playwright + axe contre
  l'API sur base en mémoire (`pnpm --filter @planning/api e2e`, comptes de test fictifs).
- Étape 5b — édition des plannings par les éditeurs (portée de `js/09-ecrans.js`, du formulaire « Programmation »
  de `js/99-demarrage.js` et de `flagsText` de `js/07-conges.js`) :
  - `packages/domain/src/edition` : menus d'affectation (chirurgien, personnel d'une case datée regroupé par situation
    avec horaire, demandes et échanges, personnel du gabarit), affectation d'une case datée (refus le week-end, les
    jours fériés et sur le planning réel), programmation récurrente, suppression d'une modification, gabarit modifié
    case par case (`CasesGabarit`, fusionné au gabarit de référence ; le moteur lit `etat.gabarit`), conformité du
    jour, présence des IADE et demandes en attente, tableaux d'équipe et de compétences.
  - `apps/api` : état du planning servi et enregistré par l'API (`GET /api/planning`, `POST /api/planning/affectations`,
    `POST|DELETE /api/planning/modifications`, `POST /api/planning/gabarit`), réservé aux éditeurs en écriture ; le
    serveur relit la case et applique lui-même les règles métier ; modifications sérialisées ; journal des
    modifications en base (`GET /api/planning/journal`, éditeurs). Tables `planning_donnees` et `journal`
    (migration `0001_planning`).
  - `apps/web` : menus d'édition sur les salles (avec repères éditeur et remplaçants compatibles pour un poste à
    pourvoir), écrans Programmation, Planning types, Conformité, Vue d'ensemble, Équipe IADE, Compétences IADE / MAR ;
    les écrans partent désormais de l'état servi par l'API.
  - Différences assumées avec l'ancienne appli : la suppression d'une modification est journalisée ; la valeur en
    cours n'apparaît plus deux fois dans le menu du chirurgien.
  - Reportés à l'étape 6 (dépendent de js/04, 06, 08) : fiche personne (« Mon contrat »), tableau d'ancienneté et heures
    dues par mois, carte de la répartition automatique et ajustement du roulement dans Conformité, règles MAR de la
    semaine, écran Historique.
- `packages/domain/src/ecrans` : règles des écrans, sans HTML — onglets visibles par mode (`ongletsVisibles`), données
  du planning du mois (`pmData`), semaine de « Mon planning » (`semaineIade`, `semaineMar`, `mpAssignments`,
  `ferieStatusIade`, `souhaitFor`), vues de salles (`jourSalles`, `vueGlobaleJour`, `vueGlobaleSemaine`) ;
  `referentiels/mar.ts` : vacations et statuts MAR repris de `js/08-mar.js`. Caractérisation de `pmData` et des
  onglets contre l'ancien code (`tools/caracterisation/ecrans-legacy.mjs`).
- `PRODUCT.md` et `DESIGN.md` (avec `.impeccable/design.json`) : utilisateurs, principes produit et système visuel
  existant (« Le tableau de service »), décrits avec la skill Impeccable (`.claude/skills/impeccable`).
- Téléphone (moins de 40rem) : barre basse « Ma semaine / Mois / Demandes / Plus » ; « Plus » ouvre la liste complète
  des écrans et les actions du compte (`ongletsPrincipaux`).
- « Mon planning » : le jour courant est marqué « Aujourd’hui » et amené à l'écran à l'ouverture.
- « Mon planning » (corrections F4 à F11 de la critique) : titre « Ma semaine », navigation de semaine sur une ligne
  (‹ libellé ›, bouton « Revenir à cette semaine »), jours sans information (non renseigné, repos, week-end, absence)
  sur une ligne compacte, dates sans majuscule au mois, total « 0h / 30h45 au contrat ».

- Étape 6a — demandes, échanges et souhaits (`js/07-conges.js`, dépôt d'échange de `js/03-salles.js`) :
  `packages/domain/src/demandes` (congés payés sur la période du 1er juin au 31 mai, droits acquis, jours posés,
  congé principal d'été, rappel d'été, aperçu d'une demande de congé, calendrier des absences ; souhaits encadrés ;
  dépôt, décision et retrait des demandes ; dépôt et décision des échanges ; droits), caractérisé contre l'ancien code
  (`tools/caracterisation/demandes-legacy.mjs`, scénario synthétique). API : `/api/demandes`, `/api/echanges`,
  `/api/souhaits` ; le serveur rejoue les règles et enregistre demandes, échanges, souhaits, paramètres du recueil et
  vacations MAR dans `planning_donnees`. Web : onglets « Demandes », « Échanges » et « Souhaits ».
- Étape 6b — paie (`js/06-paie.js`, hors HTML et PDF) :
  - `packages/domain/src/paie` : ancienneté (années, prochain palier, congés supplémentaires, prime, reprise
    d'ancienneté, alertes des 60 prochains jours), compteur des heures en plus (écritures du planning et des cadres,
    majorations 25 % / 50 %, solde de départ, paiements et récupérations), heures dues mensualisées et heures
    assimilées, résumé de paie du mois (absences, arrêt, écart, cumul, à payer), clôture et annulation de la dernière
    clôture, régularisations, visas des relevés, export CSV, relevé jour par jour, récupérations de fériés ; corrections
    de la fiche horaire (`corrigerFiche`, refusées sur un mois clôturé). Caractérisé contre l'ancien code
    (`tools/caracterisation/paie-legacy.mjs`, scénario synthétique, soldes de départ fictifs).
  - Planning réel et corrections de fiche en base : `ficheCorrections` rejoint l'état du planning ; le réel 2026–2027
    est une clé `reel` de `planning_donnees`, chargée par `pnpm --filter @planning/api reel:importer <reel2026.json>
[reel2027.json]` (fichiers produits par `tools/import-tableur`, jamais dans le dépôt) ; le serveur l'utilise pour
    rejouer les règles (demandes, échanges, affectations).
  - API : `GET /api/reel`, `GET /api/paie` (tout pour un cadre IADE, ses propres écritures, solde et visas pour un
    IADE, rien pour les autres), `POST|DELETE /api/paie/ecritures`, `PUT /api/paie/soldes-depart`,
    `POST|DELETE /api/paie/clotures`, `PUT /api/paie/visas`, `PUT /api/planning/fiche` ; écriture réservée aux
    cadres IADE (éditeurs IADE 1 et 2), journalisée.
  - Web : onglets « Mon contrat » (fiche IADE : semaine type, règles, compteurs, ancienneté ; compteur et historique des
    heures en plus, saisie avec aperçu par les cadres), « Compta » (fiche horaire du mois corrigeable case par case,
    résumé de paie avec visas, clôture, régularisations et export CSV) et « Alertes » (congé d'été non posé, paliers
    d'ancienneté).
- Étape 6c — MAR (`js/08-mar.js`, fiche MAR de `js/09-ecrans.js`) :
  - `packages/domain/src/mar` : habilitation Cœur, trimestre, jours off (OFF du planning et demandes « Jour off »
    validées, quota de 15 par trimestre pour un permanent à temps plein), jours travaillés, astreintes et consultations
    journée, contrôles du jour (binôme d'astreinte, Cœur, samedi ↔ dimanche, lendemain d'astreinte op passé en salle)
    et de la semaine (1 à 3 consultations journée), équité des astreintes du trimestre, pré-remplissage du week-end,
    reprise du tableur « Planning MAR 2027 » ; actions : attribuer une vacation, poser les OFF, statut et quotité.
    Caractérisé contre l'ancien code (`tools/caracterisation/mar-legacy.mjs`, vacations fictives).
  - Statut et quotité des MAR enregistrés dans l'état du planning (`marProfils`) ; reprise du tableur MAR par
    `pnpm --filter @planning/api mar:importer <mar2027.json>` (cases vides seulement, journalisée).
  - API : `POST /api/planning/mar/vacations`, `PUT /api/planning/mar/off` (MAR référent et cadres IADE),
    `PUT /api/planning/mar/profils` (MAR référent).
  - Web : onglet « Vacations MAR » (vacations du jour, rappel du lendemain d'astreinte, contrôles, équité, OFF),
    tableau des vacations MAR dans le Planning global (jour et semaine, modifiable par le MAR référent et les cadres
    IADE), carte « Règles MAR » de la semaine dans Conformité, fiche MAR dans « Mon contrat » (statut, rythme, jours
    off du trimestre, jours travaillés et astreintes du mois), onglet « Équipe MAR ».
- Étape 6d — exports, historique, sauvegarde et aide (`js/11`, `js/13`, `js/14`, générateurs de documents de
  `js/05`, `js/06` et `js/10`) :
  - `packages/domain/src/exports` : PDF (écriture en flux et dessin libre, Helvetica WinAnsi), ZIP stocké et CRC-32,
    classeur .xlsx ; agenda (évènements sur 8 semaines, iCalendar, CSV Google / Outlook) ; relevé mensuel d'heures,
    fiche horaire du mois, planning du mois en PDF et en tableur, planning global du mois en PDF ; catégories et
    filtres de l'historique ; visites guidées, mini-guides et astuces du tutoriel. Fichiers identiques octet pour
    octet à ceux de l'ancien code sur le scénario synthétique (`tools/caracterisation/exports-legacy.mjs`).
  - API : `GET /api/historique` (journal filtré selon le mode : catégories IADE et MAR réservées à leurs éditeurs,
    200 entrées), `GET /api/sauvegarde` (cadres IADE : planning, demandes, paie, journal et équipes au format JSON,
    sans coordonnées ni empreintes de mot de passe).
  - Web : export agenda dans « Mon planning » ; PDF, tableur et planning global (éditeurs, zone scolaire au choix)
    dans « Planning du mois » ; fiche horaire et relevés (par IADE ou tous) en PDF dans « Compta » ; onglet
    « Historique » (filtres, regroupement par jour, sauvegarde pour les cadres IADE) ; bouton « ? » (centre d'aide),
    visite de bienvenue à la première connexion, astuce à la première ouverture de chaque écran.

### Modifié

- Étape 7a — onglets regroupés par usage : un groupe « Moi » en tête (Mon planning, Absences, Échanges, Souhaits,
  Mon contrat), puis Plannings, Suivi, Équipes & réglages. Noms revus : « Demandes » → « Absences » (« Mes absences »
  pour un lecteur), « Souhaits » → « Mes souhaits » pour un lecteur, « Compta » → « Paie du mois », « Réel 2026 » →
  « Réalisé », « Planning types » → « Roulements », « Programmation » → « Programme opératoire » (rangé avec les
  plannings), « Vue d’ensemble » → « Tableau de bord », « Historique » → « Journal des modifications », « Droits
  d’accès » → « Comptes et droits » (`libelleOnglet`). Identifiants d’onglet inchangés.
- Étape 7a — bandeau « Mes compteurs » en tête de « Mon planning » (IADE) : congés payés disponibles (et en attente),
  heures sup. ou complémentaires à récupérer (majorées, et réelles), jours fériés à récupérer ; lien vers le détail
  dans « Mon contrat » (`compteursPersonnels`).
- Étape 7b — module `packages/domain/src/compteurs` (paramètres légaux par défaut, `PARAMETRES_COMPTEURS`) :
  - congés payés en **deux soldes**, choix du cabinet : les jours acquis du 1er juin N-1 au 31 mai N se prennent
    jusqu’au 31 mai N+1, la période en cours s’accumule à côté ; les jours posés partent d’abord du premier solde, le
    surplus est pris par anticipation (`soldeCp`). Remplace « acquis − pris de la période en cours » de l’ancienne
    appli dans « Mon contrat », le bandeau et l’aperçu du formulaire de congé ;
  - acquisition réduite par les arrêts maladie (20 j ouvrés par an au lieu de 25, loi du 22/04/2024) et les congés sans
    solde, lus dans la fiche horaire du planning réel puis dans les demandes validées (`acquisitionCp`) ;
  - jours de fractionnement (+1 de 3 à 5 jours ouvrables du congé principal posés du 1er novembre au 30 avril, +2 à
    partir de 6) (`fractionnementCp`) ;
  - contingent annuel d’heures sup. (220 h, temps plein) : jauge, alerte à 80 %, repos obligatoire de 50 % au-delà
    (cabinet de 20 salariés au plus) (`contingentHeures`) ;
  - « Mon contrat » : détail des mouvements de congés (acquisitions, retenues, fractionnement, jours posés par mois).
    `compteursPersonnels` passe de `paie` à `compteurs`.
- Étape 7c — abonnement à l’agenda : chacun crée dans « Mon planning » un lien privé et révocable (`/api/agenda/<jeton>.ics`,
  jeton haché en base, table `agenda_jetons`) que son agenda relit tout seul (12 semaines à partir de la semaine
  dernière). L’export .ics ponctuel reste. Le lien ne fonctionne qu’une fois l’application en ligne.
- Étape 7c — bourse aux échanges (`packages/domain/src/demandes/bourse.ts`) : un créneau peut être offert à toute
  l’équipe ; le premier collègue qui le reprend donne un de ses créneaux en retour (contrôles d’un échange nominatif).
  Un échange nominatif déposé par la personne attend l’accord du collègue (« J’accepte » / « Je refuse ») avant la
  décision du cadre ; un échange déposé par un cadre n’attend pas. La personne retire sa proposition tant qu’elle n’est
  pas décidée. Routes `/api/echanges/:id/reprise`, `/reponse`, `DELETE /api/echanges/:id`. Les échanges existants
  restent valables (champs `ouvert` et `accord` facultatifs).
- Étape 7c — tableau d’équité (cadres IADE, « Tableau de bord ») : heures faites hors roulement sur 12 mois
  glissants, ramenées à un temps plein, écarts de plus de 20 % à la moyenne signalés (`equiteHorsRoulement`).
- Étape 7c — onglet « À traiter » en tête du groupe Suivi, avec pastille du nombre, à la place de « Alertes » (même
  identifiant) : échanges qu’on vous propose, demandes d’absence et échanges à décider, postes sans IADE des 7
  prochains jours, puis les alertes de l’équipe IADE. Ouvert aussi aux lecteurs IADE et MAR (`aTraiter`).
- Étape 7d — carte de la répartition automatique des IADE en tête de « Conformité » (cadres IADE), portée de
  `autoIadeCardHtml` (js/04) : bilan de la semaine (postes sans IADE, horaires à adapter, même chirurgien deux jours
  de suite), volant de remplacement à poser en priorité le lundi et le mardi, jours par spécialité et par IADE sur le
  trimestre (`carteRepartition`, `packages/domain/src/edition/repartition.ts`).
- Étape 7e — ajustement du roulement dans « Conformité » (cadres IADE), porté de `roulAdjCardHtml` et
  `volantCardHtml` (js/04) : sur demande, bilan de l’année avec les horaires souples et journées partagées comparé aux
  jours fixes du tableau (postes sans IADE, 16H tenus jusqu’à 18 h, horaires à adapter, journées partagées), volant de
  remplacement par mois et par priorité avec les dates, repère des congés de l’équipe en équivalent temps plein
  (`bilanRoulement`, `packages/domain/src/edition/roulement.ts` ; calcul `roulSimulate` du moteur, environ 0,2 s).
- Étape 7f — fiche horaire à partir du 3 janvier 2028 (après le planning réel) : chaque case se déduit du planning du
  mois (horaire et heures, 16H tenu jusqu’à 18 h, heures en salle hors roulement, absences, fériés), comme l’ancienne
  appli (`ficheApresReel`, `packages/domain/src/paie/fiche-planning.ts`). Elle était vide jusqu’ici. Web et API
  construisent le planning avec `creerPlanningComplet`. Caractérisation : fiches de janvier et février 2028 ajoutées
  à `tools/caracterisation/paie-legacy.mjs` (identiques à l’ancien code).
- Étape 7g — restauration d’une sauvegarde (cadres IADE, carte « Sauvegarde » du journal des modifications) : aperçu
  du fichier choisi, puis remplacement du planning (modifications, demandes, échanges, souhaits, vacations MAR,
  corrections de fiche) et de la paie. Comptes, droits, journal et planning réel ne changent pas. Le serveur garde
  l’état d’avant (une copie) : « Annuler la dernière restauration » le remet en place. Lecture et contrôle du fichier :
  `lireSauvegarde` (`packages/domain/src/exports/sauvegarde.ts`) ; routes `GET|POST /api/sauvegarde/restauration`
  et `POST /api/sauvegarde/restauration/annulation`.
- Étape 8a — onglet « Comptes et droits » (cadres IADE), qui annonçait jusqu’ici une prochaine étape : comptes des
  trois équipes (IADE, MAR, bloc) avec leurs droits, l’état du mot de passe et une alerte « hors planning » quand le
  nom ne correspond à personne du planning ; fiche (nom, identifiant, coordonnées, date d’entrée et ancienneté reprise
  des IADE), mot de passe saisi ou tiré par le serveur (affiché une seule fois), ajout avec identifiant proposé,
  retrait confirmé. L’ancienne appli n’éditait ici que l’équipe du bloc. Logique : `groupesComptes`,
  `identifiantPropose` (`packages/domain/src/comptes/ecran.ts`) ; l’API `/api/personnes` existait déjà.
- Étape 8b — onglet « Équipe chirurgicale » (éditeurs) : chirurgiens par spécialité, spécialité modifiable, congés
  des chirurgiens qui ferment leurs créneaux (sauf la salle 11, une salle d’orthopédie et une de digestif), annulables.
  Congés et spécialités n’étaient jusqu’ici pas enregistrés : nouvelles clés `chirVacances` et `specialitesChir` de
  `DonneesPlanning` (sans migration), reprises par `etatDepuisDonnees`, la sauvegarde et la restauration ; routes
  `POST|DELETE /api/planning/chirurgiens/conges` et `PUT /api/planning/chirurgiens/specialite`, journalisées
  (`packages/domain/src/edition/chirurgiens.ts`). Le changement de spécialité est désormais journalisé, ce que
  l’ancienne appli ne faisait pas. Titres de spécialité en couleur d’encre (contraste insuffisant de quatre couleurs).
- Étape 8c — onglet « Légende » (tous les comptes) : secteurs, rôles, fériés, signes des demandes dans les menus,
  échanges validés, postes non pourvus et repères des éditeurs, codes horaires. Contenu repris de la section
  `view-legende` de index.html et de `renderReqSignLegend` / `renderHorairesLegend` (js/09), dans
  `packages/domain/src/ecrans/legende.ts` ; les exemples sont dessinés avec les composants des écrans et leurs
  libellés actuels (« IADE à attribuer », repères), et non plus avec les styles de l’ancienne appli.
- Étape 8d — onglet « Réalisé » (éditeurs) : le tableur « PLANNING 2026 » semaine par semaine, en lecture seule,
  avec les colonnes du tableur, les créneaux non tenus (nom barré), les absences IADE pour les cadres IADE et le bilan
  des créneaux non tenus par chirurgien (`packages/domain/src/ecrans/realise.ts`). L’import du réel garde désormais
  les en-têtes de colonnes (`REEL26.cols` → `colonnes`) et ce bilan (`REEL26.leave` → `bilanChirurgiens`) :
  **relancer `pnpm --filter @planning/api reel:importer`** pour les avoir en base. Tous les onglets sont portés : le
  message « Cet écran sera repris à une prochaine étape » et la liste `PORTES` de la coquille sont retirés.
- Hébergement choisi : OVHcloud VPS-1 à Varsovie, Debian 13 (pas de centre français disponible) ; guide adapté
  (copie de la clé SSH depuis Windows).
- Étape 9 — mise en ligne sur un VPS (ADR 0003, `docs/mise-en-ligne.md`) : l'API sert l'appli web construite (`WEB_DIR`, retour
  à index.html), écoute sur `API_HOST`, lit l'adresse du client derrière un proxy (`TRUST_PROXY`) ; tentatives de
  connexion limitées (5 par identifiant, 50 par adresse, 15 minutes, réponse 429) ; en-têtes de sécurité (CSP,
  X-Frame-Options…) ; copie datée de la base sans arrêt (`pnpm --filter @planning/api sauvegarder`, `VACUUM INTO`) ;
  script racine `pnpm production`. Dossier `deploy/` : Caddyfile (HTTPS, HSTS), services systemd de l'API et de la
  sauvegarde nocturne (3 h, 30 copies), script `mettre-a-jour.sh`.

- À la connexion, un lecteur arrive sur « Mon planning » et un éditeur sur « Bloc général » (`ongletInitial`) ;
  l'ancienne appli ouvrait toujours « Bloc général ».
- Mots de passe : argon2id côté serveur au lieu de SHA-256 dans le navigateur ; les empreintes SHA-256 de l'ancienne
  appli restent acceptées une fois puis sont converties, sauf celles des mots de passe de démonstration (« demo »).
- Mot de passe choisi : 8 caractères au moins (l'ancienne appli acceptait tout mot de passe non vide).
- Coordonnées personnelles visibles seulement par les éditeurs et par la personne elle-même.
- Il reste toujours au moins un éditeur : le dernier ne peut ni perdre ses droits ni être retiré.
- Pas d'envoi de courriel (« Envoyer identifiant », réinitialisation) : le mot de passe temporaire est renvoyé une
  seule fois à l'éditeur, à transmettre par un canal sûr.
- Demandes, souhaits, échanges : un lecteur dépose pour lui-même ; l'éditeur de la profession pour son équipe
  (l'ancienne appli laissait choisir n'importe quel nom). Une demande en attente peut être retirée par la personne.
  Une date de fin antérieure au début est refusée.
- Validation d'un congé qui laisse des postes sans IADE : le serveur refuse (409, postes listés) sans confirmation
  explicite (`forcer`), au lieu du double clic de l'ancienne appli.
- Soldes de départ des heures au 30/09/2026 : saisis en base par les cadres IADE (« Mon contrat ») au lieu d'être écrits
  dans le code (`OT_DEPART`) ; un IADE ne voit que son compteur.
- Clôture d'un mois : confirmation dans la page au lieu d'une boîte de dialogue ; seuls les cadres IADE clôturent.
- Vacations MAR : les OFF du jour se cochent dans une liste de cases au lieu d'une liste à sélection multiple ; la
  quotité d'un MAR doit être un entier de 10 à 100 % (l'ancienne appli remplaçait toute saisie invalide par 100).
- Équipe MAR : tableau (statut, quotité, Cœur) ; les coordonnées et les droits restent dans la gestion des comptes.
- Agenda : le fichier .ics est enregistré tel quel (l'ancienne appli l'emballait dans un .zip, faute de pouvoir
  enregistrer un .ics sur sa plateforme) ; les fichiers sont téléchargés par le navigateur.
- Historique : tenu par le serveur (table `journal`) au lieu de 500 entrées gardées dans le navigateur ; le serveur
  n'envoie que les catégories visibles par le mode.
- Tutoriel : une étape ouvre son onglet au lieu d'encadrer un élément de l'écran ; la progression (visites vues,
  astuces lues) reste gardée sur l'appareil, par compte.

### Corrigé

- Jours fériés à récupérer : l’ancienne appli repartait de zéro chaque 1er janvier (un férié de décembre récupéré en
  janvier restait dû et rendait l’année suivante négative). Le solde positif de l’année précédente est reporté, un an
  au plus, à partir de 2026 (`ferieRecupSolde`) ; `ferieRecupYear` garde le calcul d’origine, caractérisé.
- Import 2027 : les absences de l'onglet « Congés » passent par la table des IADE comme les autres colonnes
  (« Cyndie » → CINDY ; le script Python donnait CYNDIE).
- E2E sous Windows : Playwright arrête ses serveurs avec `taskkill` ; si System32 manque au PATH, l'arrêt échouait
  en silence, `pnpm test:e2e` attendait le délai maximal puis échouait, et l'API (port 3100) et `vite preview`
  (port 4173) restaient allumés. `playwright.config.ts` ajoute System32 au PATH si besoin.

### Retiré

- Docker : `docker-compose.yml`, `apps/*/Dockerfile`, `.dockerignore` et variables PostgreSQL de `.env.example`.
- Coordonnées personnelles des IADE (`IADE_CONTACTS`, `applyIadeContacts`) : non reprises dans le dépôt, à saisir en base.
- Créneaux vacants d'exemple de l'onglet Échanges (`VACANTS_EXEMPLE`) et congés « déjà connus »
  (`KNOWN_LEAVES`, `KNOWN_CHIR_VACANCES`) : données d'exemple ou réelles, non reprises dans le dépôt.
- Enregistrement sur l'appareil et synchronisation entre éditeurs (`SYNC_DOMAINS`, fusion à trois voies, conflits) :
  le serveur fait foi et sérialise les écritures. Nettoyage des données de démonstration (`applyDataCleanup`, accès
  « Demo ») : sans objet.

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
- L'onglet « Demandes » est masqué au MAR référent (`updateTabVisibility`), qui ne peut donc pas y valider les
  demandes MAR ; comportement repris tel quel (l'API accepte sa décision).
- Le nombre de souhaits par personne compte tous les mois, pas seulement celui du recueil.

### Reporté

- Congés connus des chirurgiens de l’ancienne appli (`KNOWN_CHIR_VACANCES`, janvier-février 2027, dans la période
  du planning réel) : non repris.
- Convention collective : étape à part, à décider.
