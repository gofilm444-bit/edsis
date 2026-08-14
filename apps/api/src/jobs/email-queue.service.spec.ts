import { Logger } from "@nestjs/common";
import { EmailQueueService } from "./email-queue.service";

describe("EmailQueueService", () => {
  it("menambahkan email reset password ke antrean", async () => {
    const queue = { add: jest.fn().mockResolvedValue({ id: "job-1" }) };
    const mail = { sendPasswordReset: jest.fn() };
    const service = new EmailQueueService(queue as never, mail as never);

    await service.enqueuePasswordResetEmail({
      recipient: "user@example.com",
      fullName: "User EDSIS",
      resetUrl: "http://localhost:3001/reset-password?token=abc"
    });

    expect(queue.add).toHaveBeenCalledWith(
      "password-reset",
      expect.objectContaining({ recipient: "user@example.com" }),
      expect.objectContaining({
        attempts: 3,
        backoff: { type: "exponential", delay: 5_000 }
      })
    );
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
  });

  it("fallback mengirim langsung ketika antrean gagal", async () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation();
    const queue = { add: jest.fn().mockRejectedValue(new Error("redis down")) };
    const mail = { sendPasswordReset: jest.fn().mockResolvedValue({}) };
    const service = new EmailQueueService(queue as never, mail as never);

    await service.enqueuePasswordResetEmail({
      recipient: "user@example.com",
      fullName: "User EDSIS",
      resetUrl: "http://localhost:3001/reset-password?token=abc"
    });

    expect(mail.sendPasswordReset).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: "user@example.com" })
    );
  });
});
