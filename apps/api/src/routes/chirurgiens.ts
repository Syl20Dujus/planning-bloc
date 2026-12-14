/**
 * Équipe chirurgicale (étape 8b, js/12 + formulaire de js/99) : congés des chirurgiens, qui ferment leurs créneaux,
 * et spécialités. Éditeurs seulement, comme l'onglet de l'ancienne appli ; le serveur rejoue la règle et journalise.
 */
import type { FastifyInstance } from 'fastify';
import {
  ChirurgienImpossible,
  ajouterCongeChirurgien,
  annulerCongeChirurgien,
  changerSpecialiteChirurgien,
  prochainId,
} from '@planning/domain';
import { CongeChirurgien, ParamConge, SpecialiteChirurgien } from '../schemas.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerEditeur, valider } from './outils.js';

/** Exécute une règle métier ; ChirurgienImpossible devient une erreur 400. */
function regle<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof ChirurgienImpossible) throw new ErreurHttp(400, e.message);
    throw e;
  }
}

export function routesChirurgiens(app: FastifyInstance, magasin: Magasin): void {
  const { lire, ecrire, enSerie } = magasin;

  app.post('/api/planning/chirurgiens/conges', async (req) => {
    const moi = exigerEditeur(req);
    const v = valider(CongeChirurgien, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const id = String(prochainId(donnees.chirVacances));
      const r = regle(() => ajouterCongeChirurgien(donnees.chirVacances, v, id));
      return { donnees: await ecrire(donnees, { chirVacances: r.chirVacances }, moi, r.journal) };
    });
  });

  app.delete('/api/planning/chirurgiens/conges/:id', async (req) => {
    const moi = exigerEditeur(req);
    const { id } = valider(ParamConge, req.params);
    return enSerie(async () => {
      const donnees = await lire();
      const r = regle(() => annulerCongeChirurgien(donnees.chirVacances, id));
      return { donnees: await ecrire(donnees, { chirVacances: r.chirVacances }, moi, r.journal) };
    });
  });

  app.put('/api/planning/chirurgiens/specialite', async (req) => {
    const moi = exigerEditeur(req);
    const v = valider(SpecialiteChirurgien, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = regle(() => changerSpecialiteChirurgien(donnees.specialitesChir, v.name, v.specialite));
      if (!r) return { donnees };
      return { donnees: await ecrire(donnees, { specialitesChir: r.specialitesChir }, moi, r.journal) };
    });
  });
}
