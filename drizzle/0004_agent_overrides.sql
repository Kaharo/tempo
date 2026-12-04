CREATE TABLE "agent_overrides" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"patch" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"system_prompt" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
