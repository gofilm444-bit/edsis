-- CreateEnum
CREATE TYPE "AiGenerationStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiDraftStatus" AS ENUM ('DRAFT', 'IMPORTED', 'REJECTED');

-- CreateTable
CREATE TABLE "ai_question_generations" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "requestedByUserId" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "gradeLevel" TEXT,
    "topic" TEXT NOT NULL,
    "questionType" "QuestionType" NOT NULL,
    "difficulty" "QuestionDifficulty" NOT NULL,
    "questionCount" INTEGER NOT NULL,
    "instructions" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" "AiGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ai_question_generations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_generated_questions" (
    "id" UUID NOT NULL,
    "generationId" UUID NOT NULL,
    "importedQuestionId" UUID,
    "prompt" TEXT NOT NULL,
    "explanation" TEXT,
    "type" "QuestionType" NOT NULL,
    "difficulty" "QuestionDifficulty" NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "options" JSONB,
    "status" "AiDraftStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "importedAt" TIMESTAMP(3),

    CONSTRAINT "ai_generated_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_question_generations_tenantId_createdAt_idx" ON "ai_question_generations"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_question_generations_tenantId_status_idx" ON "ai_question_generations"("tenantId", "status");

-- CreateIndex
CREATE INDEX "ai_question_generations_requestedByUserId_createdAt_idx" ON "ai_question_generations"("requestedByUserId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_generated_questions_generationId_status_idx" ON "ai_generated_questions"("generationId", "status");

-- CreateIndex
CREATE INDEX "ai_generated_questions_importedQuestionId_idx" ON "ai_generated_questions"("importedQuestionId");

-- AddForeignKey
ALTER TABLE "ai_question_generations" ADD CONSTRAINT "ai_question_generations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_question_generations" ADD CONSTRAINT "ai_question_generations_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generated_questions" ADD CONSTRAINT "ai_generated_questions_generationId_fkey" FOREIGN KEY ("generationId") REFERENCES "ai_question_generations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generated_questions" ADD CONSTRAINT "ai_generated_questions_importedQuestionId_fkey" FOREIGN KEY ("importedQuestionId") REFERENCES "question_bank_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
