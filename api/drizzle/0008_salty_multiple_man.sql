ALTER TABLE "feed_replies" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "feed_replies" ADD CONSTRAINT "feed_replies_parent_id_feed_replies_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."feed_replies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_feed_replies_parent_id" ON "feed_replies" USING btree ("parent_id");