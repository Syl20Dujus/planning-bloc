/**
 * Demandes (congés, absences), échanges et souhaits (étape 6a). Tout compte connecté lit l'état (`GET /api/planning`) ;
 * un lecteur dépose pour lui-même, l'éditeur de la profession pour son équipe et décide. Le serveur rejoue les règles
 * du paquet métier (contrôles de dépôt, postes laissés sans IADE, interversion des vacations MAR).
 */
import type { FastifyInstance } from 'fastify';
import {
  ConfirmationRequise,
  DemandeImpossible,
  IADE_TEAM,
  MAR_NAMES,
  SouhaitImpossible,
  configurerSouhaits,
  creerPlanningComplet,
  deciderDemande,
  deciderEchange,
  deciderSouhait,
  deposerDemande,
  deposerEchange,
  deposerOffre,
  deposerSouhait,
  estEditeurIade,
  estEditeurMar,
  peutDecider,
  peutDeposerPour,
  professionDuMode,
  prochainId,
  reprendreOffre,
  repondreEchange,
  retirerDemande,
  retirerEchange,
  type IsoDate,
  type TypePersonnel,
} from '@planning/domain';
import type { Personne } from '../db/schema.js';
import {
  ConfigSouhaits,
  Decision,
  DecisionSimple,
  DecisionSouhait,
  NouveauSouhait,
  NouvelEchange,
  NouvelleDemande,
  OffreEchange,
  ParamIdDemande,
  RepriseOffre,
  ReponseEchange,
} from '../schemas.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion, valider } from './outils.js';

/** Équipe de chaque profession (sans le remplaçant MAR générique). */
export function membres(role: TypePersonnel): readonly string[] {
  return role === 'iade' ? IADE_TEAM.map((p) => p.name) : MAR_NAMES.filter((n) => n !== 'MAR Remplaçant');
}

const exigerDepot = (moi: Personne, role: TypePersonnel, pour: string) => {
  if (!peutDeposerPour({ mode: moi.mode, nom: moi.nom }, role, pour, membres(role)))
    throw new ErreurHttp(403, `Vous ne pouvez pas déposer pour ${pour}.`);
};

const exigerDecision = (moi: Personne, role: TypePersonnel) => {
  if (!peutDecider(moi.mode, role))
    throw new ErreurHttp(
      403,
      role === 'iade'
        ? 'Seuls les éditeurs Cadre IADE 1/2 peuvent valider les demandes IADE.'
        : 'Seul le MAR référent peut valider les demandes MAR.',
    );
};

/** Traduit les refus du paquet métier en 409 (conflit avec l'état du planning). */
function metier<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof ConfirmationRequise)
      throw new ErreurHttp(409, e.message, { confirmation: true, postes: e.impact.list });
    if (e instanceof DemandeImpossible || e instanceof SouhaitImpossible)
      throw new ErreurHttp(409, e.message);
    throw e;
  }
}

