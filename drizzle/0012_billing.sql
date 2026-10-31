CREATE TABLE "billing_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"trial_status" text DEFAULT 'available' NOT NULL,
	"trial_incident_id" text,
	"trial_charge_id" text,
	"trial_reserved_at" timestamp with time zone,
	"trial_consumed_at" timestamp with time zone,
	"trial_released_at" timestamp with time zone,
	"trial_release_reason" text,
	"plan" text,
	"product_id" text,
	"store" text,
	"period_start" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"grace_expires_at" timestamp with time zone,
	"will_renew" boolean DEFAULT false NOT NULL,
	"billing_issue_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"is_sandbox" boolean DEFAULT false NOT NULL,
	"management_url" text,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_events" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"type" text NOT NULL,
	"product_id" text,
	"transaction_id" text,
	"environment" text,
	"event_at" timestamp with time zone,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"outcome" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_charges" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"incident_id" text NOT NULL,
	"operation" text NOT NULL,
	"funding" text NOT NULL,
	"cost" integer NOT NULL,
	"status" text NOT NULL,
	"allocations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"release_reason" text,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"source" text NOT NULL,
	"amount" integer NOT NULL,
	"remaining" integer NOT NULL,
	"period_key" text,
	"product_id" text,
	"transaction_id" text,
	"starts_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoke_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_ledger" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"amount" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"grant_id" text,
	"charge_id" text,
	"incident_id" text,
	"source" text,
	"period_key" text,
	"reference" text,
	"expires_at" timestamp with time zone,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "billing_events_user_idx" ON "billing_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "credit_charges_user_idx" ON "credit_charges" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "credit_charges_status_idx" ON "credit_charges" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "credit_grants_user_idx" ON "credit_grants" USING btree ("user_id","expires_at");--> statement-breakpoint
CREATE INDEX "credit_grants_transaction_idx" ON "credit_grants" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "credit_ledger_user_idx" ON "credit_ledger" USING btree ("user_id","id");