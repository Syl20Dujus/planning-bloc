/** Client de l'API (`/api`, proxifié par Vite vers apps/api). La session est un cookie httpOnly : rien n'est stocké ici. */
import type {
  ActionGabarit,
  CleVacationMar,
  CompteVu,
  StatutMar,
  ConfigSouhaits,
  NouvelleDemande,
  Categorie,
  DemandeAffectation,
  DonneesPaie,
  DonneesPlanning,
  DonneesReel,
  EntreeHistorique,
  FiltreHistorique,
  GenreEcriture,
  InfoRestauration,
  IsoDate,
  Mode,
  NouvelleProgrammation,
  PositionGabarit,
  SpecialiteId,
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
    /** Détails de validation (liste) ou complément d'un refus métier (objet, ex. postes laissés sans IADE). */
    readonly details: { champ: string; message: string }[] | Record<string, unknown> = [],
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
      details?: { champ: string; message: string }[] | Record<string, unknown>;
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
  if (e instanceof ErreurApi)
    return [e.message, ...(Array.isArray(e.details) ? e.details.map((d) => d.message) : [])].join(' — ');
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

// ===================== DEMANDES, ÉCHANGES, SOUHAITS (étape 6a) =====================

export const deposerDemandeApi = (d: NouvelleDemande) => envoyer('/api/demandes', 'POST', d);

export const deciderDemandeApi = (id: number | string, decision: 'validé' | 'refusé', forcer = false) =>
  envoyer(`/api/demandes/${encodeURIComponent(String(id))}/decision`, 'POST', { decision, forcer });

export const retirerDemandeApi = (id: number | string) =>
  envoyer(`/api/demandes/${encodeURIComponent(String(id))}`, 'DELETE');

export interface EchangePropose {
  readonly from: string;
  readonly dateFrom: string;
  readonly codeFrom: string;
  readonly to: string;
  readonly dateTo: string;
  readonly codeTo: string;
  readonly motif: string;
}

export const deposerEchangeApi = (x: EchangePropose) => envoyer('/api/echanges', 'POST', x);

export const deciderEchangeApi = (id: number | string, decision: 'validé' | 'refusé') =>
  envoyer(`/api/echanges/${encodeURIComponent(String(id))}/decision`, 'POST', { decision });

/** Bourse aux échanges (étape 7c) : offre ouverte, reprise, accord du collègue, retrait. */
export const deposerOffreApi = (o: { from: string; dateFrom: string; codeFrom: string; motif: string }) =>
  envoyer('/api/echanges', 'POST', { ouvert: true, ...o });

export const reprendreOffreApi = (id: number | string, r: { dateTo: string; codeTo: string }) =>
  envoyer(`/api/echanges/${encodeURIComponent(String(id))}/reprise`, 'POST', r);

export const repondreEchangeApi = (id: number | string, accepte: boolean) =>
  envoyer(`/api/echanges/${encodeURIComponent(String(id))}/reponse`, 'POST', { accepte });

export const retirerEchangeApi = (id: number | string) =>
  envoyer(`/api/echanges/${encodeURIComponent(String(id))}`, 'DELETE');

export const deposerSouhaitApi = (s: { name: string; date: string; type: string; comment: string }) =>
  envoyer('/api/souhaits', 'POST', s);

export const deciderSouhaitApi = (id: number | string, decision: 'accepté' | 'refusé') =>
  envoyer(`/api/souhaits/${encodeURIComponent(String(id))}/decision`, 'POST', { decision });

export const configurerSouhaitsApi = (c: Partial<ConfigSouhaits>) =>
  envoyer('/api/souhaits/config', 'PUT', c);

// ===================== PAIE (étape 6b) =====================

/** Planning réel importé des tableurs (vide tant qu'il n'est pas chargé en base). */
export const lireReel = () => appeler<{ reel: DonneesReel }>('/api/reel').then((r) => r.reel);

/** Date d'entrée et reprise d'ancienneté d'un IADE (fiche en base). */
export interface EntreeIade {
  readonly dateEntree: IsoDate | '';
  readonly anciennetePrecedente: number;
}

/** Paie vue par le compte connecté : tout pour un cadre IADE, ses propres données pour un IADE lecteur. */
export interface ReponsePaie {
  readonly paie: DonneesPaie;
  readonly entrees: Readonly<Record<string, EntreeIade>>;
}

const envoyerPaie = (chemin: string, method: string, corps?: unknown) =>
  appeler<ReponsePaie>(chemin, { method, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) });

export const lirePaieApi = () => envoyerPaie('/api/paie', 'GET');

export const ajouterEcritureApi = (x: {
  name: string;
  date: string;
  kind: GenreEcriture;
  heures: number;
  note: string;
}) => envoyerPaie('/api/paie/ecritures', 'POST', x);

export const supprimerEcritureApi = (id: string | number) =>
  envoyerPaie(`/api/paie/ecritures/${encodeURIComponent(String(id))}`, 'DELETE');

export const fixerSoldeDepartApi = (name: string, solde: string) =>
  envoyerPaie('/api/paie/soldes-depart', 'PUT', { name, solde });

export const cloturerMoisApi = (ym: string) => envoyerPaie('/api/paie/clotures', 'POST', { ym });

export const rouvrirMoisApi = (ym: string) => envoyerPaie(`/api/paie/clotures/${ym}`, 'DELETE');

export const viserReleveApi = (ym: string, name: string, vise: boolean) =>
  envoyerPaie('/api/paie/visas', 'PUT', { ym, name, vise });

/** Correction d'une case de la fiche horaire (rend les données du planning). */
export const corrigerFicheApi = (date: string, name: string, saisie: string) =>
  envoyer('/api/planning/fiche', 'PUT', { date, name, saisie });

