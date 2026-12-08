CREATE TABLE `property_amenity` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`property_id` integer NOT NULL,
	`key` text,
	`custom_name` text,
	`category` text,
	`status` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `amenity_property` ON `property_amenity` (`property_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `amenity_property_key` ON `property_amenity` (`property_id`,`key`);--> statement-breakpoint
CREATE TABLE `property_photo` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`property_id` integer NOT NULL,
	`file` text NOT NULL,
	`mime` text NOT NULL,
	`caption` text DEFAULT '' NOT NULL,
	`cover` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `photo_property` ON `property_photo` (`property_id`);--> statement-breakpoint
CREATE TABLE `property_sheet` (
	`property_id` integer PRIMARY KEY NOT NULL,
	`property_type` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`max_guests` integer,
	`bedrooms` integer,
	`beds` integer,
	`bathrooms` real,
	`beds_detail` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`house_guide` text DEFAULT '' NOT NULL,
	`house_rules` text DEFAULT '' NOT NULL,
	`arrival` text DEFAULT '' NOT NULL,
	`departure` text DEFAULT '' NOT NULL,
	`parking` text DEFAULT '' NOT NULL,
	`neighborhood` text DEFAULT '' NOT NULL,
	`wifi_name` text DEFAULT '' NOT NULL,
	`wifi_password` text DEFAULT '' NOT NULL,
	`lock_code` text DEFAULT '' NOT NULL,
	`key_location` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action
);
