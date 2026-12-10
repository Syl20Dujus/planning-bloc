CREATE TABLE `personnes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nom` text NOT NULL,
	`categorie` text NOT NULL,
	`mode` text NOT NULL,
	`identifiant` text NOT NULL,
	`mot_de_passe_hash` text,
	`doit_changer_mot_de_passe` integer DEFAULT false NOT NULL,
	`telephone` text DEFAULT '' NOT NULL,
	`courriel` text DEFAULT '' NOT NULL,
	`adresse` text DEFAULT '' NOT NULL,
	`date_entree` text DEFAULT '' NOT NULL,
	`anciennete_precedente` real DEFAULT 0 NOT NULL,
	`cree_le` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `personnes_identifiant_unique` ON `personnes` (`identifiant`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`personne_id` integer NOT NULL,
	`expire_le` integer NOT NULL,
	FOREIGN KEY (`personne_id`) REFERENCES `personnes`(`id`) ON UPDATE no action ON DELETE cascade
);
