import { calculateFinalScore } from "./grading.service";

describe("calculateFinalScore", () => {
  it("returns null while an answer is still ungraded", () => {
    expect(
      calculateFinalScore([
        { awardedPoints: 2 },
        { awardedPoints: null }
      ])
    ).toBeNull();
  });

  it("combines objective and essay points after grading is complete", () => {
    expect(
      calculateFinalScore([
        { awardedPoints: 2 },
        { awardedPoints: 3.5 },
        { awardedPoints: 0 }
      ])
    ).toBe(5.5);
  });
});
