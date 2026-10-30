CREATE TABLE "guidance_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_id" text NOT NULL,
	"version" integer NOT NULL,
	"report_version" integer NOT NULL,
	"language" text NOT NULL,
	"jurisdiction" jsonb NOT NULL,
	"status" text NOT NULL,
	"content" jsonb,
	"answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"failure" text,
	"model" text,
	"research_model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guidance_plans_incident_version" UNIQUE("incident_id","version")
);
--> statement-breakpoint
CREATE TABLE "guidance_progress" (
	"incident_id" text NOT NULL,
	"action_type" text NOT NULL,
	"status" text NOT NULL,
	"marked_by" text NOT NULL,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guidance_progress_incident_id_action_type_pk" PRIMARY KEY("incident_id","action_type")
);
--> statement-breakpoint
CREATE TABLE "guidance_sources" (
	"key" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"claims" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model" text,
	"researched_at" timestamp with time zone,
	"attempted_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "incident_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"content" jsonb,
	"failure" text,
	"reviewed_at" timestamp with time zone,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "guidance_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "guidance_status" text;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "guidance_stage" text;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "guidance_failure" text;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "guidance_status_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guidance_plans" ADD CONSTRAINT "guidance_plans_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guidance_progress" ADD CONSTRAINT "guidance_progress_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_documents" ADD CONSTRAINT "incident_documents_incident_id_incidents_id_fk" FOREIGN KEY ("incident_id") REFERENCES "public"."incidents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "incident_documents_incident_idx" ON "incident_documents" USING btree ("incident_id");