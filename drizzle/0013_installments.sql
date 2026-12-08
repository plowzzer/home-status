CREATE TABLE `installment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reservation_id` integer NOT NULL,
	`due_date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `installment_reservation` ON `installment` (`reservation_id`,`due_date`);--> statement-breakpoint
ALTER TABLE `reservation` ADD `monthly_amount_cents` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Recebimento à parte: se já existe uma categoria de entrada com esse nome, é ela que passa a valer.
UPDATE `category` SET `system` = 'extra' WHERE `direction` = 'in' AND `system` IS NULL AND `name` = 'Recebimento à parte';
--> statement-breakpoint
INSERT INTO `category` (`name`, `direction`, `system`)
  SELECT 'Recebimento à parte', 'in', 'extra' WHERE NOT EXISTS (SELECT 1 FROM `category` WHERE `system` = 'extra');
