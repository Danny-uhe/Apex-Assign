ALTER TABLE "Task"
ADD COLUMN "reviewSubmittedAt" TIMESTAMP(3),
ADD COLUMN "reviewSubmittedById" TEXT;

UPDATE "Task"
SET
    "reviewSubmittedAt" = "updatedAt",
    "reviewSubmittedById" = COALESCE("assignedToId", "createdById")
WHERE "status" = 'in_review';

CREATE INDEX "Task_status_reviewSubmittedAt_idx"
ON "Task"("status", "reviewSubmittedAt");

CREATE TABLE "TaskReview" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "feedback" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskReview_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TaskReview_taskId_createdAt_idx"
ON "TaskReview"("taskId", "createdAt");

CREATE INDEX "TaskReview_reviewerId_idx"
ON "TaskReview"("reviewerId");

ALTER TABLE "Task"
ADD CONSTRAINT "Task_reviewSubmittedById_fkey"
FOREIGN KEY ("reviewSubmittedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TaskReview"
ADD CONSTRAINT "TaskReview_taskId_fkey"
FOREIGN KEY ("taskId") REFERENCES "Task"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TaskReview"
ADD CONSTRAINT "TaskReview_reviewerId_fkey"
FOREIGN KEY ("reviewerId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
