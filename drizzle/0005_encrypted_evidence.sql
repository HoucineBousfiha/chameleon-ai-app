CREATE TABLE "evidence_key_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_id" text NOT NULL,
	"version" integer NOT NULL,
	"evidence_id" text NOT NULL,
	"sealed_key" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "key_backups" (
	"user_id" text PRIMARY KEY NOT NULL,
	"backup" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "evidence_items" ADD COLUMN "encryption" text;--> statement-breakpoint
ALTER TABLE "evidence_items" ADD COLUMN "key_id" text;--> statement-breakpoint
ALTER TABLE "evidence_items" ADD COLUMN "wrapped_key" text;--> statement-breakpoint
ALTER TABLE "evidence_items" ADD COLUMN "cipher_sha256" text;--> statement-breakpoint
ALTER TABLE "evidence_items" ADD COLUMN "cipher_size" integer;--> statement-breakpoint
ALTER TABLE "evidence_key_grants" ADD CONSTRAINT "evidence_key_grants_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evidence_key_grants_incident_idx" ON "evidence_key_grants" USING btree ("incident_id","version");--> statement-breakpoint
CREATE INDEX "evidence_key_grants_expiry_idx" ON "evidence_key_grants" USING btree ("expires_at");