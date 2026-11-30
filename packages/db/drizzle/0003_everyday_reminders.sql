CREATE TABLE "reminder_marks" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"reminder_id" text NOT NULL,
	"day" text NOT NULL,
	"time" text NOT NULL,
	"status" text NOT NULL,
	"at_ms" bigint NOT NULL,
	"device_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminders" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"times" jsonb NOT NULL,
	"date" text,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reminder_marks" ADD CONSTRAINT "reminder_marks_group_id_care_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."care_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_marks" ADD CONSTRAINT "reminder_marks_reminder_id_reminders_id_fk" FOREIGN KEY ("reminder_id") REFERENCES "public"."reminders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_group_id_care_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."care_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reminder_mark_slot_idx" ON "reminder_marks" USING btree ("reminder_id","day","time");--> statement-breakpoint
CREATE INDEX "reminder_mark_group_time_idx" ON "reminder_marks" USING btree ("group_id","at_ms");--> statement-breakpoint
CREATE INDEX "reminders_group_idx" ON "reminders" USING btree ("group_id");