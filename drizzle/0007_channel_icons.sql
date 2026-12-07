CREATE TABLE `property_disabled_channel` (
	`property_id` integer NOT NULL,
	`channel_id` integer NOT NULL,
	PRIMARY KEY(`property_id`, `channel_id`),
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`channel_id`) REFERENCES `channel`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `channel` ADD `icon` text DEFAULT 'handshake' NOT NULL;--> statement-breakpoint
ALTER TABLE `channel` ADD `active` integer DEFAULT true NOT NULL;--> statement-breakpoint
UPDATE `channel` SET `icon` = 'airbnb' WHERE `name` = 'Airbnb';--> statement-breakpoint
UPDATE `channel` SET `icon` = 'booking' WHERE `name` = 'Booking';
