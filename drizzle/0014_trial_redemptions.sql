CREATE TABLE "trial_redemptions" (
	"fingerprint" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"status" text NOT NULL,
	"charge_id" text,
	"incident_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consumed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "credit_charges" ADD COLUMN "fingerprints" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "trial_redemptions_user_idx" ON "trial_redemptions" USING btree ("user_id");