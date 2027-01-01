CREATE TABLE `codigos` (
	`pessoa_id` text PRIMARY KEY NOT NULL,
	`segredo` text NOT NULL,
	`ligado_em` integer,
	`ultimo_usado` integer DEFAULT 0 NOT NULL,
	`erros` integer DEFAULT 0 NOT NULL,
	`esperar_ate` integer,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `loja` (
	`id` integer PRIMARY KEY NOT NULL,
	`nome` text NOT NULL,
	`cnpj` text NOT NULL,
	`whatsapp` text NOT NULL,
	`endereco` text NOT NULL,
	`cidade` text NOT NULL,
	`instagram` text NOT NULL,
	`minimo` integer NOT NULL,
	`avisar_minimo` integer NOT NULL,
	`etiquetas` integer NOT NULL,
	`bloquear` integer NOT NULL,
	CONSTRAINT "uma_loja" CHECK("loja"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `pedido_passos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`venda_id` integer NOT NULL,
	`passo` text NOT NULL,
	`rastreio` text,
	`pessoa_id` text NOT NULL,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`voltou_em` integer,
	FOREIGN KEY (`venda_id`) REFERENCES `vendas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `passo_unico` ON `pedido_passos` (`venda_id`,`passo`) WHERE voltou_em is null;--> statement-breakpoint
CREATE INDEX `passo_venda` ON `pedido_passos` (`venda_id`);--> statement-breakpoint
CREATE TABLE `troca_itens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`troca_id` integer NOT NULL,
	`sentido` text NOT NULL,
	`variante_id` integer NOT NULL,
	`origem` integer,
	`quantidade` integer NOT NULL,
	`valor` integer NOT NULL,
	`custo` integer NOT NULL,
	FOREIGN KEY (`troca_id`) REFERENCES `trocas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`variante_id`) REFERENCES `variantes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`origem`) REFERENCES `trocas`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "troca_item_valido" CHECK("troca_itens"."quantidade" > 0 and "troca_itens"."valor" >= 0)
);
--> statement-breakpoint
CREATE INDEX `troca_item_troca` ON `troca_itens` (`troca_id`);--> statement-breakpoint
CREATE TABLE `trocas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lote` text NOT NULL,
	`venda_id` integer NOT NULL,
	`caixa_id` integer NOT NULL,
	`pessoa_id` text NOT NULL,
	`tipo` text NOT NULL,
	`defeito` integer DEFAULT false NOT NULL,
	`frete` integer DEFAULT 0 NOT NULL,
	`diferenca` integer NOT NULL,
	`forma` text,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`desfeita_em` integer,
	`desfeita_por` text,
	FOREIGN KEY (`venda_id`) REFERENCES `vendas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`caixa_id`) REFERENCES `caixas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`desfeita_por`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "troca_forma" CHECK(("trocas"."diferenca" = 0) = ("trocas"."forma" is null) and ("trocas"."diferenca" >= 0 or "trocas"."forma" = 'pix'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trocas_lote_unique` ON `trocas` (`lote`);--> statement-breakpoint
CREATE INDEX `troca_venda` ON `trocas` (`venda_id`);--> statement-breakpoint
CREATE INDEX `troca_caixa` ON `trocas` (`caixa_id`);--> statement-breakpoint
CREATE INDEX `troca_data` ON `trocas` (`criado_em`);--> statement-breakpoint
ALTER TABLE `user` ADD `visto_em` integer;