-- AlterTable
ALTER TABLE "cbt_attempt_answers" ADD COLUMN     "feedback" TEXT,
ADD COLUMN     "gradedAt" TIMESTAMP(3),
ADD COLUMN     "gradedByUserId" UUID;

-- CreateIndex
CREATE INDEX "cbt_attempt_answers_gradedByUserId_gradedAt_idx" ON "cbt_attempt_answers"("gradedByUserId", "gradedAt");

-- AddForeignKey
ALTER TABLE "cbt_attempt_answers" ADD CONSTRAINT "cbt_attempt_answers_gradedByUserId_fkey" FOREIGN KEY ("gradedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