/** Vacations MAR (étape 6c) : astreintes et consultations, jours OFF, statut et quotité. */
export const affecterVacationMarApi = (date: string, cle: CleVacationMar, valeur: string) =>
  envoyer('/api/planning/mar/vacations', 'POST', { date, cle, valeur });
export const fixerOffMarApi = (date: string, off: readonly string[]) =>
  envoyer('/api/planning/mar/off', 'PUT', { date, off });
export const fixerProfilMarApi = (name: string, statut: StatutMar, quotite: number) =>
  envoyer('/api/planning/mar/profils', 'PUT', { name, statut, quotite });

// ===================== HISTORIQUE ET SAUVEGARDE (étape 6d) =====================

export interface ReponseHistorique {
  readonly filtre: FiltreHistorique;
  readonly filtres: readonly (readonly [FiltreHistorique, string])[];
  readonly entrees: readonly EntreeHistorique[];
}

/** Journal des modifications visible par le compte (catégories selon le mode). */
export const lireHistoriqueApi = (filtre: FiltreHistorique) =>
  appeler<ReponseHistorique>(`/api/historique?filtre=${encodeURIComponent(filtre)}`);

/** Sauvegarde JSON des données enregistrées (cadres IADE) : texte du fichier. */
export const lireSauvegardeApi = () =>
  appeler<unknown>('/api/sauvegarde').then((s) => JSON.stringify(s, null, 2));

/** Restauration (étape 7g) : copie de l'état d'avant la dernière restauration, si elle existe. */
export interface ReponseRestauration {
  readonly copie: InfoRestauration | null;
}
export interface ReponseRestaurationFaite extends ReponseRestauration {
  readonly donnees: DonneesPlanning;
}
export const lireRestaurationApi = () => appeler<ReponseRestauration>('/api/sauvegarde/restauration');
/** Remplace le planning et la paie par ceux du fichier (objet JSON lu dans le navigateur). */
export const restaurerSauvegardeApi = (fichier: unknown) =>
  appeler<ReponseRestaurationFaite>('/api/sauvegarde/restauration', {
    method: 'POST',
    body: JSON.stringify(fichier),
  });
export const annulerRestaurationApi = () =>
  appeler<ReponseRestaurationFaite>('/api/sauvegarde/restauration/annulation', { method: 'POST' });

// ===================== AGENDA (étape 7c) =====================

export type LienAgenda = { actif: false } | { actif: true; creeLe: string };

export const lireLienAgendaApi = () => appeler<LienAgenda>('/api/agenda/lien');
export const creerLienAgendaApi = () =>
  appeler<{ jeton: string; creeLe: string }>('/api/agenda/lien', { method: 'POST' });
export const supprimerLienAgendaApi = () => appeler<void>('/api/agenda/lien', { method: 'DELETE' });
/** Adresse du flux à donner à l'agenda du téléphone. */
export const urlAgenda = (jeton: string) => `${window.location.origin}/api/agenda/${jeton}.ics`;

// ===================== COMPTES ET DROITS =====================

/** Compte vu par un éditeur (`GET /api/personnes`) ; coordonnées présentes pour les éditeurs et la personne même. */
export interface Compte extends CompteVu {
  readonly modeLibelle: string;
  readonly dateEntree: string;
  readonly anciennetePrecedente: number;
  readonly telephone?: string;
  readonly courriel?: string;
  readonly adresse?: string;
}
export type ChampsCompte = Partial<
  Pick<
    Compte,
    | 'nom'
    | 'mode'
    | 'identifiant'
    | 'telephone'
    | 'courriel'
    | 'adresse'
    | 'dateEntree'
    | 'anciennetePrecedente'
  >
>;

export const lirePersonnesApi = () =>
  appeler<{ personnes: Compte[] }>('/api/personnes').then((r) => r.personnes);
export const creerPersonneApi = (p: ChampsCompte & Pick<Compte, 'nom' | 'identifiant' | 'categorie'>) =>
  appeler<{ personne: Compte }>('/api/personnes', { method: 'POST', body: JSON.stringify(p) }).then(
    (r) => r.personne,
  );
export const modifierPersonneApi = (id: number, champs: ChampsCompte) =>
  appeler<{ personne: Compte }>(`/api/personnes/${id}`, { method: 'PATCH', body: JSON.stringify(champs) });
export const retirerPersonneApi = (id: number) => appeler<void>(`/api/personnes/${id}`, { method: 'DELETE' });
/** Mot de passe saisi par l'éditeur : la personne devra le changer à sa prochaine connexion. */
export const definirMotDePasseApi = (id: number, motDePasse: string) =>
  appeler<void>(`/api/personnes/${id}/mot-de-passe`, { method: 'PUT', body: JSON.stringify({ motDePasse }) });
/** Mot de passe provisoire tiré par le serveur, renvoyé une seule fois. */
export const reinitialiserMotDePasseApi = (id: number) =>
  appeler<{ motDePasseTemporaire: string }>(`/api/personnes/${id}/reinitialiser-mot-de-passe`, {
    method: 'POST',
  }).then((r) => r.motDePasseTemporaire);

// ===================== ÉQUIPE CHIRURGICALE (étape 8b) =====================

export const ajouterCongeChirApi = (name: string, debut: IsoDate, fin: IsoDate) =>
  envoyer('/api/planning/chirurgiens/conges', 'POST', { name, debut, fin });
export const annulerCongeChirApi = (id: string) =>
  envoyer(`/api/planning/chirurgiens/conges/${encodeURIComponent(id)}`, 'DELETE');
export const changerSpecialiteChirApi = (name: string, specialite: SpecialiteId) =>
  envoyer('/api/planning/chirurgiens/specialite', 'PUT', { name, specialite });
