-- People the administrator adds: administrator (admin), operator, viewer — and the parts of My Server an operator or a viewer may open.
-- "member" becomes operator; "manager", which nothing could assign, becomes viewer.
ALTER TYPE "MemberRole" RENAME TO "MemberRole_old";
CREATE TYPE "MemberRole" AS ENUM ('owner', 'admin', 'operator', 'viewer');
ALTER TABLE "member" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "member" ALTER COLUMN "role" TYPE "MemberRole" USING (CASE "role"::text WHEN 'member' THEN 'operator' WHEN 'manager' THEN 'viewer' ELSE "role"::text END)::"MemberRole";
ALTER TABLE "member" ALTER COLUMN "role" SET DEFAULT 'viewer';
DROP TYPE "MemberRole_old";

-- AlterTable
ALTER TABLE "member" ADD COLUMN "areas" TEXT[] DEFAULT ARRAY[]::TEXT[];
