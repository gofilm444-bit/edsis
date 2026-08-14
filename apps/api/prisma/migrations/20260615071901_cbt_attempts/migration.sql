-- CreateEnum
CREATE TYPE "CbtAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED');

-- CreateTable
CREATE TABLE "cbt_attempts" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" "CbtAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "score" DOUBLE PRECISION,
    "maxScore" DOUBLE PRECISION NOT NULL,
    "objectiveScore" DOUBLE PRECISION,
    "requiresManualGrading" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cbt_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cbt_attempt_answers" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "order" INTEGER NOT NULL,
    "pointsPossible" DOUBLE PRECISION NOT NULL,
    "selectedOptionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "textAnswer" TEXT,
    "isCorrect" BOOLEAN,
    "awardedPoints" DOUBLE PRECISION,
    "answeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cbt_attempt_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cbt_attempts_tenantId_userId_status_idx" ON "cbt_attempts"("tenantId", "userId", "status");

-- CreateIndex
CREATE INDEX "cbt_attempts_examId_status_idx" ON "cbt_attempts"("examId", "status");

-- CreateIndex
CREATE INDEX "cbt_attempts_expiresAt_status_idx" ON "cbt_attempts"("expiresAt", "status");

-- CreateIndex
CREATE UNIQUE INDEX "cbt_attempts_examId_userId_attemptNumber_key" ON "cbt_attempts"("examId", "userId", "attemptNumber");

-- CreateIndex
CREATE INDEX "cbt_attempt_answers_attemptId_order_idx" ON "cbt_attempt_answers"("attemptId", "order");

-- CreateIndex
CREATE INDEX "cbt_attempt_answers_questionId_idx" ON "cbt_attempt_answers"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "cbt_attempt_answers_attemptId_questionId_key" ON "cbt_attempt_answers"("attemptId", "questionId");

-- AddForeignKey
ALTER TABLE "cbt_attempts" ADD CONSTRAINT "cbt_attempts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_attempts" ADD CONSTRAINT "cbt_attempts_examId_fkey" FOREIGN KEY ("examId") REFERENCES "cbt_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_attempts" ADD CONSTRAINT "cbt_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_attempt_answers" ADD CONSTRAINT "cbt_attempt_answers_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "cbt_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_attempt_answers" ADD CONSTRAINT "cbt_attempt_answers_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "question_bank_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
