-- CreateEnum
CREATE TYPE "CbtExamStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "cbt_exams" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "createdByUserId" UUID,
    "updatedByUserId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "subject" TEXT,
    "gradeLevel" TEXT,
    "durationMinutes" INTEGER NOT NULL DEFAULT 60,
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "status" "CbtExamStatus" NOT NULL DEFAULT 'DRAFT',
    "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
    "showResult" BOOLEAN NOT NULL DEFAULT false,
    "maxAttempts" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "cbt_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cbt_exam_questions" (
    "id" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "pointsOverride" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cbt_exam_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cbt_exams_tenantId_status_idx" ON "cbt_exams"("tenantId", "status");

-- CreateIndex
CREATE INDEX "cbt_exams_tenantId_subject_idx" ON "cbt_exams"("tenantId", "subject");

-- CreateIndex
CREATE INDEX "cbt_exams_tenantId_startAt_idx" ON "cbt_exams"("tenantId", "startAt");

-- CreateIndex
CREATE INDEX "cbt_exams_tenantId_createdAt_idx" ON "cbt_exams"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "cbt_exam_questions_examId_order_idx" ON "cbt_exam_questions"("examId", "order");

-- CreateIndex
CREATE INDEX "cbt_exam_questions_questionId_idx" ON "cbt_exam_questions"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "cbt_exam_questions_examId_questionId_key" ON "cbt_exam_questions"("examId", "questionId");

-- AddForeignKey
ALTER TABLE "cbt_exams" ADD CONSTRAINT "cbt_exams_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_exams" ADD CONSTRAINT "cbt_exams_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_exams" ADD CONSTRAINT "cbt_exams_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_exam_questions" ADD CONSTRAINT "cbt_exam_questions_examId_fkey" FOREIGN KEY ("examId") REFERENCES "cbt_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cbt_exam_questions" ADD CONSTRAINT "cbt_exam_questions_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "question_bank_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
