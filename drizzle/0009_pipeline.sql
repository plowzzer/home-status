CREATE TABLE `pipeline_card` (
	`reservation_id` integer PRIMARY KEY NOT NULL,
	`stage_id` integer,
	`closed_at` integer,
	FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`stage_id`) REFERENCES `pipeline_stage`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `pipeline_stage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`property_id` integer NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL,
	`template_id` integer,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`template_id`) REFERENCES `message_template`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `pipeline_stage_property` ON `pipeline_stage` (`property_id`,`position`);--> statement-breakpoint
CREATE TABLE `pipeline_task` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`stage_id` integer NOT NULL,
	`title` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`stage_id`) REFERENCES `pipeline_stage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pipeline_task_stage` ON `pipeline_task` (`stage_id`,`position`);--> statement-breakpoint
CREATE TABLE `pipeline_task_done` (
	`reservation_id` integer NOT NULL,
	`task_id` integer NOT NULL,
	PRIMARY KEY(`reservation_id`, `task_id`),
	FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `pipeline_task`(`id`) ON UPDATE no action ON DELETE cascade
);
