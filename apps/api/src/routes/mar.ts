/**
 * Vacations MAR hors salles (astreintes, consultations, jours OFF) et profils MAR (étape 6c, js/08-mar.js).
 * Vacations et OFF : éditeurs MAR et cadres IADE, comme dans l'ancienne appli ; statut et quotité : MAR référent.
 * Le serveur rejoue la règle du paquet métier (pré-remplissage du week-end, repère d'échange effacé) et journalise.
 */
import type { FastifyInstance } from 'fastify';
import {
  MarImpossible,
  affecterVacationMar,
  estEditeurIade,
  estEditeurMar,
  fixerOffMar,
  fixerProfilMar,
  MAR_NAMES,
} from '@planning/domain';
import type { Personne } from '../db/schema.js';
import { OffMar, ProfilMar, VacationMar } from '../schemas.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion, valider } from './outils.js';

function exigerEditeurVacations(moi: Personne): void {
  if (!estEditeurMar(moi.mode) && !estEditeurIade(moi.mode))
    throw new ErreurHttp(403, 'Réservé au MAR référent et aux cadres IADE.');
}

/** Exécute une règle métier ; MarImpossible devient une erreur 400. */
function regle<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof MarImpossible) throw new ErreurHttp(400, e.message);
    throw e;
  }
}

export function routesMar(app: FastifyInstance, magasin: Magasin): void {
  const { lire, ecrire, enSerie } = magasin;

  app.post('/api/planning/mar/vacations', async (req) => {
    const moi = exigerConnexion(req);
    exigerEditeurVacations(moi);
    const v = valider(VacationMar, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = regle(() => affecterVacationMar(donnees.marExtra, v.date, v.cle, v.valeur));
      if (!r) return { donnees };
      return { donnees: await ecrire(donnees, { marExtra: r.marExtra }, moi, r.journal) };
    });
  });

  app.put('/api/planning/mar/off', async (req) => {
    const moi = exigerConnexion(req);
    exigerEditeurVacations(moi);
    const v = valider(OffMar, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = regle(() => fixerOffMar(donnees.marExtra, v.date, v.off, MAR_NAMES));
      if (!r) return { donnees };
      return { donnees: await ecrire(donnees, { marExtra: r.marExtra }, moi, r.journal) };
    });
  });

  app.put('/api/planning/mar/profils', async (req) => {
    const moi = exigerConnexion(req);
    if (!estEditeurMar(moi.mode)) throw new ErreurHttp(403, 'Réservé au MAR référent.');
    const v = valider(ProfilMar, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = regle(() => fixerProfilMar(donnees.marProfils, v.name, v.statut, v.quotite, MAR_NAMES));
      if (!r) return { donnees };
      return { donnees: await ecrire(donnees, { marProfils: r.marProfils }, moi, r.journal) };
    });
  });
}