export function routesDemandes(app: FastifyInstance, magasin: Magasin, aujourdhui: () => IsoDate): void {
  const { lire, ecrire, enSerie } = magasin;

  // ===================== DEMANDES =====================

  app.post('/api/demandes', async (req) => {
    const moi = exigerConnexion(req);
    const d = valider(NouvelleDemande, req.body);
    exigerDepot(moi, d.role, d.name);
    return enSerie(async () => {
      const donnees = await lire();
      const r = metier(() => deposerDemande(donnees.leaveRequests, d));
      return { donnees: await ecrire(donnees, { leaveRequests: r.leaveRequests }, moi, r.journal) };
    });
  });

  app.post('/api/demandes/:id/decision', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    const { decision, forcer } = valider(Decision, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const req0 = donnees.leaveRequests.find((r) => r.id === id);
      if (!req0) throw new ErreurHttp(404, 'Demande introuvable');
      exigerDecision(moi, req0.role);
      const etat = await magasin.etat(donnees);
      const r = metier(() => deciderDemande(etat, id, decision, forcer));
      if (!r) throw new ErreurHttp(409, 'Cette demande a déjà été traitée.');
      return { donnees: await ecrire(donnees, { leaveRequests: r.leaveRequests }, moi, r.journal) };
    });
  });

  app.delete('/api/demandes/:id', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    return enSerie(async () => {
      const donnees = await lire();
      const req0 = donnees.leaveRequests.find((r) => r.id === id);
      if (!req0) throw new ErreurHttp(404, 'Demande introuvable');
      exigerDepot(moi, req0.role, req0.name ?? '');
      const r = retirerDemande(donnees.leaveRequests, id);
      if (!r) throw new ErreurHttp(409, 'Seule une demande en attente peut être retirée.');
      return { donnees: await ecrire(donnees, { leaveRequests: r.leaveRequests }, moi, r.journal) };
    });
  });

  // ===================== ÉCHANGES =====================

  // Échange nominatif, ou offre ouverte à toute l'équipe (`ouvert: true`, étape 7c). Déposé par la personne
  // elle-même, un échange nominatif attend l'accord du collègue avant la décision du cadre.
  app.post('/api/echanges', async (req) => {
    const moi = exigerConnexion(req);
    const ouvert = (req.body as { ouvert?: unknown } | null)?.ouvert === true;
    const role = professionDuMode(moi.mode);
    if (!role) throw new ErreurHttp(403, 'Les cadres de bloc ne déposent pas d’échange.');
    if (ouvert) {
      const o = valider(OffreEchange, req.body);
      exigerDepot(moi, role, o.from);
      return enSerie(async () => {
        const donnees = await lire();
        const P = creerPlanningComplet(await magasin.etat(donnees));
        const r = metier(() => deposerOffre(P, donnees.exchanges, { ...o, role }));
        return { donnees: await ecrire(donnees, { exchanges: r.exchanges }, moi, r.journal) };
      });
    }
    const x = valider(NouvelEchange, req.body);
    exigerDepot(moi, role, x.from);
    if (!membres(role).includes(x.to)) throw new ErreurHttp(409, `${x.to} ne fait pas partie de l'équipe.`);
    return enSerie(async () => {
      const donnees = await lire();
      const P = creerPlanningComplet(await magasin.etat(donnees));
      const accordRequis = !peutDecider(moi.mode, role);
      const r = metier(() => deposerEchange(P, donnees.exchanges, { ...x, role }, accordRequis));
      return { donnees: await ecrire(donnees, { exchanges: r.exchanges }, moi, r.journal) };
    });
  });

  /** Un collègue de la même profession reprend une offre ouverte en donnant un de ses créneaux. */
  app.post('/api/echanges/:id/reprise', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    const reprise = valider(RepriseOffre, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const x = donnees.exchanges.find((e) => e.id === id);
      if (!x) throw new ErreurHttp(404, 'Échange introuvable');
      if (professionDuMode(moi.mode) !== x.role || !membres(x.role).includes(moi.nom))
        throw new ErreurHttp(403, 'Seul un collègue de la même équipe peut reprendre cette offre.');
      const P = creerPlanningComplet(await magasin.etat(donnees));
      const r = metier(() => reprendreOffre(P, donnees.exchanges, id, { ...reprise, to: moi.nom }));
      return { donnees: await ecrire(donnees, { exchanges: r.exchanges }, moi, r.journal) };
    });
  });

  /** Le collègue désigné accepte ou refuse l'échange qu'on lui propose. */
  app.post('/api/echanges/:id/reponse', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    const { accepte } = valider(ReponseEchange, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const x = donnees.exchanges.find((e) => e.id === id);
      if (!x) throw new ErreurHttp(404, 'Échange introuvable');
      if (x.to !== moi.nom || professionDuMode(moi.mode) !== x.role)
        throw new ErreurHttp(403, 'Seul le collègue désigné peut répondre.');
      const r = repondreEchange(donnees.exchanges, id, moi.nom, accepte);
      if (!r) throw new ErreurHttp(409, 'Cet échange n’attend plus de réponse.');
      return { donnees: await ecrire(donnees, { exchanges: r.exchanges }, moi, r.journal) };
    });
  });

  /** La personne retire sa proposition (ou le cadre, pour son équipe) tant qu'elle n'est pas décidée. */
  app.delete('/api/echanges/:id', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    return enSerie(async () => {
      const donnees = await lire();
      const x = donnees.exchanges.find((e) => e.id === id);
      if (!x) throw new ErreurHttp(404, 'Échange introuvable');
      const auteur = x.from === moi.nom && professionDuMode(moi.mode) === x.role;
      if (!auteur && !peutDecider(moi.mode, x.role))
        throw new ErreurHttp(403, 'Seule la personne qui l’a proposé peut retirer cet échange.');
      const r = retirerEchange(donnees.exchanges, id);
      if (!r) throw new ErreurHttp(409, 'Cet échange a déjà été traité.');
      return { donnees: await ecrire(donnees, { exchanges: r.exchanges }, moi, r.journal) };
    });
  });

  app.post('/api/echanges/:id/decision', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    const { decision } = valider(DecisionSimple, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const x = donnees.exchanges.find((e) => e.id === id);
      if (!x) throw new ErreurHttp(404, 'Échange introuvable');
      exigerDecision(moi, x.role);
      const r = metier(() => deciderEchange(donnees, id, decision));
      if (!r) throw new ErreurHttp(409, 'Cet échange a déjà été traité.');
      return {
        donnees: await ecrire(donnees, { exchanges: r.exchanges, marExtra: r.marExtra }, moi, r.journal),
      };
    });
  });

  // ===================== SOUHAITS =====================

  app.post('/api/souhaits', async (req) => {
    const moi = exigerConnexion(req);
    const s = valider(NouveauSouhait, req.body);
    const role = professionDuMode(moi.mode);
    if (!role) throw new ErreurHttp(403, 'Les cadres de bloc ne déposent pas de souhait.');
    exigerDepot(moi, role, s.name);
    return enSerie(async () => {
      const donnees = await lire();
      const r = metier(() =>
        deposerSouhait(
          donnees.souhaits,
          donnees.souhaitsCfg,
          { ...s, role },
          {
            editeur: peutDecider(moi.mode, role),
            aujourdhui: aujourdhui(),
            iade: role === 'iade' ? IADE_TEAM.find((p) => p.name === s.name) : undefined,
            id: prochainId(donnees.souhaits),
          },
        ),
      );
      return { donnees: await ecrire(donnees, { souhaits: r.souhaits }, moi, r.journal) };
    });
  });

  app.post('/api/souhaits/:id/decision', async (req) => {
    const moi = exigerConnexion(req);
    const { id } = valider(ParamIdDemande, req.params);
    const { decision } = valider(DecisionSouhait, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const sh = donnees.souhaits.find((x) => x.id === id);
      if (!sh) throw new ErreurHttp(404, 'Souhait introuvable');
      exigerDecision(moi, sh.role ?? 'iade');
      const r = deciderSouhait(donnees.souhaits, id, decision);
      if (!r) throw new ErreurHttp(409, 'Ce souhait a déjà été traité.');
      return { donnees: await ecrire(donnees, { souhaits: r.souhaits }, moi, r.journal) };
    });
  });

  app.put('/api/souhaits/config', async (req) => {
    const moi = exigerConnexion(req);
    if (!estEditeurIade(moi.mode) && !estEditeurMar(moi.mode))
      throw new ErreurHttp(403, 'Réservé aux cadres IADE et au MAR référent.');
    const patch = valider(ConfigSouhaits, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = configurerSouhaits(donnees.souhaitsCfg, patch);
      return { donnees: await ecrire(donnees, { souhaitsCfg: r.cfg }, moi, r.journal) };
    });
  });
}
