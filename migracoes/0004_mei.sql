CREATE TABLE `vendas_de_fora` (
	`mes` text PRIMARY KEY NOT NULL,
	`valor` integer NOT NULL,
	`pessoa_id` text NOT NULL,
	`atualizado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "fora_valido" CHECK("vendas_de_fora"."valor" >= 0)
);
