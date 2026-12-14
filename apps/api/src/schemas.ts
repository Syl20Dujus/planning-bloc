/** Validation Zod de tout ce qui entre dans l'API (corps, paramètres). */
import { z } from 'zod';
import {
  CATEGORIES,
  LONGUEUR_MIN_MOT_DE_PASSE,
  MODE_LABELS,
  ROOMS,
  SPECIALTIES,
  type SpecialiteId,
  type Mode,
  type RoomId,
} from '@planning/domain';

const modes = Object.keys(MODE_LABELS) as [Mode, ...Mode[]];

const texte = (max: number) => z.string().trim().max(max);
const identifiant = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9àâäçéèêëîïôöùûüÿñæœ._-]{2,60}$/,
    'Identifiant : 2 à 60 lettres, chiffres, « . », « _ » ou « - »',
  );
const motDePasse = z
  .string()
  .min(LONGUEUR_MIN_MOT_DE_PASSE, `Au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères`)
  .max(200);

export const Connexion = z.object({
  identifiant: z.string().trim().toLowerCase().min(1).max(60),
  motDePasse: z.string().min(1).max(200),
});

export const ChangementMotDePasse = z.object({ actuel: z.string().min(1).max(200), nouveau: motDePasse });

export const NouveauMotDePasse = z.object({ motDePasse });

const champsPersonne = {
  nom: texte(80).min(1),
  mode: z.enum(modes),
  identifiant,
  telephone: texte(40),
  courriel: z.union([z.literal(''), z.email().max(200)]),
  adresse: texte(300),
  dateEntree: z.union([z.literal(''), z.iso.date()]),
  anciennetePrecedente: z.number().min(0).max(60),
};

export const NouvellePersonne = z.object({
  ...champsPersonne,
  categorie: z.enum(CATEGORIES as [(typeof CATEGORIES)[number], ...(typeof CATEGORIES)[number][]]),
  mode: champsPersonne.mode.optional(),
  telephone: champsPersonne.telephone.default(''),
  courriel: champsPersonne.courriel.default(''),
  adresse: champsPersonne.adresse.default(''),
  dateEntree: champsPersonne.dateEntree.default(''),
  anciennetePrecedente: champsPersonne.anciennetePrecedente.default(0),
});

export const ModificationPersonne = z.object(champsPersonne).partial().strict();

export const ParamId = z.object({ id: z.coerce.number().int().positive() });

// ===================== PLANNING (étape 5b) =====================

const roomIds = ROOMS.map((r) => r.id) as [RoomId, ...RoomId[]];
const demi = z.enum(['matin', 'apresmidi']);
/** Chirurgien, personnel : texte libre court (noms, « IADE 3 », « Salle fermée »…). */
const valeurCase = z.string().trim().max(120);

export const Affectation = z
  .object({
    iso: z.iso.date(),
    demi,
    roomId: z.enum(roomIds),
    champ: z.enum(['chir', 'staff']),
    valeur: valeurCase,
  })
  .strict();

