CREATE TABLE `cash_movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`description` text NOT NULL,
	`expense_type_id` text,
	`category_id` integer,
	`reference_month` text,
	`supplier_id` integer,
	`supplier_payment_id` integer,
	`idempotency_key` text,
	`voided_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`expense_type_id`) REFERENCES `expense_types`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`supplier_payment_id`) REFERENCES `supplier_payments`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "cash_movements_amount_positive" CHECK("cash_movements"."amount_cents" > 0),
	CONSTRAINT "cash_movements_expense_fields" CHECK(("cash_movements"."kind" = 'despesa' AND "cash_movements"."expense_type_id" IS NOT NULL AND "cash_movements"."category_id" IS NOT NULL)
        OR ("cash_movements"."kind" <> 'despesa' AND "cash_movements"."expense_type_id" IS NULL AND "cash_movements"."category_id" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cash_movements_supplier_payment_id_unique` ON `cash_movements` (`supplier_payment_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `cash_movements_idempotency_key_unique` ON `cash_movements` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `cash_movements_date` ON `cash_movements` (`date`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`seed_key` text,
	`archived_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_seed_key_unique` ON `categories` (`seed_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_nocase` ON `categories` ("name" COLLATE NOCASE);--> statement-breakpoint
CREATE TABLE `expense_types` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `installments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`payable_id` integer NOT NULL,
	`number` integer NOT NULL,
	`due_date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	FOREIGN KEY (`payable_id`) REFERENCES `payables`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "installments_amount_positive" CHECK("installments"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX `installments_payable` ON `installments` (`payable_id`);--> statement-breakpoint
CREATE INDEX `installments_due` ON `installments` (`due_date`);--> statement-breakpoint
CREATE TABLE `payable_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`payable_id` integer NOT NULL,
	`position` integer NOT NULL,
	`description` text NOT NULL,
	`quantity_milli` integer NOT NULL,
	`unit_price_cents` integer NOT NULL,
	`total_cents` integer NOT NULL,
	FOREIGN KEY (`payable_id`) REFERENCES `payables`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "payable_items_qty_positive" CHECK("payable_items"."quantity_milli" > 0),
	CONSTRAINT "payable_items_price_positive" CHECK("payable_items"."unit_price_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX `payable_items_payable` ON `payable_items` (`payable_id`);--> statement-breakpoint
CREATE TABLE `payables` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`supplier_id` integer NOT NULL,
	`order_date` text NOT NULL,
	`payment_method` text NOT NULL,
	`reference` text,
	`notes` text,
	`default_expense_type_id` text,
	`default_category_id` integer,
	`total_cents` integer NOT NULL,
	`idempotency_key` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`default_expense_type_id`) REFERENCES `expense_types`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`default_category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payables_total_positive" CHECK("payables"."total_cents" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payables_idempotency_key_unique` ON `payables` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `payables_supplier` ON `payables` (`supplier_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `supplier_payment_revisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`supplier_payment_id` integer NOT NULL,
	`action` text NOT NULL,
	`snapshot` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`supplier_payment_id`) REFERENCES `supplier_payments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `supplier_payment_revisions_payment` ON `supplier_payment_revisions` (`supplier_payment_id`);--> statement-breakpoint
CREATE TABLE `supplier_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`installment_id` integer NOT NULL,
	`payable_id` integer NOT NULL,
	`supplier_id` integer NOT NULL,
	`paid_date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`method` text NOT NULL,
	`expense_type_id` text NOT NULL,
	`category_id` integer NOT NULL,
	`notes` text,
	`idempotency_key` text NOT NULL,
	`voided_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`installment_id`) REFERENCES `installments`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`payable_id`) REFERENCES `payables`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`expense_type_id`) REFERENCES `expense_types`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "supplier_payments_amount_positive" CHECK("supplier_payments"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_payments_idempotency_key_unique` ON `supplier_payments` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `supplier_payments_installment` ON `supplier_payments` (`installment_id`);--> statement-breakpoint
CREATE INDEX `supplier_payments_payable` ON `supplier_payments` (`payable_id`);--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`contact_name` text,
	`phone` text,
	`email` text,
	`notes` text,
	`archived_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `suppliers_name` ON `suppliers` (`name`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'owner' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);