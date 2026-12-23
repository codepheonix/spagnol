-- A screen recording can carry the log of what was done in it (Update 009): each action with its time and place.
-- The log is the list of things a tutorial's script may describe. The table already has row level security.
ALTER TABLE "FootageClip" ADD COLUMN "steps" JSONB;
