import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Queue } from "bullmq";
import { MailService } from "../mail/mail.service";
import { EMAIL_JOB, EMAIL_QUEUE } from "./jobs.constants";
import type { PasswordResetEmailJob } from "./dto/email-job.dto";

@Injectable()
export class EmailQueueService {
  private readonly logger = new Logger(EmailQueueService.name);

  constructor(
    @InjectQueue(EMAIL_QUEUE) private readonly queue: Queue<PasswordResetEmailJob>,
    private readonly mail: MailService
  ) {}

  async enqueuePasswordResetEmail(data: PasswordResetEmailJob) {
    try {
      await this.queue.add(EMAIL_JOB.PASSWORD_RESET, data, {
        attempts: 3,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: 100,
        removeOnFail: 500
      });
    } catch (error) {
      this.logger.error(
        "Antrean email gagal digunakan, mengirim reset password secara langsung",
        error instanceof Error ? error.stack : undefined
      );
      await this.mail.sendPasswordReset(data);
    }
  }
}

