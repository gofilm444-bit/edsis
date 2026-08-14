import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  AiDraftStatus,
  AiGenerationStatus,
  Prisma,
  QuestionStatus,
  QuestionType
} from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../database/prisma.service";
import { QuestionBankService } from "../question-bank/question-bank.service";
import { AiProviderService } from "./ai-provider.service";
import {
  AiDraftOptionDto,
  GenerateAiQuestionsDto,
  UpdateAiDraftDto
} from "./dto/ai-generator.dto";

function normalizeOptions(value: Prisma.JsonValue | null): AiDraftOptionDto[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is Prisma.JsonObject =>
        typeof item === "object" && item !== null && !Array.isArray(item)
    )
    .map((item) => ({
      label: typeof item.label === "string" ? item.label : "",
      text: typeof item.text === "string" ? item.text : "",
      isCorrect: Boolean(item.isCorrect)
    }))
    .filter(({ label, text }) => label && text);
}

@Injectable()
export class AiGeneratorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly provider: AiProviderService,
    private readonly questionBank: QuestionBankService
  ) {}

  async list(input: {
    tenantId: string;
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) {
    const page = input.page ?? 1;
    const limit = input.limit ?? 20;
    const where: Prisma.AiQuestionGenerationWhereInput = {
      tenantId: input.tenantId,
      ...(input.status ? { status: input.status as AiGenerationStatus } : {}),
      ...(input.search
        ? {
            OR: [
              { subject: { contains: input.search, mode: "insensitive" } },
              { topic: { contains: input.search, mode: "insensitive" } },
              {
                requestedBy: {
                  fullName: { contains: input.search, mode: "insensitive" }
                }
              }
            ]
          }
        : {})
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.aiQuestionGeneration.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          requestedBy: { select: { id: true, fullName: true, email: true } },
          _count: { select: { drafts: true } },
          drafts: { select: { status: true } }
        }
      }),
      this.prisma.aiQuestionGeneration.count({ where })
    ]);
    return {
      items: items.map((item) => ({
        ...item,
        importedCount: item.drafts.filter(
          ({ status }) => status === AiDraftStatus.IMPORTED
        ).length,
        drafts: undefined
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  }

  async generate(
    tenantId: string,
    actorUserId: string,
    dto: GenerateAiQuestionsDto
  ) {
    const generation = await this.prisma.aiQuestionGeneration.create({
      data: {
        tenantId,
        requestedByUserId: actorUserId,
        subject: dto.subject.trim(),
        gradeLevel: dto.gradeLevel?.trim() || null,
        topic: dto.topic.trim(),
        questionType: dto.questionType,
        difficulty: dto.difficulty,
        questionCount: dto.questionCount,
        instructions: dto.instructions?.trim() || null,
        provider: this.provider.mode(),
        model: this.provider.model()
      }
    });
    try {
      const questions = await this.provider.generate(dto);
      const completed = await this.prisma.aiQuestionGeneration.update({
        where: { id: generation.id },
        data: {
          status: AiGenerationStatus.COMPLETED,
          completedAt: new Date(),
          drafts: {
            create: questions.map((question) => ({
              prompt: question.prompt.trim(),
              explanation: question.explanation?.trim() || null,
              type: question.type,
              difficulty: question.difficulty,
              points: question.points,
              tags: [...new Set(["ai-generated", ...question.tags])],
              options: question.options
            }))
          }
        },
        include: { drafts: { orderBy: { createdAt: "asc" } } }
      });
      await this.audit.record({
        tenantId,
        actorUserId,
        action: "AI_QUESTIONS_GENERATED",
        entityType: "AiQuestionGeneration",
        entityId: generation.id,
        metadata: {
          provider: generation.provider,
          model: generation.model,
          requestedCount: dto.questionCount,
          generatedCount: questions.length
        }
      });
      return completed;
    } catch (error) {
      await this.prisma.aiQuestionGeneration.update({
        where: { id: generation.id },
        data: {
          status: AiGenerationStatus.FAILED,
          errorMessage:
            error instanceof Error ? error.message.slice(0, 2_000) : "Generation failed",
          completedAt: new Date()
        }
      });
      throw error;
    }
  }

  async detail(tenantId: string, id: string) {
    const generation = await this.prisma.aiQuestionGeneration.findFirst({
      where: { id, tenantId },
      include: {
        requestedBy: { select: { id: true, fullName: true, email: true } },
        drafts: {
          orderBy: { createdAt: "asc" },
          include: {
            importedQuestion: {
              select: { id: true, prompt: true, status: true }
            }
          }
        }
      }
    });
    if (!generation) throw new NotFoundException("Generation AI tidak ditemukan");
    return generation;
  }

  async updateDraft(
    tenantId: string,
    actorUserId: string,
    draftId: string,
    dto: UpdateAiDraftDto
  ) {
    const draft = await this.findDraft(tenantId, draftId);
    if (draft.status !== AiDraftStatus.DRAFT) {
      throw new BadRequestException("Hanya draf aktif yang dapat diperbarui");
    }
    const updated = await this.prisma.aiGeneratedQuestion.update({
      where: { id: draftId },
      data: {
        ...(dto.prompt !== undefined ? { prompt: dto.prompt.trim() } : {}),
        ...(dto.explanation !== undefined
          ? { explanation: dto.explanation.trim() || null }
          : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty } : {}),
        ...(dto.points !== undefined ? { points: dto.points } : {}),
        ...(dto.tags !== undefined
          ? { tags: [...new Set(dto.tags.map((tag) => tag.trim()).filter(Boolean))] }
          : {}),
        ...(dto.options !== undefined
          ? { options: dto.options as unknown as Prisma.InputJsonValue }
          : {})
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "AI_QUESTION_DRAFT_UPDATED",
      entityType: "AiGeneratedQuestion",
      entityId: draftId,
      metadata: { fields: Object.keys(dto) }
    });
    return updated;
  }

  async rejectDraft(tenantId: string, actorUserId: string, draftId: string) {
    const draft = await this.findDraft(tenantId, draftId);
    if (draft.status !== AiDraftStatus.DRAFT) {
      throw new BadRequestException("Draf sudah diproses");
    }
    await this.prisma.aiGeneratedQuestion.update({
      where: { id: draftId },
      data: { status: AiDraftStatus.REJECTED }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "AI_QUESTION_DRAFT_REJECTED",
      entityType: "AiGeneratedQuestion",
      entityId: draftId
    });
  }

  async importDraft(tenantId: string, actorUserId: string, draftId: string) {
    const draft = await this.findDraft(tenantId, draftId);
    if (draft.status !== AiDraftStatus.DRAFT) {
      throw new BadRequestException("Draf sudah diproses");
    }
    const options = normalizeOptions(draft.options);
    const question = await this.questionBank.create(tenantId, actorUserId, {
      subject: draft.generation.subject,
      gradeLevel: draft.generation.gradeLevel ?? undefined,
      topic: draft.generation.topic,
      type: draft.type,
      difficulty: draft.difficulty,
      status: QuestionStatus.DRAFT,
      prompt: draft.prompt,
      explanation: draft.explanation ?? undefined,
      points: draft.points,
      tags: [...new Set(["ai-generated", ...draft.tags])],
      options: draft.type === QuestionType.ESSAY ? [] : options
    });
    await this.prisma.aiGeneratedQuestion.update({
      where: { id: draftId },
      data: {
        status: AiDraftStatus.IMPORTED,
        importedQuestionId: question.id,
        importedAt: new Date()
      }
    });
    await this.audit.record({
      tenantId,
      actorUserId,
      action: "AI_QUESTION_IMPORTED",
      entityType: "AiGeneratedQuestion",
      entityId: draftId,
      metadata: { questionBankItemId: question.id }
    });
    return question;
  }

  private async findDraft(tenantId: string, draftId: string) {
    const draft = await this.prisma.aiGeneratedQuestion.findFirst({
      where: { id: draftId, generation: { tenantId } },
      include: { generation: true }
    });
    if (!draft) throw new NotFoundException("Draf soal AI tidak ditemukan");
    return draft;
  }
}
