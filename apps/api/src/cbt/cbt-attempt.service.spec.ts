import { QuestionType } from "@prisma/client";
import { gradeObjectiveAnswer } from "./cbt-attempt.service";

describe("gradeObjectiveAnswer", () => {
  it("awards full points for an exact multiple-choice answer", () => {
    expect(
      gradeObjectiveAnswer(
        QuestionType.MULTIPLE_CHOICE,
        ["option-a"],
        ["option-a"],
        2
      )
    ).toEqual({ isCorrect: true, awardedPoints: 2 });
  });

  it("requires an exact set for multiple-select answers", () => {
    expect(
      gradeObjectiveAnswer(
        QuestionType.MULTIPLE_SELECT,
        ["option-b", "option-a"],
        ["option-a", "option-b"],
        3
      )
    ).toEqual({ isCorrect: true, awardedPoints: 3 });
    expect(
      gradeObjectiveAnswer(
        QuestionType.MULTIPLE_SELECT,
        ["option-a"],
        ["option-a", "option-b"],
        3
      )
    ).toEqual({ isCorrect: false, awardedPoints: 0 });
  });

  it("leaves essay answers for manual grading", () => {
    expect(gradeObjectiveAnswer(QuestionType.ESSAY, [], [], 5)).toBeNull();
  });
});