const jourOuvre = z.enum(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']);
const parite = z.enum(['impaire', 'paire']);

export const Programmation = z
  .object({
    roomId: z.enum(roomIds),
    weekday: jourOuvre,
    demi,
    parity: parite,
    effectiveFrom: z.iso.date(),
    chir: valeurCase.min(1, 'Merci de renseigner au minimum la date et le chirurgien.'),
    staff: valeurCase.default(''),
  })
  .strict();

export const ParamModification = z.object({ id: z.string().min(1).max(40) });

export const ModificationGabarit = z
  .object({
    parity: parite,
    day: jourOuvre,
    demi,
    roomId: z.enum(roomIds),
    action: z.discriminatedUnion('type', [
      z.object({ type: z.literal('chir'), valeur: valeurCase }).strict(),
      z.object({ type: z.literal('personnel'), valeur: valeurCase }).strict(),
      z.object({ type: z.literal('basculer') }).strict(),
    ]),
  })
  .strict();

// ===================== DEMANDES, ÉCHANGES, SOUHAITS (étape 6a) =====================

const profession = z.enum(['iade', 'mar']);
const nom = texte(80).min(1);
const date = z.iso.date();

export const ParamIdDemande = z.object({ id: z.coerce.number().int().positive() });

export const NouvelleDemande = z
  .object({
    role: profession,
    name: nom,
    type: texte(80).min(1),
    debut: date,
    fin: date,
    heures: z.number().positive().max(500).optional(),
  })
  .strict();

export const Decision = z
  .object({ decision: z.enum(['validé', 'refusé']), forcer: z.boolean().default(false) })
  .strict();

export const NouvelEchange = z
  .object({
    from: nom,
    dateFrom: date,
    codeFrom: texte(20).min(1),
    to: nom,
    dateTo: date,
    codeTo: texte(20).min(1),
    motif: texte(300).default(''),
  })
  .strict();

/** Offre ouverte à toute l'équipe (étape 7c) : pas encore de collègue ni de créneau en retour. */
export const OffreEchange = z
  .object({
    ouvert: z.literal(true),
    from: nom,
    dateFrom: date,
    codeFrom: texte(20).min(1),
    motif: texte(300).default(''),
  })
  .strict();

export const RepriseOffre = z.object({ dateTo: date, codeTo: texte(20).min(1) }).strict();

export const ReponseEchange = z.object({ accepte: z.boolean() }).strict();

export const DecisionSimple = z.object({ decision: z.enum(['validé', 'refusé']) }).strict();

export const NouveauSouhait = z
  .object({ name: nom, date, type: texte(80).min(1), comment: texte(300).default('') })
  .strict();

export const DecisionSouhait = z.object({ decision: z.enum(['accepté', 'refusé']) }).strict();

export const ConfigSouhaits = z
  .object({
    mois: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois au format AAAA-MM')
      .optional(),
    deadline: date.optional(),
    max: z.number().int().min(1).max(10).optional(),
  })
  .strict();

// ===================== PAIE (étape 6b) =====================

const mois = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois au format AAAA-MM');

export const NouvelleEcriture = z
  .object({
    name: nom,
    date,
    kind: z.enum(['credit', 'paiement', 'recup']),
    heures: z.number().positive().max(500),
    note: texte(200).default(''),
  })
  .strict();

export const ParamIdEcriture = z.object({ id: z.string().min(1).max(40) });

export const SoldeDepart = z.object({ name: nom, solde: texte(12) }).strict();

export const ClotureMois = z.object({ ym: mois }).strict();

export const ParamMois = z.object({ ym: mois });

export const Visa = z.object({ ym: mois, name: nom, vise: z.boolean() }).strict();

export const CorrectionFiche = z.object({ date, name: nom, saisie: texte(40) }).strict();

/** Vacations MAR (étape 6c). */
export const VacationMar = z
  .object({
    date: z.iso.date(),
    cle: z.enum(['astreinteOp', 'astreinte2', 'coroCs', 'csCoro', 'csApresMidi', 'csJournee']),
    valeur: valeurCase,
  })
  .strict();

export const OffMar = z
  .object({ date: z.iso.date(), off: z.array(z.string().trim().min(1).max(60)).max(40) })
  .strict();

export const ProfilMar = z
  .object({
    name: z.string().trim().min(1).max(60),
    statut: z.enum(['permanent', 'assistant', 'remplacant']),
    quotite: z.number().int(),
  })
  .strict();

// ===================== ÉQUIPE CHIRURGICALE (étape 8b) =====================

const specialites = SPECIALTIES.map((s) => s.id) as [SpecialiteId, ...SpecialiteId[]];

export const CongeChirurgien = z
  .object({ name: z.string().trim().min(1).max(60), debut: z.iso.date(), fin: z.iso.date() })
  .strict();

export const SpecialiteChirurgien = z
  .object({ name: z.string().trim().min(1).max(60), specialite: z.enum(specialites) })
  .strict();

export const ParamConge = z.object({ id: z.string().min(1).max(40) });
