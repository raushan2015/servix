-- AlterTable
ALTER TABLE "chat_message" ADD COLUMN "activities" JSONB NOT NULL DEFAULT '[]';
