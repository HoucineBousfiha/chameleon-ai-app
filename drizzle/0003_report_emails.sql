CREATE TABLE "report_emails" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"incident_id" text NOT NULL,
	"report_version" integer NOT NULL,
	"to_self" boolean NOT NULL,
	"recipient_domain" text NOT NULL,
	"provider_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_emails" ADD CONSTRAINT "report_emails_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_emails_user_idx" ON "report_emails" USING btree ("user_id","created_at");