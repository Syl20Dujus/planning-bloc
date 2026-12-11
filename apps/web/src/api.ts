/** Client de l'API (`/api`, proxifié par Vite vers apps/api). La session est un cookie httpOnly : rien n'est stocké ici. */
import type {
  ActionGabarit,
  Categorie,
  DemandeAffectation,
  DonneesPlanning,
  Mode,
  NouvelleProgrammation,
  PositionGabarit,
} from '@planning/domain';

/** Fiche de la personne connectée, telle que la renvoie l'API (coordonnées omises ici : inutiles aux écrans). */
export interface Moi {
  readonly id: number;
  readonly nom: string;
  readonly categorie: Categorie;
  readonly mode: Mode;
  readonly modeLibelle: string;
  readonly identifiant: string;
  readonly doitChangerMotDePasse: boolean;
}

export class ErreurApi extends Error {
  constructor(
    readonly statut: number,
    message: string,
    readonly details: { champ: string; message: string }[] = [],
  ) {
    super(message);
  }
}

async function appeler<T>(chemin: string, init: RequestInit = {}): Promise<T> {
  const rep = await fetch(chemin, {
    credentials: 'same-origin',
    ...init,
    ...(init.body ? { headers: { 'Content-Type': 'application/json' } } : {}),
  });
  if (!rep.ok) {
    const corps = (await rep.json().catch(() => ({}))) as {
      erreur?: string;
      details?: { champ: string; message: string }[];
    };
    throw new ErreurApi(rep.status, corps.erreur ?? `Erreur ${rep.status}`, corps.details);
  }
  return (rep.status === 204 ? undefined : await rep.json()) as T;
}

/** Personne connectée, ou null sans session. */
export async function lireMoi(): Promise<Moi | null> {
  try {
    return (await appeler<{ personne: Moi }>('/api/auth/moi')).personne;
  } catch (e) {
    if (e instanceof ErreurApi && e.statut === 401) return null;
    throw e;
  }
}

export async function seConnecter(identifiant: string, motDePasse: string): Promise<Moi> {
  const r = await appeler<{ personne: Moi }>('/api/auth/connexion', {
    method: 'POST',
    body: JSON.stringify({ identifiant, motDePasse }),
  });
  return r.personne;
}

export async function seDeconnecter(): Promise<void> {
  await appeler<void>('/api/auth/deconnexion', { method: 'POST' });
}

export async function changerMotDePasse(actuel: string, nouveau: string): Promise<void> {
  await appeler<void>('/api/auth/mot-de-passe', {
    method: 'POST',
    body: JSON.stringify({ actuel, nouveau }),
  });
}

/** Message lisible d'une erreur d'appel (détails de validation compris). */
export function messageErreur(e: unknown): string {
  if (e instanceof ErreurApi) return [e.message, ...e.details.map((d) => d.message)].join(' — ');
  return 'Le serveur ne répond pas. Réessayez dans un instant.';
}

// ===================== PLANNING (étape 5b) =====================

type ReponsePlanning = { donnees: DonneesPlanning };
const envoyer = (chemin: string, method: string, corps?: unknown) =>
  appeler<ReponsePlanning>(chemin, {
    method,
    ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
  }).then((r) => r.donnees);

/** Données du planning enregistrées par les éditeurs (modifications, gabarit). */
export const lirePlanning = () => envoyer('/api/planning', 'GET');

export const affecter = (d: DemandeAffectation) => envoyer('/api/planning/affectations', 'POST', d);

export const programmerModification = (p: NouvelleProgrammation) =>
  envoyer('/api/planning/modifications', 'POST', p);

export const supprimerModificationApi = (id: number | string) =>
  envoyer(`/api/planning/modifications/${encodeURIComponent(String(id))}`, 'DELETE');

export const modifierGabarit = (p: PositionGabarit, action: ActionGabarit) =>
  envoyer('/api/planning/gabarit', 'POST', { ...p, action });
