ALTER TABLE "users" ADD COLUMN "last_morning_brief_email_date" text;
--> statement-breakpoint
UPDATE "users" SET "morning_brief_time" = '08:00' WHERE "morning_brief_time" = '07:00';
--> statement-breakpoint
UPDATE "automations" AS a SET "trigger_schedule" = 'Daily at 08:00 ' || u."timezone"
  FROM "users" AS u
 WHERE a."user_id" = u."id"
   AND a."name" = 'Morning briefing'
   AND a."trigger_schedule" = 'Daily at 07:00 IST';
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "deadline_alert_sent_for" text;
--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "email_notified_at" timestamp;
