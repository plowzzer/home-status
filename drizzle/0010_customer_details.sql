CREATE TABLE `companion` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reservation_id` integer NOT NULL,
	`name` text NOT NULL,
	`document` text DEFAULT '' NOT NULL,
	`birth_date` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `companion_reservation` ON `companion` (`reservation_id`);--> statement-breakpoint
ALTER TABLE `customer` ADD `phone` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `email` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `address` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `city` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `id_card` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `birth_date` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `nationality` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `marital_status` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `occupation` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `how_found` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `preferences` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `customer` ADD `pet` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `reservation` ADD `car_plate` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `reservation` ADD `car_model` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `reservation` ADD `customer_not_staying` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `customer` SET `email` = `contact` WHERE `contact` LIKE '%@%';--> statement-breakpoint
UPDATE `customer` SET `phone` = `contact` WHERE `contact` NOT LIKE '%@%';
