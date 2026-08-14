import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import {
  CbtAttemptStatus,
  CbtExamStatus,
  QuestionType
} from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import { SaveCbtAnswerDto } from "./dto/cbt.dto";

export function gradeObjectiveAnswer(
  type: QuestionType,
  selectedOptionIds: string[],
  correctOptionIds: string[],
  points: number
) {
  if (type === QuestionType.ESSAY) return null;
  const selected = [...new Set(selectedOptionIds)].sort();
  const correct = [...new Set(correctOptionIds)].sort();
  const isCorrect =
    selected.length === correct.length &&
    selected.every((optionId, index) => optionId === correct[index]);
  return { isCorrect, awardedPoints: isCorrect ? points : 0 };
}

@Injectable()
export class CbtAttemptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async available(tenantId: string, userId: string) {
    const now = new Date();
    const exams = await this.prisma.cbtExam.findMany({
      where: {
        tenantId,
        status: CbtExamStatus.PUBLISHED,
        deletedAt: null,
        OR: [{ startAt: null }, { startAt: { lte: now } }],
        AND: [{ OR: [{ endAt: null }, { endAt: { gt: now } }] }]
      },
      orderBy: [{ startAt: "asc" }, { createdAt: "desc" }],
      include: {
        _count: { select: { questions: true } },
        attempts: {
          where: { userId },
          orderBy: { attemptNumber: "desc" },
          select: {
            id: true,
            attemptNumber: true,
            status: true,
            startedAt: true,
            expiresAt: true,
            submittedAt: true,
            score: true
          }
        }
      }
    });
    return exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      description: exam.description,
      subject: exam.subject,
      gradeLevel: exam.gradeLevel,
      durationMinutes: exam.durationMinutes,
      startAt: exam.startAt,
      endAt: exam.endAt,
      maxAttempts: exam.maxAttempts,
      showResult: exam.showResult,
      questionCount: exam._count.questions,
      attemptsUsed: exam.attempts.length,
      latestAttempt: exam.attempts[0] ?? null
    }));
  }

  async mine(tenantId: string, userId: string) {
    const attempts = await this.prisma.cbtAttempt.findMany({
      where: { tenantId, userId },
      orderBy: { startedAt: "desc" },
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            subject: true,
            gradeLevel: true,
            showResult: true
          }
        }
      }
    });
    return attempts.map((attempt) => this.sanitizeResult(attempt));
  }

  async start(tenantId: string, userId: string, examId: string) {
    const now = new Date();
    const exam = await this.prisma.cbtExam.findFirst({
      where: {
        id: examId,
        tenantId,
        status: CbtExamStatus.PUBLISHED,
        deletedAt: null
      },
      include: {
        questions: {
          orderBy: { order: "asc" },
          include: { question: true }
        },
        attempts: {
          where: { userId },
          orderBy: { attemptNumber: "desc" }
        }
      }
    });
    if (!exam) throw new NotFoundException("Ujian CBT tidak tersedia");
    if (exam.startAt && now < exam.startAt) {
      throw new ForbiddenException("Ujian belum dimulai");
    }
    if (exam.endAt && now >= exam.endAt) {
      throw new ForbiddenException("Waktu ujian sudah berakhir");
    }
    if (exam.questions.length === 0) {
      throw new BadRequestException("Ujian belum memiliki soal");
    }

    const active = exam.attempts.find(
      (attempt) => attempt.status === CbtAttemptStatus.IN_PROGRESS
    );
    if (active) {
      if (active.expiresAt <= now) {
        await this.finalize(tenantId, userId, active.id, true);
      } else {
        return this.detail(tenantId, userId, active.id);
      }
    }

    if (exam.attempts.length >= exam.maxAttempts) {
      throw new ForbiddenException("Batas attempt ujian sudah tercapai");
    }

    const durationEnd = new Date(now.getTime() + exam.durationMinutes * 60_000);
    const expiresAt =
      exam.endAt && exam.endAt < durationEnd ? exam.endAt : durationEnd;
    const questions = exam.shuffleQuestions
      ? [...exam.questions].sort(() => Math.random() - 0.5)
      : exam.questions;
    const maxScore = questions.reduce(
      (total, item) => total + (item.pointsOverride ?? item.question.points),
      0
    );
    const attempt = await this.prisma.cbtAttempt.create({
      data: {
        tenantId,
        examId,
        userId,
        attemptNumber: exam.attempts.length + 1,
        expiresAt,
        maxScore,
        answers: {
          create: questions.map((item, index) => ({
            questionId: item.questionId,
            order: index,
            pointsPossible: item.pointsOverride ?? item.question.points
          }))
        }
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId: userId,
      action: "CBT_ATTEMPT_STARTED",
      entityType: "CbtAttempt",
      entityId: attempt.id,
      metadata: { examId, attemptNumber: attempt.attemptNumber }
    });
    return this.detail(tenantId, userId, attempt.id);
  }

  async detail(tenantId: string, userId: string, attemptId: string) {
    let attempt = await this.loadAttempt(tenantId, userId, attemptId);
    if (
      attempt.status === CbtAttemptStatus.IN_PROGRESS &&
      attempt.expiresAt <= new Date()
    ) {
      await this.finalize(tenantId, userId, attemptId, true);
      attempt = await this.loadAttempt(tenantId, userId, attemptId);
    }
    const serverNow = new Date();
    return {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      serverNow,
      remainingSeconds: Math.max(
        0,
        Math.floor((attempt.expiresAt.getTime() - serverNow.getTime()) / 1000)
      ),
      exam: {
        id: attempt.exam.id,
        title: attempt.exam.title,
        description: attempt.exam.description,
        subject: attempt.exam.subject,
        gradeLevel: attempt.exam.gradeLevel,
        durationMinutes: attempt.exam.durationMinutes,
        showResult: attempt.exam.showResult
      },
      questions: attempt.answers.map((answer) => ({
        id: answer.question.id,
        order: answer.order,
        prompt: answer.question.prompt,
        type: answer.question.type,
        points: answer.pointsPossible,
        options: answer.question.options.map((option) => ({
          id: option.id,
          label: option.label,
          text: option.text,
          order: option.order
        })),
        selectedOptionIds: answer.selectedOptionIds,
        textAnswer: answer.textAnswer
      })),
      result: this.resultFields(attempt)
    };
  }

  async saveAnswer(
    tenantId: string,
    userId: string,
    attemptId: string,
    questionId: string,
    dto: SaveCbtAnswerDto
  ) {
    const attempt = await this.loadAttempt(tenantId, userId, attemptId);
    if (attempt.status !== CbtAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException("Attempt sudah selesai");
    }
    if (attempt.expiresAt <= new Date()) {
      await this.finalize(tenantId, userId, attemptId, true);
      throw new BadRequestException("Waktu ujian telah habis");
    }
    const answer = attempt.answers.find((item) => item.questionId === questionId);
    if (!answer) throw new NotFoundException("Soal tidak ditemukan pada attempt");

    const selectedOptionIds = [...new Set(dto.selectedOptionIds ?? [])];
    const validOptionIds = new Set(answer.question.options.map(({ id }) => id));
    if (selectedOptionIds.some((id) => !validOptionIds.has(id))) {
      throw new BadRequestException("Pilihan jawaban tidak valid");
    }
    if (
      answer.question.type !== QuestionType.MULTIPLE_SELECT &&
      selectedOptionIds.length > 1
    ) {
      throw new BadRequestException("Tipe soal ini hanya menerima satu pilihan");
    }

    await this.prisma.cbtAttemptAnswer.update({
      where: {
        attemptId_questionId: { attemptId, questionId }
      },
      data: {
        selectedOptionIds:
          answer.question.type === QuestionType.ESSAY ? [] : selectedOptionIds,
        textAnswer:
          answer.question.type === QuestionType.ESSAY
            ? dto.textAnswer?.trim() || null
            : null,
        answeredAt: new Date()
      }
    });
    return { saved: true };
  }

  async submit(tenantId: string, userId: string, attemptId: string) {
    await this.finalize(tenantId, userId, attemptId, false);
    return this.detail(tenantId, userId, attemptId);
  }

  private async finalize(
    tenantId: string,
    userId: string,
    attemptId: string,
    automatic: boolean
  ) {
    const attempt = await this.loadAttempt(tenantId, userId, attemptId);
    if (attempt.status !== CbtAttemptStatus.IN_PROGRESS) return attempt;

    let objectiveScore = 0;
    let requiresManualGrading = false;
    const grading = attempt.answers.map((answer) => {
      const correctOptionIds = answer.question.options
        .filter(({ isCorrect }) => isCorrect)
        .map(({ id }) => id);
      const result = gradeObjectiveAnswer(
        answer.question.type,
        answer.selectedOptionIds,
        correctOptionIds,
        answer.pointsPossible
      );
      if (!result) {
        requiresManualGrading = true;
        return { id: answer.id, isCorrect: null, awardedPoints: null };
      }
      objectiveScore += result.awardedPoints;
      return { id: answer.id, ...result };
    });

    await this.prisma.$transaction([
      ...grading.map((answer) =>
        this.prisma.cbtAttemptAnswer.update({
          where: { id: answer.id },
          data: {
            isCorrect: answer.isCorrect,
            awardedPoints: answer.awardedPoints
          }
        })
      ),
      this.prisma.cbtAttempt.update({
        where: { id: attemptId },
        data: {
          status: automatic
            ? CbtAttemptStatus.AUTO_SUBMITTED
            : CbtAttemptStatus.SUBMITTED,
          submittedAt: new Date(),
          objectiveScore,
          score: requiresManualGrading ? null : objectiveScore,
          requiresManualGrading
        }
      })
    ]);
    await this.audit.record({
      tenantId,
      actorUserId: userId,
      action: automatic ? "CBT_ATTEMPT_AUTO_SUBMITTED" : "CBT_ATTEMPT_SUBMITTED",
      entityType: "CbtAttempt",
      entityId: attemptId,
      metadata: {
        examId: attempt.examId,
        objectiveScore,
        maxScore: attempt.maxScore,
        requiresManualGrading
      }
    });
  }

  private loadAttempt(tenantId: string, userId: string, attemptId: string) {
    return this.prisma.cbtAttempt
      .findFirst({
        where: { id: attemptId, tenantId, userId },
        include: {
          exam: true,
          answers: {
            orderBy: { order: "asc" },
            include: {
              question: {
                include: { options: { orderBy: { order: "asc" } } }
              }
            }
          }
        }
      })
      .then((attempt) => {
        if (!attempt) throw new NotFoundException("Attempt CBT tidak ditemukan");
        return attempt;
      });
  }

  private resultFields(attempt: Awaited<ReturnType<CbtAttemptService["loadAttempt"]>>) {
    if (attempt.status === CbtAttemptStatus.IN_PROGRESS) return null;
    if (!attempt.exam.showResult) {
      return {
        visible: false,
        requiresManualGrading: attempt.requiresManualGrading
      };
    }
    return {
      visible: true,
      score: attempt.score,
      objectiveScore: attempt.objectiveScore,
      maxScore: attempt.maxScore,
      requiresManualGrading: attempt.requiresManualGrading
    };
  }

  private sanitizeResult(attempt: {
    id: string;
    attemptNumber: number;
    status: CbtAttemptStatus;
    startedAt: Date;
    expiresAt: Date;
    submittedAt: Date | null;
    score: number | null;
    objectiveScore: number | null;
    maxScore: number;
    requiresManualGrading: boolean;
    exam: {
      id: string;
      title: string;
      subject: string | null;
      gradeLevel: string | null;
      showResult: boolean;
    };
  }) {
    return {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      exam: attempt.exam,
      result:
        attempt.status === CbtAttemptStatus.IN_PROGRESS
          ? null
          : attempt.exam.showResult
            ? {
                visible: true,
                score: attempt.score,
                objectiveScore: attempt.objectiveScore,
                maxScore: attempt.maxScore,
                requiresManualGrading: attempt.requiresManualGrading
              }
            : {
                visible: false,
                requiresManualGrading: attempt.requiresManualGrading
              }
    };
  }
}
