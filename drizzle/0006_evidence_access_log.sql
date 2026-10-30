CREATE TABLE "evidence_access_log" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_id" text NOT NULL,
	"seq" integer NOT NULL,
	"evidence_id" text,
	"action" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"detail" jsonb NOT NULL,
	"prev_hash" text NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "evidence_access_log_seq" UNIQUE("incident_id","seq")
);
--> statement-breakpoint
ALTER TABLE "evidence_access_log" ADD CONSTRAINT "evidence_access_log_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;