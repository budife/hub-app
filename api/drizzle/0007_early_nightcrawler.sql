DROP INDEX "post_reactions_post_user_emoji_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "post_reactions_post_user_idx" ON "post_reactions" USING btree ("post_id","user_id");