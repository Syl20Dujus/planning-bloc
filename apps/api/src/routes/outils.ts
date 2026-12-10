/** Outils communs aux routes : validation Zod, erreurs HTTP, session courante, vue publique d'une personne. */
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { MODE_LABELS, estEditeur } from '@planning/domain';
import type { Base } from '../db/client.js';
import type { Personne } from '../db/schema.js';
import { COOKIE_SESSION, personneDeSession } from '../auth/sessions.js';

export class ErreurHttp extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function valider<S extends z.ZodType>(schema: S, donnees: unknown): z.output<S> {
  const r = schema.safeParse(donnees);
  if (!r.success) {
    throw new ErreurHttp(
      400,
      'Données invalides',
      r.error.issues.map((i) => ({ champ: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

declare module 'fastify' {
  interface FastifyRequest {
    personne: Personne | null;
  }
}

/** Charge la personne connectée (ou null) à partir du cookie de session. */
export function chargerSession(db: Base) {
  return async (req: FastifyRequest): Promise<void> => {
    const jeton = req.cookies[COOKIE_SESSION];
    req.personne = jeton ? await personneDeSession(db, jeton) : null;
  };
}

/** Personne connectée ; tant qu'un mot de passe temporaire n'a pas été changé, seules les routes de compte répondent. */
export function exigerConnexion(req: FastifyRequest): Personne {
  if (!req.personne) throw new ErreurHttp(401, 'Connexion requise');
  if (req.personne.doitChangerMotDePasse) throw new ErreurHttp(403, 'Mot de passe temporaire à changer');
  return req.personne;
}

export function exigerEditeur(req: FastifyRequest): Personne {
  const p = exigerConnexion(req);
  if (!estEditeur(p.mode)) throw new ErreurHttp(403, 'Réservé aux éditeurs');
  return p;
}

/**
 * Vue d'une personne renvoyée par l'API : jamais l'empreinte du mot de passe ; coordonnées personnelles visibles
 * seulement par les éditeurs et par la personne elle-même.
 */
export function vuePersonne(p: Personne, lecteur: Personne) {
  const voitCoordonnees = estEditeur(lecteur.mode) || lecteur.id === p.id;
  return {
    id: p.id,
    nom: p.nom,
    categorie: p.categorie,
    mode: p.mode,
    modeLibelle: MODE_LABELS[p.mode],
    identifiant: p.identifiant,
    aMotDePasse: p.motDePasseHash !== null,
    doitChangerMotDePasse: p.doitChangerMotDePasse,
    dateEntree: p.dateEntree,
    anciennetePrecedente: p.anciennetePrecedente,
    ...(voitCoordonnees ? { telephone: p.telephone, courriel: p.courriel, adresse: p.adresse } : {}),
  };
}
