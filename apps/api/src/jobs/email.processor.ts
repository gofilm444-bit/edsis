import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { MailService } from "../mail/mail.service";
import { EMAIL_JOB, EMAIL_QUEUE } from "./jobs.constants";
import type { PasswordResetEmailJob } from "./dto/email-job.dto";

@Injectable()
@Processor(EMAIL_QUEUE)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private readonly mail: MailService) {
    super();
  }

  async process(job: Job<PasswordResetEmailJob>) {
    if (job.name !== EMAIL_JOB.PASSWORD_RESET) {
      this.logger.warn(`Job email tidak dikenal: ${job.name}`);
      return;
    }
    await this.mail.sendPasswordReset(job.data);
  }
}

