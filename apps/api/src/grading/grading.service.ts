import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { CbtAttemptStatus, Prisma, QuestionType } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import { GradeEssayAnswerDto } from "./dto/grading.dto";

export function calculateFinalScore(
  answers: Array<{ awardedPoints: number | null }>
) {
  if (answers.some(({ awardedPoints }) => awardedPoints === null)) return null;
  return answers.reduce((total, answer) => total + (answer.awardedPoints ?? 0), 0);
}

@Injectable()
export class GradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async list(input: {
    tenantId: string;
    page?: number;
    limit?: number;
    search?: string;
    examId?: string;
    gradingStatus?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const essayFilter: Prisma.CbtAttemptAnswerWhereInput = {
      question: { type: QuestionType.ESSAY }
    };
    const isAllResults = input.gradingStatus === "ALL_RESULTS";
    const answersFilter: Prisma.CbtAttemptAnswerWhereInput =
      input.gradingStatus === "PENDING"
        ? { ...essayFilter, awardedPoints: null }
        : essayFilter;
    const where: Prisma.CbtAttemptWhereInput = {
      tenantId: input.tenantId,
      status: { in: [CbtAttemptStatus.SUBMITTED, CbtAttemptStatus.AUTO_SUBMITTED] },
      ...(isAllResults ? {} : { answers: { some: answersFilter } }),
      ...(input.examId ? { examId: input.examId } : {}),
      ...(input.gradingStatus === "PENDING"
        ? {
            requiresManualGrading: true
          }
        : input.gradingStatus === "COMPLETED"
          ? { requiresManualGrading: false }
          : {}),
      ...(input.search
        ? {
            OR: [
              { user: { fullName: { contains: input.search, mode: "insensitive" } } },
              { user: { email: { contains: input.search, mode: "insensitive" } } },
              { exam: { title: { contains: input.search, mode: "insensitive" } } }
            ]
          }
        : {})
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.cbtAttempt.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          exam: { select: { id: true, title: true, subject: true, gradeLevel: true } },
          answers: {
            select: {
              id: true,
              awardedPoints: true,
              question: { select: { type: true } }
            }
          }
        }
      }),
      this.prisma.cbtAttempt.count({ where })
    ]);
    return {
      items: items.map((attempt) => ({
        ...attempt,
        essayCount: attempt.answers.filter(
          ({ question }) => question.type === QuestionType.ESSAY
        ).length,
        pendingEssayCount: attempt.answers.filter(
          ({ awardedPoints, question }) =>
            question.type === QuestionType.ESSAY && awardedPoints === null
        ).length,
        questionCount: attempt.answers.length,
        answers: undefined
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  }

  async exams(tenantId: string) {
    return this.prisma.cbtExam.findMany({
      where: {
        tenantId,
        attempts: {
          some: {
            answers: { some: { question: { type: QuestionType.ESSAY } } }
          }
        }
      },
      select: { id: true, title: true, subject: true },
      orderBy: { title: "asc" }
    });
  }

  async detail(tenantId: string, attemptId: string) {
    const attempt = await this.prisma.cbtAttempt.findFirst({
      where: {
        id: attemptId,
        tenantId,
        status: {
          in: [CbtAttemptStatus.SUBMITTED, CbtAttemptStatus.AUTO_SUBMITTED]
        }
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        exam: { select: { id: true, title: true, subject: true, gradeLevel: true } },
        answers: {
          orderBy: { order: "asc" },
          include: {
            question: {
              include: { options: { orderBy: { order: "asc" } } }
            },
            grader: { select: { id: true, fullName: true, email: true } }
          }
        }
      }
    });
    if (!attempt) throw new NotFoundException("Attempt penilaian tidak ditemukan");
    return attempt;
  }

  async gradeEssay(
    tenantId: string,
    actorUserId: string,
    attemptId: string,
    answerId: string,
    dto: GradeEssayAnswerDto
  ) {
    const attempt = await this.detail(tenantId, attemptId);
    const answer = attempt.answers.find(({ id }) => id === answerId);
    if (!answer) throw new NotFoundException("Jawaban tidak ditemukan");
    if (answer.question.type !== QuestionType.ESSAY) {
      throw new BadRequestException("Hanya jawaban esai yang dapat dinilai manual");
    }
    if (dto.awardedPoints > answer.pointsPossible) {
      throw new BadRequestException(
        `Nilai maksimal untuk jawaban ini adalah ${answer.pointsPossible}`
      );
    }

    await this.prisma.cbtAttemptAnswer.update({
      where: { id: answerId },
      data: {
        awardedPoints: dto.awardedPoints,
        feedback: dto.feedback?.trim() || null,
        gradedByUserId: actorUserId,
        gradedAt: new Date()
      }
    });
    const answers = await this.prisma.cbtAttemptAnswer.findMany({
      where: { attemptId },
      select: { awardedPoints: true }
    });
    const finalScore = calculateFinalScore(answers);
    const updated = await this.prisma.cbtAttempt.update({
      where: { id: attemptId },
      data: {
        score: finalScore,
        requiresManualGrading: finalScore === null
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "CBT_ESSAY_ANSWER_GRADED",
      entityType: "CbtAttemptAnswer",
      entityId: answerId,
      metadata: {
        attemptId,
        awardedPoints: dto.awardedPoints,
        pointsPossible: answer.pointsPossible,
        finalScore
      }
    });
    return {
      answerId,
      awardedPoints: dto.awardedPoints,
      score: updated.score,
      requiresManualGrading: updated.requiresManualGrading
    };
  }
}
