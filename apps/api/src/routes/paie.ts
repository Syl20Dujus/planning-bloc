/**
 * Paie des IADE (étape 6b) : planning réel importé, compteur d'heures (écritures, soldes de départ), clôture des mois,
 * visas des relevés, corrections de la fiche horaire. Les cadres IADE voient et modifient tout ; un IADE lecteur ne
 * reçoit que ses propres écritures, son solde de départ et ses visas ; les autres comptes ne reçoivent rien.
 * Le serveur rejoue les règles du paquet métier : le navigateur n'envoie que l'intention.
 */
import type { FastifyInstance } from 'fastify';
import {
  FICHE_ORDER,
  IADE_TEAM,
  PAIE_VIDE,
  PaieImpossible,
  ajouterEcriture,
  corrigerFiche,
  creerPaie,
  creerPlanningComplet,
  estEditeurIade,
  fixerSoldeDepart,
  professionDuMode,
  supprimerEcriture,
  type DonneesPaie,
  type IsoDate,
  type PersonnePaie,
} from '@planning/domain';
import type { Base } from '../db/client.js';
import { personnes, type Personne } from '../db/schema.js';
import {
  ClotureMois,
  CorrectionFiche,
  NouvelleEcriture,
  ParamIdEcriture,
  ParamMois,
  SoldeDepart,
  Visa,
} from '../schemas.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion, valider } from './outils.js';

/** Date d'entrée et reprise d'ancienneté d'un IADE, tirées de sa fiche en base. */
export interface EntreeIade {
  readonly dateEntree: IsoDate | '';
  readonly anciennetePrecedente: number;
}

/** Équipe IADE de référence complétée des fiches en base (date d'entrée, reprise d'ancienneté). */
export async function equipePaie(db: Base): Promise<PersonnePaie[]> {
  const fiches = await db
    .select({ nom: personnes.nom, dateEntree: personnes.dateEntree, reprise: personnes.anciennetePrecedente })
    .from(personnes);
  const parNom = new Map(fiches.map((f) => [f.nom, f]));
  return IADE_TEAM.map((p) => {
    const f = parNom.get(p.name);
    if (!f) return p;
    return {
      ...p,
      dateEntree: (f.dateEntree || p.dateEntree) as IsoDate | '',
      anciennetePrecedente: f.reprise,
    };
  });
}

/** Ce que voit un compte des données de paie. */
export function vuePaie(paie: DonneesPaie, moi: Pick<Personne, 'mode' | 'nom'>): DonneesPaie {
  if (estEditeurIade(moi.mode)) return paie;
  if (professionDuMode(moi.mode) !== 'iade') return PAIE_VIDE;
  const n = moi.nom;
  const solde = paie.soldesDepart[n];
  return {
    ecritures: paie.ecritures.filter((e) => e.name === n),
    soldesDepart: solde === undefined ? {} : { [n]: solde },
    clotures: {},
    visas: Object.fromEntries(
      Object.entries(paie.visas).map(([ym, v]) => [ym, v[n] ? { [n]: v[n] } : {}]),
    ) as DonneesPaie['visas'],
  };
}

const exigerCadreIade = (req: Parameters<typeof exigerConnexion>[0]) => {
  const moi = exigerConnexion(req);
  if (!estEditeurIade(moi.mode)) throw new ErreurHttp(403, 'Réservé aux éditeurs Cadre IADE 1/2.');
  return moi;
};

function metier<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof PaieImpossible) throw new ErreurHttp(409, e.message);
    throw e;
  }
}

