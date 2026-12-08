CREATE TABLE `property_listing` (
	`property_id` integer NOT NULL,
	`channel_id` integer NOT NULL,
	`listing_id` text NOT NULL,
	PRIMARY KEY(`property_id`, `channel_id`),
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`channel_id`) REFERENCES `channel`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `reservation` ADD `external_code` text DEFAULT '' NOT NULL;