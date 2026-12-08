-- Servix becomes a server management tool: the AI office (agents, goals, tasks, projects, meetings, the office
-- floor, AI providers and integrations, usage records, Founder Q&A) is taken out, and AI Chat is a new, simpler thing:
-- a person's conversation with the AI agent that looks after the server.

-- Conversations with AI employees do not fit the new chat; lines of the activity feed written by agents have no author any more.
DELETE FROM "chat";
DELETE FROM "activity" WHERE "actorType" = 'agent';
DELETE FROM "notification" WHERE "link" LIKE '/tasks%' OR "link" LIKE '/agents%' OR "link" LIKE '/decisions%' OR "link" LIKE '/projects%' OR "link" LIKE '/chat%';
DELETE FROM "setting" WHERE "key" IN ('agents.hostAccess', 'agent-limits', 'skills', 'dashboard.quote');

-- AlterEnum
BEGIN;
CREATE TYPE "ActorType_new" AS ENUM ('user', 'system');
ALTER TABLE "activity" ALTER COLUMN "actorType" TYPE "ActorType_new" USING ("actorType"::text::"ActorType_new");
ALTER TYPE "ActorType" RENAME TO "ActorType_old";
ALTER TYPE "ActorType_new" RENAME TO "ActorType";
DROP TYPE "public"."ActorType_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "agent" DROP CONSTRAINT "agent_currentTaskId_fkey";

-- DropForeignKey
ALTER TABLE "agent" DROP CONSTRAINT "agent_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "agent" DROP CONSTRAINT "agent_managerId_fkey";

-- DropForeignKey
ALTER TABLE "agent" DROP CONSTRAINT "agent_modelId_fkey";

-- DropForeignKey
ALTER TABLE "agent" DROP CONSTRAINT "agent_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "agent" DROP CONSTRAINT "agent_stationId_fkey";

-- DropForeignKey
ALTER TABLE "agent_run" DROP CONSTRAINT "agent_run_agentId_fkey";

-- DropForeignKey
ALTER TABLE "agent_run" DROP CONSTRAINT "agent_run_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "agent_run" DROP CONSTRAINT "agent_run_taskId_fkey";

-- DropForeignKey
ALTER TABLE "agent_run_event" DROP CONSTRAINT "agent_run_event_runId_fkey";

-- DropForeignKey
ALTER TABLE "agent_run_step" DROP CONSTRAINT "agent_run_step_runId_fkey";

-- DropForeignKey
ALTER TABLE "ai_subscription" DROP CONSTRAINT "ai_subscription_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "ai_subscription" DROP CONSTRAINT "ai_subscription_userId_fkey";

-- DropForeignKey
ALTER TABLE "approval" DROP CONSTRAINT "approval_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "approval" DROP CONSTRAINT "approval_taskId_fkey";

-- DropForeignKey
ALTER TABLE "chat_participant" DROP CONSTRAINT "chat_participant_agentId_fkey";

-- DropForeignKey
ALTER TABLE "chat_participant" DROP CONSTRAINT "chat_participant_chatId_fkey";

-- DropForeignKey
ALTER TABLE "connection_pause" DROP CONSTRAINT "connection_pause_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "department" DROP CONSTRAINT "department_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "focus_item" DROP CONSTRAINT "focus_item_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "focus_item" DROP CONSTRAINT "focus_item_taskId_fkey";

-- DropForeignKey
ALTER TABLE "focus_item" DROP CONSTRAINT "focus_item_userId_fkey";

-- DropForeignKey
ALTER TABLE "founder_question" DROP CONSTRAINT "founder_question_goalId_fkey";

-- DropForeignKey
ALTER TABLE "integration" DROP CONSTRAINT "integration_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "meeting" DROP CONSTRAINT "meeting_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "meeting_participant" DROP CONSTRAINT "meeting_participant_agentId_fkey";

-- DropForeignKey
ALTER TABLE "meeting_participant" DROP CONSTRAINT "meeting_participant_meetingId_fkey";

-- DropForeignKey
ALTER TABLE "member" DROP CONSTRAINT "member_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "metric_snapshot" DROP CONSTRAINT "metric_snapshot_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "milestone" DROP CONSTRAINT "milestone_projectId_fkey";

-- DropForeignKey
ALTER TABLE "office_floor" DROP CONSTRAINT "office_floor_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "office_zone" DROP CONSTRAINT "office_zone_floorId_fkey";

-- DropForeignKey
ALTER TABLE "product" DROP CONSTRAINT "product_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "project" DROP CONSTRAINT "project_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "project" DROP CONSTRAINT "project_ownerAgentId_fkey";

-- DropForeignKey
ALTER TABLE "project" DROP CONSTRAINT "project_productId_fkey";

-- DropForeignKey
ALTER TABLE "project_member" DROP CONSTRAINT "project_member_projectId_fkey";

-- DropForeignKey
ALTER TABLE "project_phase" DROP CONSTRAINT "project_phase_projectId_fkey";

-- DropForeignKey
ALTER TABLE "station" DROP CONSTRAINT "station_floorId_fkey";

-- DropForeignKey
ALTER TABLE "subtask" DROP CONSTRAINT "subtask_taskId_fkey";

