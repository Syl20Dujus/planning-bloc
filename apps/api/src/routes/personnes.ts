/**
 * Fiches des personnes et droits (onglets Équipe IADE, Équipe MAR, Droits de l'ancienne appli) :
 * lecture pour tout compte connecté, modification réservée aux éditeurs.
 */
import { webcrypto } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { asc, eq } from 'drizzle-orm';
import {
  LONGUEUR_MOT_DE_PASSE_TEMPORAIRE,
  MODE_PAR_DEFAUT,
  estEditeur,
  modeAutorise,
  motDePasseTemporaire,
  peutRetirer,
  type Mode,
} from '@planning/domain';
import type { Base } from '../db/client.js';
import { personnes, type Personne } from '../db/schema.js';
import { hacher } from '../auth/mots-de-passe.js';
import { fermerSessionsDe } from '../auth/sessions.js';
import { ModificationPersonne, NouveauMotDePasse, NouvellePersonne, ParamId } from '../schemas.js';
import { ErreurHttp, exigerConnexion, exigerEditeur, valider, vuePersonne } from './outils.js';

export function routesPersonnes(app: FastifyInstance, db: Base): void {
  const trouver = async (id: number): Promise<Personne> => {
    const [p] = await db.select().from(personnes).where(eq(personnes.id, id));
    if (!p) throw new ErreurHttp(404, 'Personne introuvable');
    return p;
  };

  const identifiantLibre = async (identifiant: string, sauf?: number) => {
    const [autre] = await db
      .select({ id: personnes.id })
      .from(personnes)
      .where(eq(personnes.identifiant, identifiant));
    if (autre && autre.id !== sauf) throw new ErreurHttp(409, 'Identifiant déjà utilisé');
  };

  /** Refuse une opération qui ne laisserait plus aucun éditeur (plus personne ne pourrait gérer les comptes). */
  const garderUnEditeur = async (cible: Personne, modeApres: Mode | null) => {
    if (!estEditeur(cible.mode) || (modeApres && estEditeur(modeApres))) return;
    const tous = await db.select({ id: personnes.id, mode: personnes.mode }).from(personnes);
    if (!tous.some((p) => p.id !== cible.id && estEditeur(p.mode))) {
      throw new ErreurHttp(409, 'Il doit rester au moins un éditeur');
    }
  };

  app.get('/api/personnes', async (req) => {
    const moi = exigerConnexion(req);
    const liste = await db.select().from(personnes).orderBy(asc(personnes.categorie), asc(personnes.id));
    return { personnes: liste.map((p) => vuePersonne(p, moi)) };
  });

  app.get('/api/personnes/:id', async (req) => {
    const moi = exigerConnexion(req);
    return { personne: vuePersonne(await trouver(valider(ParamId, req.params).id), moi) };
  });

  app.post('/api/personnes', async (req, reply) => {
    const moi = exigerEditeur(req);
    const { mode, ...donnees } = valider(NouvellePersonne, req.body);
    const modeFinal = mode ?? MODE_PAR_DEFAUT[donnees.categorie];
    if (!modeAutorise(donnees.categorie, modeFinal))
      throw new ErreurHttp(400, 'Mode non autorisé pour cette équipe');
    await identifiantLibre(donnees.identifiant);
    const [p] = await db
      .insert(personnes)
      .values({ ...donnees, mode: modeFinal })
      .returning();
    return reply.code(201).send({ personne: vuePersonne(p as Personne, moi) });
  });

  app.patch('/api/personnes/:id', async (req) => {
    const moi = exigerEditeur(req);
    const cible = await trouver(valider(ParamId, req.params).id);
    const modif = valider(ModificationPersonne, req.body);
    if (modif.mode !== undefined) {
      if (!modeAutorise(cible.categorie, modif.mode))
        throw new ErreurHttp(400, 'Mode non autorisé pour cette équipe');
      await garderUnEditeur(cible, modif.mode);
    }
    if (modif.identifiant !== undefined) await identifiantLibre(modif.identifiant, cible.id);
    const valeurs = Object.fromEntries(Object.entries(modif).filter(([, v]) => v !== undefined));
    if (Object.keys(valeurs).length === 0) return { personne: vuePersonne(cible, moi) };
    const [p] = await db.update(personnes).set(valeurs).where(eq(personnes.id, cible.id)).returning();
    return { personne: vuePersonne(p as Personne, moi) };
  });

  app.delete('/api/personnes/:id', async (req, reply) => {
    exigerEditeur(req);
    const cible = await trouver(valider(ParamId, req.params).id);
    if (!peutRetirer(cible.nom))
      throw new ErreurHttp(409, `${cible.nom} ne peut pas être retiré de l'équipe`);
    await garderUnEditeur(cible, null);
    await db.delete(personnes).where(eq(personnes.id, cible.id));
    return reply.code(204).send();
  });

  /** Mot de passe saisi par un éditeur ; pour une autre personne, il devra être changé à la connexion suivante. */
  app.put('/api/personnes/:id/mot-de-passe', async (req, reply) => {
    const moi = exigerEditeur(req);
    const cible = await trouver(valider(ParamId, req.params).id);
    const { motDePasse } = valider(NouveauMotDePasse, req.body);
    await db
      .update(personnes)
      .set({ motDePasseHash: await hacher(motDePasse), doitChangerMotDePasse: cible.id !== moi.id })
      .where(eq(personnes.id, cible.id));
    await fermerSessionsDe(db, cible.id);
    return reply.code(204).send();
  });

  /**
   * Réinitialisation : mot de passe temporaire renvoyé une seule fois à l'éditeur, à transmettre par un canal sûr
   * (pas encore d'envoi de courriel). Comme dans l'ancienne appli, il faut une adresse e-mail renseignée.
   */
  app.post('/api/personnes/:id/reinitialiser-mot-de-passe', async (req) => {
    exigerEditeur(req);
    const cible = await trouver(valider(ParamId, req.params).id);
    if (!cible.courriel) throw new ErreurHttp(409, `Aucune adresse e-mail renseignée pour ${cible.nom}`);
    const temporaire = motDePasseTemporaire(
      webcrypto.getRandomValues(new Uint32Array(LONGUEUR_MOT_DE_PASSE_TEMPORAIRE)),
    );
    await db
      .update(personnes)
      .set({ motDePasseHash: await hacher(temporaire), doitChangerMotDePasse: true })
      .where(eq(personnes.id, cible.id));
    await fermerSessionsDe(db, cible.id);
    return { motDePasseTemporaire: temporaire };
  });
}
