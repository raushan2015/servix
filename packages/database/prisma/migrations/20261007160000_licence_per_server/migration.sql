-- The trial and the licence belong to the server (server_setting 'licence'), not to a workspace.
ALTER TABLE "organization" DROP COLUMN "plan",
DROP COLUMN "trialEndsAt";
