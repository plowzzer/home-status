CREATE TABLE `anotacao` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reserva_id` integer NOT NULL,
	`texto` text NOT NULL,
	`autor_id` integer,
	`criada_em` integer NOT NULL,
	FOREIGN KEY (`reserva_id`) REFERENCES `reserva`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`autor_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `anotacao_reserva` ON `anotacao` (`reserva_id`,`criada_em`);--> statement-breakpoint
CREATE TABLE `cliente` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`contato` text DEFAULT '' NOT NULL,
	`documento` text DEFAULT '' NOT NULL,
	`observacao` text DEFAULT '' NOT NULL,
	`nao_aceitar_de_novo` integer DEFAULT false NOT NULL,
	`criado_em` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cliente_nome` ON `cliente` (`nome`);--> statement-breakpoint
CREATE TABLE `modelo_mensagem` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`imovel_id` integer NOT NULL,
	`titulo` text NOT NULL,
	`texto` text NOT NULL,
	`criado_em` integer NOT NULL,
	FOREIGN KEY (`imovel_id`) REFERENCES `imovel`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `modelo_mensagem_imovel` ON `modelo_mensagem` (`imovel_id`);--> statement-breakpoint
ALTER TABLE `reserva` ADD `cliente_id` integer REFERENCES cliente(id);--> statement-breakpoint
ALTER TABLE `reserva` ADD `desistente` text;--> statement-breakpoint
ALTER TABLE `reserva` ADD `desistencia_data` text;--> statement-breakpoint
ALTER TABLE `reserva` ADD `valor_retido_centavos` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `reserva_cliente` ON `reserva` (`cliente_id`);