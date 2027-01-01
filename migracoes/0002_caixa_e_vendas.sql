CREATE TABLE `caixas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`inicial` integer NOT NULL,
	`aberto_por` text NOT NULL,
	`aberto_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`esperado` integer,
	`contado` integer,
	`observacao` text,
	`fechado_por` text,
	`fechado_em` integer,
	FOREIGN KEY (`aberto_por`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`fechado_por`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "inicial_valido" CHECK("caixas"."inicial" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `um_caixa_aberto` ON `caixas` ((fechado_em is null)) WHERE fechado_em is null;--> statement-breakpoint
CREATE TABLE `lancamentos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lote` text NOT NULL,
	`caixa_id` integer NOT NULL,
	`tipo` text NOT NULL,
	`valor` integer NOT NULL,
	`descricao` text NOT NULL,
	`pessoa_id` text NOT NULL,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`caixa_id`) REFERENCES `caixas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "lancamento_com_valor" CHECK("lancamentos"."valor" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lancamentos_lote_unique` ON `lancamentos` (`lote`);--> statement-breakpoint
CREATE INDEX `lancamento_caixa` ON `lancamentos` (`caixa_id`);--> statement-breakpoint
CREATE TABLE `pagamentos` (
	`venda_id` integer NOT NULL,
	`forma` text NOT NULL,
	`valor` integer NOT NULL,
	`recebido` integer NOT NULL,
	PRIMARY KEY(`venda_id`, `forma`),
	FOREIGN KEY (`venda_id`) REFERENCES `vendas`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "pagamento_valido" CHECK("pagamentos"."valor" > 0 and "pagamentos"."recebido" >= "pagamentos"."valor")
);
--> statement-breakpoint
CREATE TABLE `venda_itens` (
	`venda_id` integer NOT NULL,
	`variante_id` integer NOT NULL,
	`quantidade` integer NOT NULL,
	`preco` integer NOT NULL,
	`custo` integer NOT NULL,
	PRIMARY KEY(`venda_id`, `variante_id`),
	FOREIGN KEY (`venda_id`) REFERENCES `vendas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`variante_id`) REFERENCES `variantes`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "item_com_quantidade" CHECK("venda_itens"."quantidade" > 0)
);
--> statement-breakpoint
CREATE INDEX `item_variante` ON `venda_itens` (`variante_id`);--> statement-breakpoint
CREATE TABLE `vendas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lote` text NOT NULL,
	`caixa_id` integer NOT NULL,
	`pessoa_id` text NOT NULL,
	`cliente` text,
	`entrega` text NOT NULL,
	`endereco` text,
	`subtotal` integer NOT NULL,
	`desconto` integer DEFAULT 0 NOT NULL,
	`frete` integer DEFAULT 0 NOT NULL,
	`total` integer NOT NULL,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`desfeita_em` integer,
	`desfeita_por` text,
	FOREIGN KEY (`caixa_id`) REFERENCES `caixas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`desfeita_por`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "total_confere" CHECK("vendas"."total" = "vendas"."subtotal" - "vendas"."desconto" + "vendas"."frete" and "vendas"."total" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vendas_lote_unique` ON `vendas` (`lote`);--> statement-breakpoint
CREATE INDEX `venda_caixa` ON `vendas` (`caixa_id`);--> statement-breakpoint
CREATE INDEX `venda_data` ON `vendas` (`criado_em`);