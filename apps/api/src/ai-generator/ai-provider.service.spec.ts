import { ConfigService } from "@nestjs/config";
import { QuestionDifficulty, QuestionType } from "@prisma/client";
import { AiProviderService } from "./ai-provider.service";

describe("AiProviderService", () => {
  const config = {
    get: jest.fn((key: string, fallback?: string) => {
      if (key === "AI_MODE") return "mock";
      if (key === "AI_MODEL") return "mock-education-generator";
      return fallback;
    })
  };
  const provider = new AiProviderService(config as unknown as ConfigService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates the requested number of reviewable multiple choice drafts", async () => {
    const result = await provider.generate({
      subject: "Matematika",
      gradeLevel: "Kelas 8",
      topic: "Persamaan linear",
      questionType: QuestionType.MULTIPLE_CHOICE,
      difficulty: QuestionDifficulty.MEDIUM,
      questionCount: 3
    });

    expect(result).toHaveLength(3);
    const first = result[0];
    if (!first) throw new Error("Provider did not return the first draft");
    expect(first).toMatchObject({
      type: QuestionType.MULTIPLE_CHOICE,
      difficulty: QuestionDifficulty.MEDIUM,
      points: 1
    });
    expect(first.options).toHaveLength(4);
    expect(first.options.filter((option) => option.isCorrect)).toHaveLength(
      1
    );
  });

  it("creates essay drafts without answer options", async () => {
    const result = await provider.generate({
      subject: "Bahasa Indonesia",
      topic: "Teks argumentasi",
      questionType: QuestionType.ESSAY,
      difficulty: QuestionDifficulty.HARD,
      questionCount: 1
    });

    expect(result).toHaveLength(1);
    const first = result[0];
    if (!first) throw new Error("Provider did not return the essay draft");
    expect(first.type).toBe(QuestionType.ESSAY);
    expect(first.options).toEqual([]);
  });
});
