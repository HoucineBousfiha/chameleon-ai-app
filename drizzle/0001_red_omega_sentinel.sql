CREATE TABLE "emergency_numbers" (
	"country_code" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"numbers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model" text,
	"researched_at" timestamp with time zone,
	"attempted_at" timestamp with time zone NOT NULL,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "install_regions" (
	"install_id" text PRIMARY KEY NOT NULL,
	"country_code" text NOT NULL,
	"source" text NOT NULL,
	"ip_country_code" text,
	"detected_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "install_regions_country_idx" ON "install_regions" USING btree ("country_code");