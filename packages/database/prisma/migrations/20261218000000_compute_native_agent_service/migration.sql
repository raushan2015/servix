-- Author: RAUSHAN KUMAR CHAUDHARY
BEGIN;

ALTER TABLE "compute_contribution_policy"
  ALTER COLUMN "criticalServices" SET DEFAULT ARRAY['servix-api', 'servix-agent']::TEXT[];

-- Change only the original native default. A customized service list belongs to the operator.
-- Startup reapplies the new revision before advertising verified capacity.
UPDATE "compute_contribution_policy"
SET "criticalServices" = ARRAY['servix-api', 'servix-agent']::TEXT[],
    "policyRevision" = "policyRevision" + 1,
    "appliedEnforcementState" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "criticalServices" = ARRAY['servix-api', 'servix-host-agent']::TEXT[];

COMMIT;
