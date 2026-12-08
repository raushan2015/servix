-- AlterTable
ALTER TABLE "chat" ADD COLUMN     "effort" TEXT NOT NULL DEFAULT 'medium';

-- AlterTable
ALTER TABLE "chat_message" ADD COLUMN     "reasoning" TEXT;
