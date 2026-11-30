CREATE TABLE "voice_edits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"draft_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"language" text NOT NULL,
	"agent_id" text,
	"before" text NOT NULL,
	"after" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "voice_edits" ADD CONSTRAINT "voice_edits_draft_id_publication_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."publication_drafts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "voice_edits_channel_idx" ON "voice_edits" USING btree ("channel","created_at");