-- DropForeignKey
ALTER TABLE "task" DROP CONSTRAINT "task_assigneeAgentId_fkey";

-- DropForeignKey
ALTER TABLE "task" DROP CONSTRAINT "task_assigneeUserId_fkey";

-- DropForeignKey
ALTER TABLE "task" DROP CONSTRAINT "task_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "task" DROP CONSTRAINT "task_parentTaskId_fkey";

-- DropForeignKey
ALTER TABLE "task" DROP CONSTRAINT "task_projectId_fkey";

-- DropForeignKey
ALTER TABLE "task_attachment" DROP CONSTRAINT "task_attachment_taskId_fkey";

-- DropForeignKey
ALTER TABLE "task_comment" DROP CONSTRAINT "task_comment_authorAgentId_fkey";

-- DropForeignKey
ALTER TABLE "task_comment" DROP CONSTRAINT "task_comment_authorId_fkey";

-- DropForeignKey
ALTER TABLE "task_comment" DROP CONSTRAINT "task_comment_taskId_fkey";

-- DropForeignKey
ALTER TABLE "task_dependency" DROP CONSTRAINT "task_dependency_dependsOnId_fkey";

-- DropForeignKey
ALTER TABLE "task_dependency" DROP CONSTRAINT "task_dependency_taskId_fkey";

-- DropForeignKey
ALTER TABLE "team_message" DROP CONSTRAINT "team_message_taskId_fkey";

-- DropForeignKey
ALTER TABLE "usage_record" DROP CONSTRAINT "usage_record_agentId_fkey";

-- DropForeignKey
ALTER TABLE "usage_record" DROP CONSTRAINT "usage_record_modelId_fkey";

-- DropForeignKey
ALTER TABLE "usage_record" DROP CONSTRAINT "usage_record_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "workflow_run" DROP CONSTRAINT "workflow_run_organizationId_fkey";

-- DropIndex
DROP INDEX "chat_organizationId_createdById_lastMessageAt_idx";

-- DropIndex
DROP INDEX "chat_message_runId_key";

-- AlterTable
ALTER TABLE "chat" DROP COLUMN "createdById",
DROP COLUMN "effort",
DROP COLUMN "kind",
DROP COLUMN "modelId",
DROP COLUMN "modelProvider",
DROP COLUMN "projectId",
DROP COLUMN "webSearch",
ADD COLUMN     "channel" TEXT NOT NULL DEFAULT 'web',
ADD COLUMN     "model" TEXT,
ADD COLUMN     "tool" TEXT,
ADD COLUMN     "userId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "chat_message" DROP COLUMN "agentId",
DROP COLUMN "attachments",
DROP COLUMN "authorUserId",
DROP COLUMN "reasoning",
DROP COLUMN "runId",
ADD COLUMN     "steps" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "member" DROP COLUMN "departmentId";

-- DropTable
DROP TABLE "agent";

-- DropTable
DROP TABLE "agent_run";

-- DropTable
DROP TABLE "agent_run_event";

-- DropTable
DROP TABLE "agent_run_step";

-- DropTable
DROP TABLE "ai_model";

-- DropTable
DROP TABLE "ai_subscription";

-- DropTable
DROP TABLE "approval";

-- DropTable
DROP TABLE "chat_participant";

-- DropTable
DROP TABLE "connection_pause";

-- DropTable
DROP TABLE "department";

-- DropTable
DROP TABLE "focus_item";

-- DropTable
DROP TABLE "founder_question";

-- DropTable
DROP TABLE "integration";

-- DropTable
DROP TABLE "meeting";

-- DropTable
DROP TABLE "meeting_participant";

-- DropTable
DROP TABLE "metric_snapshot";

-- DropTable
DROP TABLE "milestone";

-- DropTable
DROP TABLE "office_floor";

-- DropTable
DROP TABLE "office_zone";

-- DropTable
DROP TABLE "product";

-- DropTable
DROP TABLE "project";

-- DropTable
DROP TABLE "project_member";

-- DropTable
DROP TABLE "project_phase";

-- DropTable
DROP TABLE "station";

-- DropTable
DROP TABLE "subtask";

-- DropTable
DROP TABLE "task";

-- DropTable
DROP TABLE "task_attachment";

-- DropTable
DROP TABLE "task_comment";

-- DropTable
DROP TABLE "task_dependency";

-- DropTable
DROP TABLE "team_message";

-- DropTable
DROP TABLE "usage_record";

-- DropTable
DROP TABLE "workflow_run";

-- DropEnum
DROP TYPE "AgentRunStatus";

-- DropEnum
DROP TYPE "AgentStatus";

-- DropEnum
DROP TYPE "ApprovalStatus";

-- DropEnum
DROP TYPE "IntegrationStatus";

-- DropEnum
DROP TYPE "ProjectStatus";

-- DropEnum
DROP TYPE "SubscriptionStatus";

-- DropEnum
DROP TYPE "TaskPriority";

-- DropEnum
DROP TYPE "TaskStatus";

-- CreateIndex
CREATE INDEX "chat_organizationId_userId_lastMessageAt_idx" ON "chat"("organizationId", "userId", "lastMessageAt");

