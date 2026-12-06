CREATE TABLE `ajuste_preco` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`imovel_id` integer NOT NULL,
	`inicio` text NOT NULL,
	`fim` text NOT NULL,
	`preco_centavos` integer NOT NULL,
	`estadia_minima` integer,
	`criado_em` integer NOT NULL,
	FOREIGN KEY (`imovel_id`) REFERENCES `imovel`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ajuste_imovel_inicio` ON `ajuste_preco` (`imovel_id`,`inicio`);--> statement-breakpoint
CREATE TABLE `bloqueio` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`imovel_id` integer NOT NULL,
	`inicio` text NOT NULL,
	`fim` text NOT NULL,
	`motivo` text DEFAULT '' NOT NULL,
	`criado_em` integer NOT NULL,
	FOREIGN KEY (`imovel_id`) REFERENCES `imovel`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `bloqueio_imovel_inicio` ON `bloqueio` (`imovel_id`,`inicio`);--> statement-breakpoint
CREATE TABLE `canal` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `canal_nome_unico` ON `canal` (`nome`);--> statement-breakpoint
CREATE TABLE `imovel` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`checkin_padrao` text DEFAULT '15:00' NOT NULL,
	`checkout_padrao` text DEFAULT '11:00' NOT NULL,
	`preco_base_centavos` integer NOT NULL,
	`ativo` integer DEFAULT true NOT NULL,
	`criado_em` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reserva` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`imovel_id` integer NOT NULL,
	`canal_id` integer NOT NULL,
	`entrada` text NOT NULL,
	`saida` text NOT NULL,
	`hospedes` integer NOT NULL,
	`valor_bruto_centavos` integer NOT NULL,
	`estado` text DEFAULT 'confirmada' NOT NULL,
	`criada_em` integer NOT NULL,
	`cancelada_em` integer,
	FOREIGN KEY (`imovel_id`) REFERENCES `imovel`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`canal_id`) REFERENCES `canal`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `reserva_imovel_entrada` ON `reserva` (`imovel_id`,`entrada`);--> statement-breakpoint
CREATE TABLE `usuario_imovel` (
	`usuario_id` integer NOT NULL,
	`imovel_id` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`imovel_id`) REFERENCES `imovel`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_imovel_unico` ON `usuario_imovel` (`usuario_id`,`imovel_id`);
--> statement-breakpoint
INSERT INTO `canal` (`nome`) VALUES ('Airbnb'), ('Booking'), ('Direto');
