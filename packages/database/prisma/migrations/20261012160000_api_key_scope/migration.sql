-- What an API key may do: "read" (looks only) or "full" (everything its owner may). New keys read unless asked otherwise.
ALTER TABLE "api_key" ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'read';
-- Keys made before could do everything; whatever uses them goes on working.
UPDATE "api_key" SET "scope" = 'full';
