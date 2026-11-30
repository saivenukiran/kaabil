CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"from_side" text NOT NULL,
	"by_name" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_group_id_care_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."care_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "messages_group_time_idx" ON "messages" USING btree ("group_id","created_at");