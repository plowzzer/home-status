CREATE TABLE `category` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`direction` text NOT NULL,
	`system` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_direction_name_unique` ON `category` (`direction`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `category_system_unique` ON `category` (`system`);--> statement-breakpoint
CREATE TABLE `ledger_entry` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`category_id` integer NOT NULL,
	`property_id` integer,
	`reservation_id` integer,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ledger_entry_date` ON `ledger_entry` (`date`);--> statement-breakpoint
CREATE INDEX `ledger_entry_reservation` ON `ledger_entry` (`reservation_id`);
--> statement-breakpoint
INSERT INTO `category` (`name`, `direction`, `system`) VALUES
  ('Aluguel', 'in', 'rent'),
  ('Outras receitas', 'in', NULL),
  ('Limpeza', 'out', NULL),
  ('Utensílios', 'out', NULL),
  ('Manutenção', 'out', NULL),
  ('Condomínio', 'out', NULL),
  ('Impostos', 'out', NULL),
  ('Serviços', 'out', NULL),
  ('Taxa de plataforma', 'out', 'platform_fee'),
  ('Devolução ao hóspede', 'out', 'refund'),
  ('Outros', 'out', NULL);
