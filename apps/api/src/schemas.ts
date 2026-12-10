/** Validation Zod de tout ce qui entre dans l'API (corps, paramètres). */
import { z } from 'zod';
import { CATEGORIES, LONGUEUR_MIN_MOT_DE_PASSE, MODE_LABELS, type Mode } from '@planning/domain';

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
