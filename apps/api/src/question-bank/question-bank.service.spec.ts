import { BadRequestException } from "@nestjs/common";
import { QuestionType } from "@prisma/client";
import { validateQuestionOptions } from "./question-bank.service";

describe("validateQuestionOptions", () => {
  it("requires exactly one correct answer for multiple choice questions", () => {
    expect(() =>
      validateQuestionOptions(QuestionType.MULTIPLE_CHOICE, [
        { label: "A", text: "Satu", isCorrect: true },
        { label: "B", text: "Dua", isCorrect: true }
      ])
    ).toThrow(BadRequestException);
  });

  it("allows at least one correct answer for multiple select questions", () => {
    expect(() =>
      validateQuestionOptions(QuestionType.MULTIPLE_SELECT, [
        { label: "A", text: "Satu", isCorrect: true },
        { label: "B", text: "Dua", isCorrect: false },
        { label: "C", text: "Tiga", isCorrect: true }
      ])
    ).not.toThrow();
  });

  it("does not require options for essay questions", () => {
    expect(() => validateQuestionOptions(QuestionType.ESSAY, [])).not.toThrow();
  });
});
