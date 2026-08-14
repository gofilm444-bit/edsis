import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  Prisma,
  QuestionDifficulty,
  QuestionStatus,
  QuestionType
} from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import {
  CreateQuestionBankItemDto,
  QuestionOptionDto,
  UpdateQuestionBankItemDto
} from "./dto/question-bank.dto";

const questionInclude = {
  options: { orderBy: { order: "asc" as const } },
  creator: { select: { id: true, email: true, fullName: true } },
  updater: { select: { id: true, email: true, fullName: true } }
};

export function validateQuestionOptions(
  type: QuestionType,
  options: QuestionOptionDto[]
) {
  if (type === QuestionType.ESSAY) return;

  if (options.length < 2) {
    throw new BadRequestException("Soal objektif membutuhkan minimal dua opsi jawaban");
  }

  const correctCount = options.filter((option) => option.isCorrect).length;
  if (type === QuestionType.MULTIPLE_SELECT) {
    if (correctCount < 1) {
      throw new BadRequestException("Soal multi-jawaban membutuhkan minimal satu jawaban benar");
    }
    return;
  }

  if (correctCount !== 1) {
    throw new BadRequestException("Soal pilihan ganda/benar-salah membutuhkan tepat satu jawaban benar");
  }
}

function normalizeTags(tags?: string[]) {
  return [...new Set((tags ?? []).map((tag) => tag.trim()).filter(Boolean))];
}

function normalizeOptions(options?: QuestionOptionDto[]) {
  return (options ?? [])
    .map((option) => ({
      label: option.label.trim().toUpperCase(),
      text: option.text.trim(),
      isCorrect: option.isCorrect
    }))
    .filter((option) => option.label && option.text);
}

@Injectable()
export class QuestionBankService {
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
    type?: string;
    difficulty?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const sortOrder = input.sortOrder === "asc" ? "asc" : "desc";
    const where: Prisma.QuestionBankItemWhereInput = {
      tenantId: input.tenantId,
      deletedAt: null,
      ...(input.subject
        ? { subject: { contains: input.subject, mode: "insensitive" } }
        : {}),
      ...(input.type ? { type: input.type as QuestionType } : {}),
      ...(input.difficulty
        ? { difficulty: input.difficulty as QuestionDifficulty }
        : {}),
      ...(input.status ? { status: input.status as QuestionStatus } : {}),
      ...(input.search
        ? {
            OR: [
              { prompt: { contains: input.search, mode: "insensitive" } },
              { subject: { contains: input.search, mode: "insensitive" } },
              { topic: { contains: input.search, mode: "insensitive" } },
              { tags: { has: input.search } }
            ]
          }
        : {})
    };
    const orderBy =
      input.sortBy === "subject"
        ? { subject: sortOrder }
        : input.sortBy === "difficulty"
          ? { difficulty: sortOrder }
          : input.sortBy === "status"
            ? { status: sortOrder }
            : { createdAt: sortOrder };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.questionBankItem.findMany({
        where,
        orderBy: orderBy as Prisma.QuestionBankItemOrderByWithRelationInput,
        skip: (page - 1) * limit,
        take: limit,
        include: questionInclude
      }),
      this.prisma.questionBankItem.count({ where })
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(
    tenantId: string,
    actorUserId: string,
    dto: CreateQuestionBankItemDto
  ) {
    const type = dto.type ?? QuestionType.MULTIPLE_CHOICE;
    const options = type === QuestionType.ESSAY ? [] : normalizeOptions(dto.options);
    validateQuestionOptions(type, options);

    const item = await this.prisma.questionBankItem.create({
      data: {
        tenantId,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
        subject: dto.subject.trim(),
        gradeLevel: dto.gradeLevel?.trim() || null,
        topic: dto.topic?.trim() || null,
        type,
        difficulty: dto.difficulty ?? QuestionDifficulty.MEDIUM,
        status: dto.status ?? QuestionStatus.DRAFT,
        prompt: dto.prompt.trim(),
        explanation: dto.explanation?.trim() || null,
        points: dto.points ?? 1,
        tags: normalizeTags(dto.tags),
        options: {
          create: options.map((option, index) => ({ ...option, order: index }))
        }
      },
      include: questionInclude
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "QUESTION_BANK_ITEM_CREATED",
      entityType: "QuestionBankItem",
      entityId: item.id,
      metadata: { subject: item.subject, type: item.type, status: item.status }
    });
    return item;
  }

