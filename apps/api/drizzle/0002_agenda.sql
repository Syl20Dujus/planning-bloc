CREATE TABLE `agenda_jetons` (
	`personne_id` integer PRIMARY KEY NOT NULL,
	`empreinte` text NOT NULL,
	`cree_le` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`personne_id`) REFERENCES `personnes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agenda_jetons_empreinte_unique` ON `agenda_jetons` (`empreinte`);