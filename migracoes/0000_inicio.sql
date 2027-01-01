CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `aparelhos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token_hash` text NOT NULL,
	`descricao` text,
	`ultima_pessoa_id` text,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`usado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`ultima_pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `aparelhos_token_hash_unique` ON `aparelhos` (`token_hash`);--> statement-breakpoint
CREATE TABLE `atividades` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pessoa_id` text NOT NULL,
	`produto_id` integer,
	`descricao` text NOT NULL,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `atividade_produto` ON `atividades` (`produto_id`,`criado_em`);--> statement-breakpoint
CREATE TABLE `cores` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`nome` text NOT NULL,
	`hex` text NOT NULL,
	`ordem` integer NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cor_unica` ON `cores` (`produto_id`,`nome`);--> statement-breakpoint
CREATE TABLE `erros_de_pin` (
	`aparelho_id` integer NOT NULL,
	`pessoa_id` text NOT NULL,
	`erros` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`aparelho_id`, `pessoa_id`),
	FOREIGN KEY (`aparelho_id`) REFERENCES `aparelhos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `movimentos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`variante_id` integer NOT NULL,
	`tipo` text NOT NULL,
	`quantidade` integer NOT NULL,
	`saldo` integer NOT NULL,
	`motivo` text NOT NULL,
	`pessoa_id` text NOT NULL,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`variante_id`) REFERENCES `variantes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "movimento_com_quantidade" CHECK("movimentos"."quantidade" <> 0)
);
--> statement-breakpoint
CREATE INDEX `movimento_variante` ON `movimentos` (`variante_id`,`criado_em`);--> statement-breakpoint
CREATE TABLE `pins` (
	`pessoa_id` text PRIMARY KEY NOT NULL,
	`hash` text NOT NULL,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `produtos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`codigo` text NOT NULL,
	`nome` text NOT NULL,
	`categoria` text NOT NULL,
	`custo` integer DEFAULT 0 NOT NULL,
	`preco` integer NOT NULL,
	`minimo` integer DEFAULT 3 NOT NULL,
	`foto` text,
	`fora_de_linha_em` integer,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`atualizado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT "custo_valido" CHECK("produtos"."custo" >= 0),
	CONSTRAINT "preco_valido" CHECK("produtos"."preco" > 0),
	CONSTRAINT "minimo_valido" CHECK("produtos"."minimo" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `produtos_codigo_unique` ON `produtos` (`codigo`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`ativo` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `variantes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`cor_id` integer NOT NULL,
	`tamanho` text NOT NULL,
	`sku` text NOT NULL,
	`ean` text NOT NULL,
	`quantidade` integer DEFAULT 0 NOT NULL,
	`ativa` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cor_id`) REFERENCES `cores`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "sem_estoque_negativo" CHECK("variantes"."quantidade" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `variantes_sku_unique` ON `variantes` (`sku`);--> statement-breakpoint
CREATE UNIQUE INDEX `variantes_ean_unique` ON `variantes` (`ean`);--> statement-breakpoint
CREATE UNIQUE INDEX `variante_unica` ON `variantes` (`cor_id`,`tamanho`);--> statement-breakpoint
CREATE INDEX `variante_produto` ON `variantes` (`produto_id`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
