ALTER TABLE `movimentos` ADD `lote` text;--> statement-breakpoint
ALTER TABLE `movimentos` ADD `desfaz` text;--> statement-breakpoint
CREATE UNIQUE INDEX `movimento_lote` ON `movimentos` (`lote`,`variante_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `movimento_desfaz` ON `movimentos` (`desfaz`,`variante_id`);--> statement-breakpoint
CREATE INDEX `movimento_data` ON `movimentos` (`criado_em`);