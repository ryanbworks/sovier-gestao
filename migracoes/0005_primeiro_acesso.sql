CREATE TABLE `convites` (
	`pessoa_id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`vence_em` integer NOT NULL,
	FOREIGN KEY (`pessoa_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `convites_token_hash_unique` ON `convites` (`token_hash`);