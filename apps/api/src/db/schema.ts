/**
 * Schéma SQLite (Drizzle). Les coordonnées personnelles (téléphone, courriel, adresse) ne vivent qu'ici, en base :
 * jamais dans le dépôt.
 */
import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Categorie, Mode } from '@planning/domain';

export const personnes = sqliteTable('personnes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nom: text('nom').notNull(),
  categorie: text('categorie').$type<Categorie>().notNull(),
  mode: text('mode').$type<Mode>().notNull(),
  /** Identifiant de connexion, unique sans distinction de casse (stocké en minuscules). */
  identifiant: text('identifiant').notNull().unique(),
  /** Empreinte argon2id, ou empreinte SHA-256 héritée de l'ancienne appli (convertie à la première connexion). */
  motDePasseHash: text('mot_de_passe_hash'),
  doitChangerMotDePasse: integer('doit_changer_mot_de_passe', { mode: 'boolean' }).notNull().default(false),
  telephone: text('telephone').notNull().default(''),
  courriel: text('courriel').notNull().default(''),
  adresse: text('adresse').notNull().default(''),
  dateEntree: text('date_entree').notNull().default(''),
  anciennetePrecedente: real('anciennete_precedente').notNull().default(0),
  creeLe: text('cree_le')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const sessions = sqliteTable('sessions', {
  /** SHA-256 du jeton envoyé dans le cookie : le jeton lui-même n'est jamais stocké. */
  id: text('id').primaryKey(),
  personneId: integer('personne_id')
    .notNull()
    .references(() => personnes.id, { onDelete: 'cascade' }),
  expireLe: integer('expire_le').notNull(),
});

/**
 * Données du planning modifiées par les éditeurs, une ligne par partie (`overrides`, `casesGabarit`), en JSON.
 * Le reste du planning vient des référentiels du paquet métier.
 */
export const planningDonnees = sqliteTable('planning_donnees', {
  cle: text('cle').primaryKey(),
  valeur: text('valeur', { mode: 'json' }).notNull(),
  modifieLe: text('modifie_le')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

/** Journal des modifications (onglet Historique de l'ancienne appli). */
export const journal = sqliteTable('journal', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  horodatage: text('horodatage')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  personneId: integer('personne_id').references(() => personnes.id, { onDelete: 'set null' }),
  /** Libellé du mode de l'auteur au moment de la modification. */
  role: text('role').notNull(),
  /** iade, mar ou chir. */
  cat: text('cat').notNull(),
  texte: text('texte').notNull(),
});

/**
 * Lien d'abonnement à l'agenda d'une personne (un par personne). Seule l'empreinte SHA-256 du jeton est gardée :
 * le lien n'est montré qu'à sa création ; en créer un nouveau révoque l'ancien.
 */
export const agendaJetons = sqliteTable('agenda_jetons', {
  personneId: integer('personne_id')
    .primaryKey()
    .references(() => personnes.id, { onDelete: 'cascade' }),
  empreinte: text('empreinte').notNull().unique(),
  creeLe: text('cree_le')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export type Personne = typeof personnes.$inferSelect;