  async detail(tenantId: string, id: string) {
    const item = await this.prisma.questionBankItem.findFirst({
      where: { tenantId, id, deletedAt: null },
      include: questionInclude
    });
    if (!item) throw new NotFoundException("Soal tidak ditemukan");
    return item;
  }

  async update(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: UpdateQuestionBankItemDto
  ) {
    const previous = await this.detail(tenantId, id);
    const nextType = dto.type ?? previous.type;
    const shouldReplaceOptions = dto.options !== undefined || dto.type !== undefined;
    const nextOptions = shouldReplaceOptions
      ? nextType === QuestionType.ESSAY
        ? []
        : normalizeOptions(dto.options ?? previous.options)
      : undefined;
    if (nextOptions) validateQuestionOptions(nextType, nextOptions);

    const item = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.questionBankItem.update({
        where: { id },
        data: {
          updatedByUserId: actorUserId,
          ...(dto.subject !== undefined ? { subject: dto.subject.trim() } : {}),
          ...(dto.gradeLevel !== undefined
            ? { gradeLevel: dto.gradeLevel.trim() || null }
            : {}),
          ...(dto.topic !== undefined ? { topic: dto.topic.trim() || null } : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.prompt !== undefined ? { prompt: dto.prompt.trim() } : {}),
          ...(dto.explanation !== undefined
            ? { explanation: dto.explanation.trim() || null }
            : {}),
          ...(dto.points !== undefined ? { points: dto.points } : {}),
          ...(dto.tags !== undefined ? { tags: normalizeTags(dto.tags) } : {})
        }
      });
      if (nextOptions) {
        await tx.questionOption.deleteMany({ where: { questionId: id } });
        await tx.questionOption.createMany({
          data: nextOptions.map((option, index) => ({
            questionId: id,
            label: option.label,
            text: option.text,
            isCorrect: option.isCorrect,
            order: index
          }))
        });
      }
      return tx.questionBankItem.findUniqueOrThrow({
        where: { id: updated.id },
        include: questionInclude
      });
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "QUESTION_BANK_ITEM_UPDATED",
      entityType: "QuestionBankItem",
      entityId: item.id,
      metadata: {
        fields: Object.keys(dto),
        before: {
          subject: previous.subject,
          type: previous.type,
          difficulty: previous.difficulty,
          status: previous.status
        },
        after: {
          subject: item.subject,
          type: item.type,
          difficulty: item.difficulty,
          status: item.status
        }
      }
    });
    return item;
  }

  async publish(tenantId: string, actorUserId: string, id: string) {
    const item = await this.update(tenantId, actorUserId, id, {
      status: QuestionStatus.PUBLISHED
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "QUESTION_BANK_ITEM_PUBLISHED",
      entityType: "QuestionBankItem",
      entityId: id,
      metadata: { subject: item.subject }
    });
    return item;
  }

  async delete(tenantId: string, actorUserId: string, id: string) {
    const previous = await this.detail(tenantId, id);
    await this.prisma.questionBankItem.update({
      where: { id },
      data: {
        status: QuestionStatus.ARCHIVED,
        deletedAt: new Date(),
        updatedByUserId: actorUserId
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "QUESTION_BANK_ITEM_ARCHIVED",
      entityType: "QuestionBankItem",
      entityId: id,
      metadata: { subject: previous.subject, status: previous.status }
    });
  }
}
