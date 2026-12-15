ALTER TABLE "moments" ALTER COLUMN "date_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "is_plan" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "plan_status" varchar(20) DEFAULT 'scheduled' NOT NULL;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "tags" text;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "checklist" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "moments" ADD COLUMN "completed_at" timestamp with time zone;