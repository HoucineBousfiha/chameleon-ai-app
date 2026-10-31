ALTER TABLE "users" ADD COLUMN "disclaimer_version" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "disclaimer_accepted_at" timestamp with time zone;