export function routesPaie(app: FastifyInstance, db: Base, magasin: Magasin, maintenant: () => Date): void {
  const { lire, ecrire, enSerie, lirePaie, ecrirePaie } = magasin;

  /** Réponse commune : la paie vue par le compte et les dates d'entrée qu'il peut voir. */
  const reponse = async (paie: DonneesPaie, moi: Personne) => {
    const equipe = await equipePaie(db);
    const voitTout = estEditeurIade(moi.mode);
    const entrees: Record<string, EntreeIade> = {};
    for (const p of equipe)
      if (voitTout || p.name === moi.nom)
        entrees[p.name] = {
          dateEntree: p.dateEntree,
          anciennetePrecedente: Number(p.anciennetePrecedente ?? 0),
        };
    return { paie: vuePaie(paie, moi), entrees };
  };

  app.get('/api/reel', async (req) => {
    exigerConnexion(req);
    return { reel: await magasin.lireReel() };
  });

  app.get('/api/paie', async (req) => {
    const moi = exigerConnexion(req);
    return reponse(await lirePaie(), moi);
  });

  app.post('/api/paie/ecritures', async (req) => {
    const moi = exigerCadreIade(req);
    const x = valider(NouvelleEcriture, req.body);
    return enSerie(async () => {
      const paie = await lirePaie();
      const r = metier(() => ajouterEcriture(paie, x, IADE_TEAM));
      return reponse(await ecrirePaie(r.paie, moi, r.journal), moi);
    });
  });

  app.delete('/api/paie/ecritures/:id', async (req) => {
    const moi = exigerCadreIade(req);
    const { id } = valider(ParamIdEcriture, req.params);
    return enSerie(async () => {
      const paie = await lirePaie();
      const r = metier(() => supprimerEcriture(paie, id));
      return reponse(await ecrirePaie(r.paie, moi, r.journal), moi);
    });
  });

  app.put('/api/paie/soldes-depart', async (req) => {
    const moi = exigerCadreIade(req);
    const { name, solde } = valider(SoldeDepart, req.body);
    return enSerie(async () => {
      const paie = await lirePaie();
      const r = metier(() => fixerSoldeDepart(paie, name, solde, IADE_TEAM));
      return reponse(await ecrirePaie(r.paie, moi, r.journal), moi);
    });
  });

  /** Paie du serveur : planning complet (réel compris), équipe en base, horloge du serveur. */
  const paieServeur = async (paie: DonneesPaie) =>
    creerPaie(creerPlanningComplet(await magasin.etat(await lire())), paie, {
      equipe: await equipePaie(db),
      maintenant: maintenant(),
    });

  const ymEnMois = (ym: string) => [Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1] as const;

  app.post('/api/paie/clotures', async (req) => {
    const moi = exigerCadreIade(req);
    const [y, m] = ymEnMois(valider(ClotureMois, req.body).ym);
    return enSerie(async () => {
      const x = await paieServeur(await lirePaie());
      const r = metier(() => x.cloturer(y, m, moi.nom));
      return reponse(await ecrirePaie(r.paie, moi, r.journal), moi);
    });
  });

  app.delete('/api/paie/clotures/:ym', async (req) => {
    const moi = exigerCadreIade(req);
    const [y, m] = ymEnMois(valider(ParamMois, req.params).ym);
    return enSerie(async () => {
      const x = await paieServeur(await lirePaie());
      const r = metier(() => x.rouvrir(y, m));
      return reponse(await ecrirePaie(r.paie, moi, r.journal), moi);
    });
  });

  app.put('/api/paie/visas', async (req) => {
    const moi = exigerCadreIade(req);
    const { ym, name, vise } = valider(Visa, req.body);
    if (!IADE_TEAM.some((p) => p.name === name)) throw new ErreurHttp(409, 'IADE inconnu.');
    return enSerie(async () => {
      const r = (await paieServeur(await lirePaie())).viser(ym, name, vise);
      return reponse(await ecrirePaie(r.paie, moi, r.journal), moi);
    });
  });

  app.put('/api/planning/fiche', async (req) => {
    const moi = exigerCadreIade(req);
    const { date, name, saisie } = valider(CorrectionFiche, req.body);
    if (!IADE_TEAM.some((p) => p.name === name) && !FICHE_ORDER.includes(name))
      throw new ErreurHttp(409, 'Personne absente de la fiche horaire.');
    return enSerie(async () => {
      const donnees = await lire();
      const paie = await lirePaie();
      const c = metier(() => corrigerFiche(donnees.ficheCorrections, paie, date, name, saisie));
      if (!c) return { donnees };
      return { donnees: await ecrire(donnees, { ficheCorrections: c.corrections }, moi, c.journal) };
    });
  });
}
