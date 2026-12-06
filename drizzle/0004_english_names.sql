ALTER TABLE `ajuste_preco` RENAME TO `price_adjustment`;
--> statement-breakpoint
ALTER TABLE `anotacao` RENAME TO `note`;
--> statement-breakpoint
ALTER TABLE `bloqueio` RENAME TO `block`;
--> statement-breakpoint
ALTER TABLE `canal` RENAME TO `channel`;
--> statement-breakpoint
ALTER TABLE `cliente` RENAME TO `customer`;
--> statement-breakpoint
ALTER TABLE `configuracao` RENAME TO `settings`;
--> statement-breakpoint
ALTER TABLE `imovel` RENAME TO `property`;
--> statement-breakpoint
ALTER TABLE `modelo_mensagem` RENAME TO `message_template`;
--> statement-breakpoint
ALTER TABLE `reserva` RENAME TO `reservation`;
--> statement-breakpoint
ALTER TABLE `sessao` RENAME TO `session`;
--> statement-breakpoint
ALTER TABLE `tentativa_login` RENAME TO `login_attempt`;
--> statement-breakpoint
ALTER TABLE `token_acesso` RENAME TO `access_token`;
--> statement-breakpoint
ALTER TABLE `usuario` RENAME TO `user`;
--> statement-breakpoint
ALTER TABLE `usuario_imovel` RENAME TO `user_property`;
--> statement-breakpoint
ALTER TABLE `price_adjustment` RENAME COLUMN `imovel_id` TO `property_id`;
--> statement-breakpoint
ALTER TABLE `price_adjustment` RENAME COLUMN `inicio` TO `start`;
--> statement-breakpoint
ALTER TABLE `price_adjustment` RENAME COLUMN `fim` TO `end`;
--> statement-breakpoint
ALTER TABLE `price_adjustment` RENAME COLUMN `preco_centavos` TO `price_cents`;
--> statement-breakpoint
ALTER TABLE `price_adjustment` RENAME COLUMN `estadia_minima` TO `minimum_stay`;
--> statement-breakpoint
ALTER TABLE `price_adjustment` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `note` RENAME COLUMN `reserva_id` TO `reservation_id`;
--> statement-breakpoint
ALTER TABLE `note` RENAME COLUMN `texto` TO `text`;
--> statement-breakpoint
ALTER TABLE `note` RENAME COLUMN `autor_id` TO `author_id`;
--> statement-breakpoint
ALTER TABLE `note` RENAME COLUMN `criada_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `block` RENAME COLUMN `imovel_id` TO `property_id`;
--> statement-breakpoint
ALTER TABLE `block` RENAME COLUMN `inicio` TO `start`;
--> statement-breakpoint
ALTER TABLE `block` RENAME COLUMN `fim` TO `end`;
--> statement-breakpoint
ALTER TABLE `block` RENAME COLUMN `motivo` TO `reason`;
--> statement-breakpoint
ALTER TABLE `block` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `channel` RENAME COLUMN `nome` TO `name`;
--> statement-breakpoint
ALTER TABLE `customer` RENAME COLUMN `nome` TO `name`;
--> statement-breakpoint
ALTER TABLE `customer` RENAME COLUMN `contato` TO `contact`;
--> statement-breakpoint
ALTER TABLE `customer` RENAME COLUMN `documento` TO `document`;
--> statement-breakpoint
ALTER TABLE `customer` RENAME COLUMN `observacao` TO `remarks`;
--> statement-breakpoint
ALTER TABLE `customer` RENAME COLUMN `nao_aceitar_de_novo` TO `do_not_accept_again`;
--> statement-breakpoint
ALTER TABLE `customer` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `settings` RENAME COLUMN `chave` TO `key`;
--> statement-breakpoint
ALTER TABLE `settings` RENAME COLUMN `valor` TO `value`;
--> statement-breakpoint
ALTER TABLE `settings` RENAME COLUMN `atualizado_em` TO `updated_at`;
--> statement-breakpoint
ALTER TABLE `property` RENAME COLUMN `nome` TO `name`;
--> statement-breakpoint
ALTER TABLE `property` RENAME COLUMN `checkin_padrao` TO `default_checkin_time`;
--> statement-breakpoint
ALTER TABLE `property` RENAME COLUMN `checkout_padrao` TO `default_checkout_time`;
--> statement-breakpoint
ALTER TABLE `property` RENAME COLUMN `preco_base_centavos` TO `base_price_cents`;
--> statement-breakpoint
ALTER TABLE `property` RENAME COLUMN `ativo` TO `active`;
--> statement-breakpoint
ALTER TABLE `property` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `message_template` RENAME COLUMN `imovel_id` TO `property_id`;
--> statement-breakpoint
ALTER TABLE `message_template` RENAME COLUMN `titulo` TO `title`;
--> statement-breakpoint
ALTER TABLE `message_template` RENAME COLUMN `texto` TO `text`;
--> statement-breakpoint
ALTER TABLE `message_template` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `imovel_id` TO `property_id`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `canal_id` TO `channel_id`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `cliente_id` TO `customer_id`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `entrada` TO `check_in`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `saida` TO `check_out`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `hospedes` TO `guests`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `valor_bruto_centavos` TO `gross_amount_cents`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `estado` TO `state`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `criada_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `cancelada_em` TO `cancelled_at`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `desistente` TO `cancelled_by`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `desistencia_data` TO `cancellation_date`;
--> statement-breakpoint
ALTER TABLE `reservation` RENAME COLUMN `valor_retido_centavos` TO `retained_amount_cents`;
--> statement-breakpoint
ALTER TABLE `session` RENAME COLUMN `usuario_id` TO `user_id`;
--> statement-breakpoint
ALTER TABLE `session` RENAME COLUMN `criada_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `session` RENAME COLUMN `expira_em` TO `expires_at`;
--> statement-breakpoint
ALTER TABLE `login_attempt` RENAME COLUMN `chave` TO `key`;
--> statement-breakpoint
ALTER TABLE `login_attempt` RENAME COLUMN `em` TO `attempted_at`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `tipo` TO `type`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `papel` TO `role`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `usuario_id` TO `user_id`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `criado_por_id` TO `created_by_id`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `expira_em` TO `expires_at`;
--> statement-breakpoint
ALTER TABLE `access_token` RENAME COLUMN `usado_em` TO `used_at`;
--> statement-breakpoint
ALTER TABLE `user` RENAME COLUMN `nome` TO `name`;
--> statement-breakpoint
ALTER TABLE `user` RENAME COLUMN `senha_hash` TO `password_hash`;
--> statement-breakpoint
ALTER TABLE `user` RENAME COLUMN `papel` TO `role`;
--> statement-breakpoint
ALTER TABLE `user` RENAME COLUMN `ativo` TO `active`;
--> statement-breakpoint
ALTER TABLE `user` RENAME COLUMN `criado_em` TO `created_at`;
--> statement-breakpoint
ALTER TABLE `user_property` RENAME COLUMN `usuario_id` TO `user_id`;
--> statement-breakpoint
ALTER TABLE `user_property` RENAME COLUMN `imovel_id` TO `property_id`;
--> statement-breakpoint
DROP INDEX `ajuste_imovel_inicio`;
--> statement-breakpoint
CREATE INDEX `adjustment_property_start` ON `price_adjustment` (`property_id`,`start`);
--> statement-breakpoint
DROP INDEX `anotacao_reserva`;
--> statement-breakpoint
CREATE INDEX `note_reservation` ON `note` (`reservation_id`,`created_at`);
--> statement-breakpoint
DROP INDEX `bloqueio_imovel_inicio`;
--> statement-breakpoint
CREATE INDEX `block_property_start` ON `block` (`property_id`,`start`);
--> statement-breakpoint
DROP INDEX `canal_nome_unico`;
--> statement-breakpoint
CREATE UNIQUE INDEX `channel_name_unique` ON `channel` (`name`);
--> statement-breakpoint
DROP INDEX `cliente_nome`;
--> statement-breakpoint
CREATE INDEX `customer_name` ON `customer` (`name`);
--> statement-breakpoint
DROP INDEX `modelo_mensagem_imovel`;
--> statement-breakpoint
CREATE INDEX `template_message_property` ON `message_template` (`property_id`);
--> statement-breakpoint
DROP INDEX `reserva_imovel_entrada`;
--> statement-breakpoint
CREATE INDEX `reservation_property_check_in` ON `reservation` (`property_id`,`check_in`);
--> statement-breakpoint
DROP INDEX `reserva_cliente`;
--> statement-breakpoint
CREATE INDEX `reservation_customer` ON `reservation` (`customer_id`);
--> statement-breakpoint
DROP INDEX `tentativa_login_chave`;
--> statement-breakpoint
CREATE INDEX `attempt_login_key` ON `login_attempt` (`key`,`attempted_at`);
--> statement-breakpoint
DROP INDEX `token_acesso_hash_unico`;
--> statement-breakpoint
CREATE UNIQUE INDEX `token_access_hash_unique` ON `access_token` (`token_hash`);
--> statement-breakpoint
DROP INDEX `token_acesso_email`;
--> statement-breakpoint
CREATE INDEX `token_access_email` ON `access_token` (`email`);
--> statement-breakpoint
DROP INDEX `usuario_email_unico`;
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);
--> statement-breakpoint
DROP INDEX `usuario_imovel_unico`;
--> statement-breakpoint
CREATE UNIQUE INDEX `user_property_unique` ON `user_property` (`user_id`,`property_id`);
--> statement-breakpoint
UPDATE `user` SET `role` = CASE `role` WHEN 'dono' THEN 'owner' WHEN 'gestor' THEN 'manager' WHEN 'equipe' THEN 'staff' ELSE `role` END;
--> statement-breakpoint
UPDATE `access_token` SET `role` = CASE `role` WHEN 'dono' THEN 'owner' WHEN 'gestor' THEN 'manager' WHEN 'equipe' THEN 'staff' ELSE `role` END, `type` = CASE `type` WHEN 'convite' THEN 'invitation' WHEN 'recuperacao' THEN 'recovery' ELSE `type` END;
--> statement-breakpoint
UPDATE `reservation` SET `state` = CASE `state` WHEN 'confirmada' THEN 'confirmed' WHEN 'cancelada' THEN 'cancelled' ELSE `state` END, `cancelled_by` = CASE `cancelled_by` WHEN 'hospede' THEN 'guest' WHEN 'anfitriao' THEN 'host' WHEN 'plataforma' THEN 'platform' ELSE `cancelled_by` END;
--> statement-breakpoint
UPDATE `settings` SET `key` = CASE `key` WHEN 'segredo_sessao' THEN 'session_secret' WHEN 'inicios' THEN 'starts' ELSE `key` END;
