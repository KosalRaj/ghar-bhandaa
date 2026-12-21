CREATE TABLE `tenant_invites` (
	`tenant_id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenant_invites_token_hash_unique` ON `tenant_invites` (`token_hash`);--> statement-breakpoint
DROP INDEX `tenants_email_unique`;--> statement-breakpoint
DROP INDEX `tenants_email_idx`;--> statement-breakpoint
ALTER TABLE `tenants` ADD `user_id` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `tenants_user_idx` ON `tenants` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_landlord_email_idx` ON `tenants` (`landlord_id`,`email`);