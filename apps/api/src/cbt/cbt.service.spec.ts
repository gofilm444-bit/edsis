import { BadRequestException } from "@nestjs/common";
import { CbtExamStatus } from "@prisma/client";
import { validateCbtPublish, validateCbtSchedule } from "./cbt.service";

describe("CBT validation", () => {
  it("rejects an end time that is not after the start time", () => {
    expect(() =>
      validateCbtSchedule("2026-06-15T10:00:00.000Z", "2026-06-15T09:00:00.000Z")
    ).toThrow(BadRequestException);
  });

  it("allows a valid exam schedule", () => {
    expect(() =>
      validateCbtSchedule("2026-06-15T09:00:00.000Z", "2026-06-15T10:00:00.000Z")
    ).not.toThrow();
  });

  it("rejects publishing an exam without questions", () => {
    expect(() => validateCbtPublish(CbtExamStatus.PUBLISHED, 0)).toThrow(
      BadRequestException
    );
  });

  it("allows a draft without questions and a published exam with questions", () => {
    expect(() => validateCbtPublish(CbtExamStatus.DRAFT, 0)).not.toThrow();
    expect(() => validateCbtPublish(CbtExamStatus.PUBLISHED, 1)).not.toThrow();
  });
});
