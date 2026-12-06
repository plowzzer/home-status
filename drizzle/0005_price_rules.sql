CREATE TABLE `price_rule` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`property_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `price_rule_property` ON `price_rule` (`property_id`);--> statement-breakpoint
CREATE TABLE `price_rule_version` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`rule_id` integer NOT NULL,
	`effective_from` text NOT NULL,
	`ended` integer DEFAULT false NOT NULL,
	`weekdays` integer NOT NULL,
	`kind` text NOT NULL,
	`value` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`rule_id`) REFERENCES `price_rule`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `price_rule_version_rule` ON `price_rule_version` (`rule_id`,`effective_from`);