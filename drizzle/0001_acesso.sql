CREATE TABLE `sessao` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` integer NOT NULL,
	`criada_em` integer NOT NULL,
	`expira_em` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tentativa_login` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chave` text NOT NULL,
	`em` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tentativa_login_chave` ON `tentativa_login` (`chave`,`em`);--> statement-breakpoint
CREATE TABLE `token_acesso` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tipo` text NOT NULL,
	`token_hash` text NOT NULL,
	`email` text NOT NULL,
	`papel` text,
	`usuario_id` integer,
	`criado_por_id` integer,
	`criado_em` integer NOT NULL,
	`expira_em` integer NOT NULL,
	`usado_em` integer,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`criado_por_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `token_acesso_hash_unico` ON `token_acesso` (`token_hash`);--> statement-breakpoint
CREATE INDEX `token_acesso_email` ON `token_acesso` (`email`);--> statement-breakpoint
CREATE TABLE `usuario` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`email` text NOT NULL,
	`senha_hash` text NOT NULL,
	`papel` text NOT NULL,
	`ativo` integer DEFAULT true NOT NULL,
	`criado_em` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_email_unico` ON `usuario` (`email`);