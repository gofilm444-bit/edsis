import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { CbtExamStatus, Prisma, QuestionStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import {
  CreateCbtExamDto,
  SetCbtExamQuestionsDto,
  UpdateCbtExamDto
} from "./dto/cbt.dto";

const examListInclude = {
  _count: { select: { questions: true } },
  creator: { select: { id: true, email: true, fullName: true } }
};

const examDetailInclude = {
  _count: { select: { questions: true } },
  creator: { select: { id: true, email: true, fullName: true } },
  updater: { select: { id: true, email: true, fullName: true } },
  questions: {
    orderBy: { order: "asc" as const },
    include: {
      question: {
        include: { options: { orderBy: { order: "asc" as const } } }
      }
    }
  }
};

function toDate(value?: string) {
  return value ? new Date(value) : null;
}

function normalizeQuestionIds(questionIds?: string[]) {
  return [...new Set(questionIds ?? [])];
}

export function validateCbtSchedule(startAt?: string, endAt?: string) {
  if (startAt && endAt && new Date(startAt) >= new Date(endAt)) {
    throw new BadRequestException("Waktu selesai harus setelah waktu mulai");
  }
}

export function validateCbtPublish(status: CbtExamStatus, questionCount: number) {
  if (status === CbtExamStatus.PUBLISHED && questionCount === 0) {
    throw new BadRequestException("Ujian membutuhkan minimal satu soal sebelum dipublikasikan");
  }
}

@Injectable()
export class CbtService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async list(input: {
    tenantId: string;
    page?: number;
    limit?: number;
    search?: string;
    subject?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const sortOrder = input.sortOrder === "asc" ? "asc" : "desc";
    const where: Prisma.CbtExamWhereInput = {
      tenantId: input.tenantId,
      deletedAt: null,
      ...(input.subject
        ? { subject: { contains: input.subject, mode: "insensitive" } }
        : {}),
      ...(input.status ? { status: input.status as CbtExamStatus } : {}),
      ...(input.search
        ? {
            OR: [
              { title: { contains: input.search, mode: "insensitive" } },
              { description: { contains: input.search, mode: "insensitive" } },
              { subject: { contains: input.search, mode: "insensitive" } }
            ]
          }
        : {})
    };
    const orderBy =
      input.sortBy === "title"
        ? { title: sortOrder }
        : input.sortBy === "subject"
          ? { subject: sortOrder }
          : input.sortBy === "status"
            ? { status: sortOrder }
            : input.sortBy === "startAt"
              ? { startAt: sortOrder }
              : { createdAt: sortOrder };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.cbtExam.findMany({
        where,
        orderBy: orderBy as Prisma.CbtExamOrderByWithRelationInput,
        skip: (page - 1) * limit,
        take: limit,
        include: examListInclude
      }),
      this.prisma.cbtExam.count({ where })
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(tenantId: string, actorUserId: string, dto: CreateCbtExamDto) {
    validateCbtSchedule(dto.startAt, dto.endAt);
    const questionIds = normalizeQuestionIds(dto.questionIds);
    validateCbtPublish(dto.status ?? CbtExamStatus.DRAFT, questionIds.length);
    if (questionIds.length > 0) {
      await this.ensurePublishedQuestions(tenantId, questionIds);
    }

    const exam = await this.prisma.cbtExam.create({
      data: {
        tenantId,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        subject: dto.subject?.trim() || null,
        gradeLevel: dto.gradeLevel?.trim() || null,
        durationMinutes: dto.durationMinutes ?? 60,
        startAt: toDate(dto.startAt),
        endAt: toDate(dto.endAt),
        status: dto.status ?? CbtExamStatus.DRAFT,
        shuffleQuestions: dto.shuffleQuestions ?? false,
        showResult: dto.showResult ?? false,
        maxAttempts: dto.maxAttempts ?? 1,
        questions: {
          create: questionIds.map((questionId, index) => ({
            questionId,
            order: index
          }))
        }
      },
      include: examDetailInclude
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "CBT_EXAM_CREATED",
      entityType: "CbtExam",
      entityId: exam.id,
      metadata: { title: exam.title, status: exam.status, questionCount: questionIds.length }
    });
    return exam;
  }

  async detail(tenantId: string, id: string) {
    const exam = await this.prisma.cbtExam.findFirst({
      where: { tenantId, id, deletedAt: null },
      include: examDetailInclude
    });
    if (!exam) throw new NotFoundException("Ujian CBT tidak ditemukan");
    return exam;
  }

  async update(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: UpdateCbtExamDto
  ) {
    const previous = await this.detail(tenantId, id);
    validateCbtSchedule(
      dto.startAt ?? previous.startAt?.toISOString(),
      dto.endAt ?? previous.endAt?.toISOString()
    );
    const questionIds =
      dto.questionIds === undefined ? undefined : normalizeQuestionIds(dto.questionIds);
    if (questionIds) await this.ensurePublishedQuestions(tenantId, questionIds);
    validateCbtPublish(
      dto.status ?? previous.status,
      questionIds?.length ?? previous.questions.length
    );

    const exam = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.cbtExam.update({
        where: { id },
        data: {
          updatedByUserId: actorUserId,
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() || null }
            : {}),
          ...(dto.subject !== undefined ? { subject: dto.subject.trim() || null } : {}),
          ...(dto.gradeLevel !== undefined
            ? { gradeLevel: dto.gradeLevel.trim() || null }
            : {}),
          ...(dto.durationMinutes !== undefined
            ? { durationMinutes: dto.durationMinutes }
            : {}),
          ...(dto.startAt !== undefined ? { startAt: toDate(dto.startAt) } : {}),
          ...(dto.endAt !== undefined ? { endAt: toDate(dto.endAt) } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.shuffleQuestions !== undefined
            ? { shuffleQuestions: dto.shuffleQuestions }
            : {}),
          ...(dto.showResult !== undefined ? { showResult: dto.showResult } : {}),
          ...(dto.maxAttempts !== undefined ? { maxAttempts: dto.maxAttempts } : {})
        }
      });
      if (questionIds) {
        await tx.cbtExamQuestion.deleteMany({ where: { examId: id } });
        await tx.cbtExamQuestion.createMany({
          data: questionIds.map((questionId, index) => ({
            examId: id,
            questionId,
            order: index
          }))
        });
      }
      return tx.cbtExam.findUniqueOrThrow({
        where: { id: updated.id },
        include: examDetailInclude
      });
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "CBT_EXAM_UPDATED",
      entityType: "CbtExam",
      entityId: exam.id,
      metadata: {
        fields: Object.keys(dto),
        before: { title: previous.title, status: previous.status },
        after: { title: exam.title, status: exam.status }
      }
    });
    return exam;
  }

  async setQuestions(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: SetCbtExamQuestionsDto
  ) {
    return this.update(tenantId, actorUserId, id, { questionIds: dto.questionIds });
  }

  async publish(tenantId: string, actorUserId: string, id: string) {
    return this.update(tenantId, actorUserId, id, {
      status: CbtExamStatus.PUBLISHED
    });
  }

  async archive(tenantId: string, actorUserId: string, id: string) {
    const previous = await this.detail(tenantId, id);
    await this.prisma.cbtExam.update({
      where: { id },
      data: {
        status: CbtExamStatus.ARCHIVED,
        deletedAt: new Date(),
        updatedByUserId: actorUserId
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "CBT_EXAM_ARCHIVED",
      entityType: "CbtExam",
      entityId: id,
      metadata: { title: previous.title, status: previous.status }
    });
  }

  private async ensurePublishedQuestions(tenantId: string, questionIds: string[]) {
    if (questionIds.length === 0) return;
    const total = await this.prisma.questionBankItem.count({
      where: {
        id: { in: questionIds },
        tenantId,
        status: QuestionStatus.PUBLISHED,
        deletedAt: null
      }
    });
    if (total !== questionIds.length) {
      throw new BadRequestException(
        "Semua soal CBT harus berasal dari Bank Soal tenant aktif dan berstatus publikasi"
      );
    }
  }
}
