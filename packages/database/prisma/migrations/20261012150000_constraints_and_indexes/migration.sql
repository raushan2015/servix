-- Rows that outlived what they belonged to, and the constraints that keep new ones from doing so.

-- Conversations of a person who is gone, and notifications of a workspace that is gone: nothing can show them.
DELETE FROM "chat" c WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = c."userId");
DELETE FROM "notification" n WHERE n."organizationId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = n."organizationId");

-- One workspace owns the server. Where a race at the first registration made two, the first one keeps it.
UPDATE "organization" SET "hostOwner" = false
WHERE "hostOwner" AND "id" <> (SELECT "id" FROM "organization" WHERE "hostOwner" ORDER BY "createdAt", "id" LIMIT 1);
-- Not in schema.prisma: Prisma has no word for an index over some of the rows.
CREATE UNIQUE INDEX "organization_one_host_owner" ON "organization"("hostOwner") WHERE "hostOwner";

-- CreateIndex
CREATE INDEX "alert_organizationId_resolvedAt_idx" ON "alert"("organizationId", "resolvedAt");

-- CreateIndex
CREATE INDEX "api_key_userId_idx" ON "api_key"("userId");

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat" ADD CONSTRAINT "chat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
