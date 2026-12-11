CREATE TABLE `journal` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`horodatage` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`personne_id` integer,
	`role` text NOT NULL,
	`cat` text NOT NULL,
	`texte` text NOT NULL,
	FOREIGN KEY (`personne_id`) REFERENCES `personnes`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `planning_donnees` (
	`cle` text PRIMARY KEY NOT NULL,
	`valeur` text NOT NULL,
	`modifie_le` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
