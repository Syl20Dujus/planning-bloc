/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures JSON générées, lues sans typage */
/**
 * Écrans de l'étape 5 : caractérisation du planning du mois (js/10 `pmData`) et des onglets visibles
 * (js/09 `updateTabVisibility`) contre l'ancien code exécuté sur le scénario synthétique
 * (tools/caracterisation/ecrans-legacy.mjs), puis tests unitaires de « Mon planning » et des vues de salles.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const o = lire('./__fixtures__/ecrans-legacy.json').sorties;
const plain = (v: unknown): any => JSON.parse(JSON.stringify(v));

const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: S.OVERRIDES,
  exchanges: S.EXCHANGES,
  leaveRequests: S.LEAVE_REQUESTS,
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: S.MAR_EXTRA,
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
let pl: P.Planning;
beforeAll(() => {
  pl = P.creerPlanning(etat);
});

describe('planning du mois (caractérisation de pmData)', () => {
  it.each(o.pmData as [P.Mode, number, number, P.EquipePm, unknown][])(
    '%s %i-%i %s',
    (role: P.Mode, y: number, m: number, team: P.EquipePm, attendu: unknown) => {
      expect(plain(P.pmData(pl, y, m, team, { editeur: P.estEditeur(role) }))).toEqual(attendu);
    },
  );
  it('abréviations des salles', () => {
    for (const [label, abr] of o.pmRoomAbbr) expect(P.pmRoomAbbr(label)).toBe(abr);
  });
  it('statuts et vacations MAR repris de js/08', () => {
    expect(o.marStatuts.map(([n]: [string]) => [n, P.marStatut(n)])).toEqual(o.marStatuts);
    expect(P.MAR_VACATIONS.map(({ key, label, group }) => ({ key, label, group }))).toEqual(o.marVacations);
  });
  it('totaux et résumé', () => {
    expect(P.pmTotText({ team: 'iade' }, 109.25, 1)).toBe('109h15');
    expect(P.pmTotText({ team: 'iade' }, 0, 1)).toBe('—');
    expect(P.pmTotText({ team: 'mar' }, 3, 1)).toBe('3');
    expect(P.pmTotText({ team: 'mar' }, 0, 0)).toBe('—');
    const iade = P.pmData(pl, 2027, 0, 'iade');
    expect(P.pmResume(iade)).toMatch(/^\d+ IADE · 20 jours ouvrés · 1 férié\(s\) · planning réel 2027/);
    expect(P.pmResume(P.pmData(pl, 2027, 0, 'mar'))).toContain('(MAR encore notés « MAR n »)');
    expect(P.pmResume(P.pmData(pl, 2026, 1, 'mar'))).not.toContain('MAR n');
    const apres = P.pmData(pl, 2028, 1, 'mar');
    expect(P.pmResume(apres)).toContain('sans roulement MAR');
    expect(P.pmResume(P.pmData(pl, 2028, 1, 'iade'))).toMatch(/jours ouvrés$/);
    expect(P.moisLabel('2027-01')).toBe('janvier 2027');
  });
  it('hors planning réel : horaires du roulement, absences, volant', () => {
    const vide = P.creerPlanning({
      ...P.ETAT_VIDE,
      leaveRequests: [
        {
          id: 1,
          role: 'iade',
          name: 'Sylvain',
          type: 'Congé annuel',
          debut: '2028-02-07',
          fin: '2028-02-08',
          status: 'validé',
        },
        {
          id: 2,
          role: 'iade',
          name: 'Nadia',
          type: 'Formation',
          debut: '2028-02-09',
          fin: '2028-02-09',
          status: 'validé',
        },
        {
          id: 3,
          role: 'mar',
          name: 'Wolter',
          type: 'Jour off',
          debut: '2028-02-10',
          fin: '2028-02-10',
          status: 'validé',
        },
        {
          id: 4,
          role: 'mar',
          name: 'Mas',
          type: 'Arrêt maladie',
          debut: '2028-02-10',
          fin: '2028-02-10',
          status: 'validé',
        },
      ],
      marExtra: { '2028-02-08': { astreinteOp: 'Chessa', csJournee: 'Landi', off: ['Perez'] } },
    });
    const d = P.pmData(vide, 2028, 1, 'iade', { editeur: true });
    expect(d.real).toBe(false);
    expect(d.foot.map((f) => f.label)).toEqual(['IADE présents', 'Postes sans IADE']);
    const ligne = (n: string) => d.rows.find((r) => r.name === n)!;
    const jour = (n: number) => d.days.findIndex((x) => x.n === n);
    expect(ligne('Sylvain').cells[jour(7)]).toMatchObject({ k: 'abs', t: 'CA' });
    expect(ligne('Nadia').cells[jour(9)]).toMatchObject({ k: 'abs', t: 'FO' });
    expect(d.rows.some((r) => r.cells.some((c) => /^(14H|16H|18H|20H|11H45)$/.test(c.k)))).toBe(true);
    const mar = P.pmData(vide, 2028, 1, 'mar');
    const lm = (n: string) => mar.rows.find((r) => r.name === n)!;
    expect(lm('Chessa').cells[jour(8)]).toMatchObject({ k: 'ast', t: 'AO' });
    expect(lm('Landi').cells[jour(8)]).toMatchObject({ k: 'cs', t: 'CS' });
    expect(lm('Perez').cells[jour(8)]).toMatchObject({ k: 'off' });
    expect(lm('Wolter').cells[jour(10)]).toMatchObject({ k: 'off' });
    expect(lm('Mas').cells[jour(10)]).toMatchObject({ k: 'abs', t: 'AM' });
    expect(lm('Chessa').tot[1]).toBe(1);
  });
});

describe('onglets', () => {
  it.each(o.onglets as [P.Mode, string[]][])(
    '%s (caractérisation de updateTabVisibility)',
    (mode, attendus) => {
      // mêmes onglets que l'ancienne appli ; l'ordre suit désormais les groupes de la barre (« Moi » d'abord).
      // Écart voulu (étape 7c) : « À traiter » (ex-Alertes) s'ouvre aussi aux lecteurs, pour les échanges proposés.
      const visibles = P.ongletsVisibles(mode);
      const ajout = mode === 'lecteur_iade' || mode === 'lecteur_mar' ? ['alertes'] : [];
      expect([...visibles].sort()).toEqual([...attendus, ...ajout].sort());
      const ordre = P.ONGLETS.map((x) => x.id as string);
      expect(visibles).toEqual([...visibles].sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b)));
    },
  );
  it('libellés, groupes et secteurs', () => {
    expect(P.ONGLETS).toHaveLength(26);
    for (const g of Object.keys(P.GROUPES_ONGLETS)) expect(P.ONGLETS.some((x) => x.groupe === g)).toBe(true);
    // un onglet par groupe d'affilée : la barre affiche les groupes l'un après l'autre
    const groupes = P.ONGLETS.map((x) => x.groupe).filter((g, i, t) => i === 0 || t[i - 1] !== g);
    expect(groupes).toEqual(Object.keys(P.GROUPES_ONGLETS));
    expect(P.libelleOnglet('conges', 'lecteur_iade')).toBe('Mes absences');
    expect(P.libelleOnglet('souhaits', 'lecteur_mar')).toBe('Mes souhaits');
    expect(P.libelleOnglet('conges', 'editeur_iade1')).toBe('Absences');
    expect(P.libelleOnglet('souhaits', 'editeur_mar')).toBe('Souhaits');
    expect(P.libelleOnglet('compta', 'editeur_iade2')).toBe('Paie du mois');
    expect(P.secteurDeOnglet('crori')).toBe('crori');
    expect(P.secteurDeOnglet('bloc')).toBe('bloc');
    expect(P.secteurDeOnglet('vueglobale')).toBeNull();
  });
  it('onglet initial : le bloc pour un éditeur, son planning pour un lecteur', () => {
    expect(P.ongletInitial('editeur_iade1')).toBe('bloc');
    expect(P.ongletInitial('editeur_bloc')).toBe('bloc');
    expect(P.ongletInitial('lecteur_iade')).toBe('monplanning');
    expect(P.ongletInitial('lecteur_mar')).toBe('monplanning');
  });
  it('barre basse : trois onglets visibles au plus, selon le mode', () => {
    const modes: P.Mode[] = [
      'lecteur_iade',
      'editeur_iade1',
      'editeur_iade2',
      'lecteur_mar',
      'editeur_mar',
      'editeur_bloc',
      'lecteur_bloc',
    ];
    for (const m of modes) {
      const p = P.ongletsPrincipaux(m);
      expect(p.length).toBeLessThanOrEqual(3);
      for (const id of p) expect(P.ongletsVisibles(m)).toContain(id);
      expect(p).toContain(P.ongletInitial(m));
    }
    expect(P.ongletsPrincipaux('lecteur_iade')).toEqual(['monplanning', 'planningmois', 'conges']);
    expect(P.ongletsPrincipaux('editeur_iade1')).toEqual(['bloc', 'planningmois', 'monplanning']);
  });
});

describe('Mon planning', () => {
  const base = P.creerPlanning({
    ...P.ETAT_VIDE,
    souhaits: [{ name: 'Carol', date: '2028-02-09', type: 'Repos souhaité', status: 'accepté' }],
    leaveRequests: [
      {
        id: 1,
        role: 'iade',
        name: 'Sylvain',
        type: 'Congé annuel',
        debut: '2028-02-08',
        fin: '2028-02-08',
        status: 'validé',
      },
      {
        id: 2,
        role: 'mar',
        name: 'Mas',
        type: 'Congé annuel',
        debut: '2028-02-09',
        fin: '2028-02-09',
        status: 'validé',
      },
    ],
    exchanges: [
      {
        id: 1,
        role: 'iade',
        status: 'validé',
        from: 'Nadia',
        to: 'Alex',
        dateFrom: '2028-02-10',
        codeFrom: '18H',
        dateTo: '2028-02-11',
        codeTo: '18H',
      },
    ],
    marExtra: { '2028-02-08': { astreinteOp: 'Mas', off: ['Mas'], _ex: { astreinteOp: 'Wolter' } } },
  });

  it('semaine du lundi au dimanche, avec décalage', () => {
    const w = P.mpWeekDates('2028-02-10');
    expect(w.map((x) => x.iso)).toEqual([
      '2028-02-07', '2028-02-08', '2028-02-09', '2028-02-10', '2028-02-11', '2028-02-12', '2028-02-13',
    ]); // prettier-ignore
    expect(w[0]!.key).toBe('lundi');
    expect(P.mpWeekDates('2028-02-13', -1)[0]!.iso).toBe('2028-01-31');
  });

  it('IADE : horaires, absences, échanges, repos, week-end et total', () => {
    const s = P.semaineIade(base, 'Sylvain', P.mpWeekDates('2028-02-07'))!;
    const kinds = s.jours.map((j) => j.contenu.kind);
    expect(kinds[1]).toBe('absence');
    expect(kinds.slice(5)).toEqual(['weekend', 'weekend']);
    expect(kinds.filter((k) => k === 'horaire' || k === 'repos').length).toBe(4);
    const travaille = s.jours.filter((j) => j.contenu.kind === 'horaire');
    expect(s.total).toBeGreaterThan(0);
    for (const j of travaille) if (j.contenu.kind === 'horaire') expect(j.contenu.info).not.toBeNull();
    expect(s.contrat).toBeGreaterThan(0);
    const nadia = P.semaineIade(base, 'Nadia', P.mpWeekDates('2028-02-07'))!;
    expect(nadia.jours[3]!.contenu).toMatchObject({ kind: 'cede', with: 'Alex', code: '18H' });
    const alex = P.semaineIade(base, 'Alex', P.mpWeekDates('2028-02-07'))!;
    expect(alex.jours[3]!.contenu).toMatchObject({
      kind: 'horaire',
      echange: { type: 'repris', with: 'Nadia' },
    });
    expect(alex.jours[4]!.contenu).toMatchObject({ kind: 'cede', with: 'Nadia' });
    const carol = P.semaineIade(base, 'Carol', P.mpWeekDates('2028-02-07'))!;
    expect(carol.jours[2]!.souhait?.type).toBe('Repos souhaité');
    expect(P.semaineIade(base, 'Inconnu', P.mpWeekDates('2028-02-07'))).toBeNull();
  });

  it('IADE au repos variable : selon les besoins', () => {
    const flex = P.IADE_TEAM.find((p) => p.flexRepos)!;
    const s = P.semaineIade(base, flex.name, P.mpWeekDates('2028-02-07'))!;
    expect(s.jours.some((j) => j.contenu.kind === 'variable')).toBe(true);
  });

  it('IADE pendant le planning réel', () => {
    const s = P.semaineIade(pl, 'Sylvain', P.mpWeekDates('2026-02-02'))!;
    const reel = s.jours[1]!.contenu;
    expect(reel).toMatchObject({ kind: 'reel', a: 465, d: 1080, code: '18H' });
    const nadia = P.semaineIade(pl, 'Nadia', P.mpWeekDates('2026-02-02'))!;
    expect(nadia.jours[3]!.contenu).toEqual({ kind: 'absence', label: expect.any(String) });
    const alex = P.semaineIade(pl, 'Alex', P.mpWeekDates('2026-03-02'))!;
    expect(alex.jours[0]!.contenu).toEqual({ kind: 'repos' });
    const ext = P.semaineIade(pl, 'Natacha', P.mpWeekDates('2026-01-05'))!;
    expect(ext.jours.some((j) => j.contenu.kind === 'non-renseigne' || j.contenu.kind === 'reel')).toBe(true);
  });

  it('fériés IADE', () => {
    const s = P.semaineIade(base, 'Sylvain', P.mpWeekDates('2028-05-01'))!;
    expect(s.jours[0]!.contenu).toMatchObject({ kind: 'ferie', ferie: expect.any(String) });
    expect(P.ferieStatusIade({ repos: [] }, '2028-05-06')).toEqual({ type: 'recup', weekend: true });
    expect(P.ferieStatusIade({ repos: ['lundi'] }, '2028-05-01')).toEqual({ type: 'recup' });
    expect(P.ferieStatusIade({ repos: [], flexRepos: true }, '2028-05-01')).toEqual({ type: 'variable' });
    expect(P.ferieStatusIade({ repos: ['mardi'] }, '2028-05-01')).toEqual({ type: 'repos_ferie' });
  });

  it('MAR : vacations, OFF, absences, salles', () => {
    const s = P.semaineMar(base, 'Mas', P.mpWeekDates('2028-02-07'))!;
    expect(s.jours[1]!.contenu).toMatchObject({
      off: true,
      vacations: [{ label: 'Astreinte op', echange: true }],
      vide: false,
    });
    expect(s.jours[2]!.contenu.absence).toBe('Congé annuel');
    expect(s.jours[6]!.contenu.vide).toBe(true);
    expect(P.semaineMar(base, 'Inconnu', P.mpWeekDates('2028-02-07'))).toBeNull();
    const ferie = P.semaineMar(base, 'Mas', P.mpWeekDates('2028-05-01'))!;
    expect(ferie.jours[0]!.contenu.ferie).toBeTruthy();
  });

  it('affectations en salle', () => {
    const avec = P.creerPlanning({
      ...P.ETAT_VIDE,
      overrides: [
        { id: 1, sector: null, roomId: 's3', weekday: 'mardi', demi: 'matin', parity: P.parityFromDate(P.parseIsoDate('2028-02-08')), effectiveFrom: '2028-02-01', chir: 'Berges', staff: 'Wolter', staffType: 'mar' },
        { id: 2, sector: null, roomId: 's3', weekday: 'mardi', demi: 'apresmidi', parity: P.parityFromDate(P.parseIsoDate('2028-02-08')), effectiveFrom: '2028-02-01', chir: 'Berges', staff: 'Wolter', staffType: 'mar' },
        { id: 3, sector: null, roomId: 'coro1', weekday: 'mardi', demi: 'apresmidi', parity: P.parityFromDate(P.parseIsoDate('2028-02-08')), effectiveFrom: '2028-02-01', chir: 'Texte libre', staff: 'Wolter', staffType: 'mar' },
      ],
    }); // prettier-ignore
    const a = P.mpAssignments(avec, 'Wolter', { key: 'mardi', iso: '2028-02-08' });
    expect(a.find((x) => x.room.id === 's3')).toMatchObject({
      creneau: 'Matin + après-midi',
      chirTxt: 'Dr Berges',
    });
    expect(a.find((x) => x.room.id === 'coro1')).toMatchObject({
      creneau: 'Après-midi',
      chirTxt: 'Texte libre',
    });
    expect(P.mpAssignments(avec, 'Wolter', { key: 'samedi', iso: '2028-02-12' })).toEqual([]);
  });
});

describe('vues de salles', () => {
  const vide = P.creerPlanning(P.ETAT_VIDE);
  it('cartes d’un secteur', () => {
    const j = P.jourSalles(vide, '2028-02-08', 'matin', 'bloc');
    expect(j.kind).toBe('jour');
    if (j.kind !== 'jour') return;
    expect(j.cartes.map((c) => c.room.id)).toEqual(P.sallesDuSecteur('bloc').map((r) => r.id));
    expect(j.cartes.some((c) => c.specialite)).toBe(true);
    const coro = P.jourSalles(vide, '2028-02-08', 'matin', 'crori');
    if (coro.kind === 'jour') expect(coro.cartes.every((c) => c.specialite === null)).toBe(true);
    expect(P.jourSalles(vide, '2028-02-12', 'matin', 'bloc')).toEqual({ kind: 'weekend' });
    expect(P.jourSalles(vide, '2028-05-01', 'matin', 'bloc')).toMatchObject({ kind: 'ferie' });
    expect(P.libelleSemaine('2028-02-08')).toMatch(/^Semaine (paire|impaire) · mardi 8 février$/);
  });
  it('postes à pourvoir et personnes connues', () => {
    const j = P.jourSalles(pl, '2027-01-05', 'matin', 'bloc');
    if (j.kind !== 'jour') throw new Error('jour attendu');
    expect(j.cartes.every((c) => typeof c.manquant === 'boolean')).toBe(true);
  });
  it('planning global du jour', () => {
    const j = P.vueGlobaleJour(vide, '2028-02-08', 'C');
    expect(j.kind).toBe('jour');
    if (j.kind === 'jour') expect(j.lignes).toHaveLength(P.ROOMS.length);
    expect(P.vueGlobaleJour(vide, '2028-02-12', 'C')).toMatchObject({ kind: 'weekend' });
    expect(P.vueGlobaleJour(vide, '2028-05-01', 'C')).toMatchObject({ kind: 'ferie' });
    expect(P.vueGlobaleJour(vide, '2028-02-21', 'C').vacances).toBeTruthy();
  });
  it('planning global de la semaine', () => {
    const s = P.vueGlobaleSemaine(vide, '2028-05-03', 'C');
    expect(s.jours).toHaveLength(7);
    expect(s.lignes).toHaveLength(P.ROOMS.length);
    const l = s.lignes[0]!;
    expect(l.cases[0]).toEqual({ kind: 'ferie' });
    expect(l.cases[5]).toEqual({ kind: 'weekend' });
    expect(l.cases[2]).toMatchObject({ kind: 'jour' });
  });
});
