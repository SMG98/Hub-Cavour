CREATE TABLE `customer_order_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`position` integer NOT NULL,
	`product_type` text NOT NULL,
	`description` text,
	`quantity` integer NOT NULL,
	`unit_price_cents` integer,
	`total_cents` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `customer_orders`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "customer_order_items_qty_positive" CHECK("customer_order_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `customer_order_items_order` ON `customer_order_items` (`order_id`);--> statement-breakpoint
CREATE TABLE `customer_orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` integer NOT NULL,
	`order_date` text NOT NULL,
	`status` text NOT NULL,
	`channel` text,
	`notes` text,
	`total_cents` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "customer_orders_total_nonneg" CHECK("customer_orders"."total_cents" >= 0)
);
--> statement-breakpoint
CREATE INDEX `customer_orders_customer` ON `customer_orders` (`customer_id`);--> statement-breakpoint
CREATE INDEX `customer_orders_status` ON `customer_orders` (`status`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`birth_date` text,
	`phone` text,
	`email` text,
	`instagram` text,
	`address` text,
	`company` text,
	`notes` text,
	`archived_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `customers_name` ON `customers` (`name`);