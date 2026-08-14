import { BadGatewayException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { QuestionDifficulty, QuestionType } from "@prisma/client";
import { z } from "zod";
import { GenerateAiQuestionsDto } from "./dto/ai-generator.dto";

const generatedOptionSchema = z.object({
  label: z.string().min(1).max(12),
  text: z.string().min(1).max(2_000),
  isCorrect: z.boolean()
});

const generatedQuestionSchema = z.object({
  prompt: z.string().min(3).max(10_000),
  explanation: z.string().max(10_000).optional().default(""),
  type: z.enum(QuestionType),
  difficulty: z.enum(QuestionDifficulty),
  points: z.number().int().min(1).max(100).default(1),
  tags: z.array(z.string().max(40)).max(20).default([]),
  options: z.array(generatedOptionSchema).max(10).default([])
});

const generatedResponseSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1).max(10)
});

export type GeneratedAiQuestion = z.infer<typeof generatedQuestionSchema>;

function extractJson(content: string) {
  const trimmed = content.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(withoutFence) as unknown;
}

@Injectable()
export class AiProviderService {
  constructor(private readonly config: ConfigService) {}

  mode() {
    return this.config.get("AI_MODE", "mock");
  }

  model() {
    return this.config.get("AI_MODEL", "mock-education-generator");
  }

  async generate(dto: GenerateAiQuestionsDto): Promise<GeneratedAiQuestion[]> {
    if (this.mode() === "mock") return this.mockQuestions(dto);
    return this.openAiCompatible(dto);
  }

  private mockQuestions(dto: GenerateAiQuestionsDto) {
    return Array.from({ length: dto.questionCount }, (_, index) => {
      const number = index + 1;
      const base = {
        prompt: `Draf soal ${number} tentang ${dto.topic} untuk ${dto.subject}${dto.gradeLevel ? ` tingkat ${dto.gradeLevel}` : ""}.`,
        explanation: `Pembahasan draf ${number} untuk topik ${dto.topic}. Tinjau dan sesuaikan sebelum dipakai.`,
        type: dto.questionType,
        difficulty: dto.difficulty,
        points: 1,
        tags: ["ai-generated", dto.topic.toLowerCase()]
      };
      if (dto.questionType === QuestionType.ESSAY) {
        return { ...base, options: [] };
      }
      if (dto.questionType === QuestionType.TRUE_FALSE) {
        return {
          ...base,
          options: [
            { label: "A", text: "Benar", isCorrect: true },
            { label: "B", text: "Salah", isCorrect: false }
          ]
        };
      }
      return {
        ...base,
        options: [
          { label: "A", text: `Pilihan benar untuk draf ${number}`, isCorrect: true },
          { label: "B", text: `Pengecoh pertama draf ${number}`, isCorrect: false },
          {
            label: "C",
            text: `Pengecoh kedua draf ${number}`,
            isCorrect: dto.questionType === QuestionType.MULTIPLE_SELECT
          },
          { label: "D", text: `Pengecoh ketiga draf ${number}`, isCorrect: false }
        ]
      };
    });
  }

  private async openAiCompatible(dto: GenerateAiQuestionsDto) {
    const baseUrl = this.config
      .getOrThrow<string>("AI_BASE_URL")
      .replace(/\/$/, "");
    const apiKey = this.config.getOrThrow<string>("AI_API_KEY");
    const model = this.model();
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "Anda adalah penyusun soal pendidikan. Balas hanya JSON valid tanpa markdown."
          },
          {
            role: "user",
            content: [
              `Buat ${dto.questionCount} soal ${dto.questionType}.`,
              `Mata pelajaran: ${dto.subject}.`,
              `Topik: ${dto.topic}.`,
              `Tingkat: ${dto.gradeLevel || "umum"}.`,
              `Kesulitan: ${dto.difficulty}.`,
              dto.instructions ? `Instruksi tambahan: ${dto.instructions}.` : "",
              "Format: {\"questions\":[{\"prompt\":\"...\",\"explanation\":\"...\",\"type\":\"MULTIPLE_CHOICE|MULTIPLE_SELECT|TRUE_FALSE|ESSAY\",\"difficulty\":\"EASY|MEDIUM|HARD\",\"points\":1,\"tags\":[\"...\"],\"options\":[{\"label\":\"A\",\"text\":\"...\",\"isCorrect\":true}]}]}",
              "Untuk ESSAY gunakan options kosong. Untuk MULTIPLE_CHOICE/TRUE_FALSE tepat satu opsi benar. Untuk MULTIPLE_SELECT minimal satu opsi benar."
            ]
              .filter(Boolean)
              .join("\n")
          }
        ]
      })
    });
    if (!response.ok) {
      throw new BadGatewayException(
        `Provider AI gagal merespons (${response.status})`
      );
    }
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new BadGatewayException("Provider AI tidak mengembalikan konten");
    try {
      return generatedResponseSchema.parse(extractJson(content)).questions;
    } catch {
      throw new BadGatewayException("Format hasil provider AI tidak valid");
    }
  }
}
