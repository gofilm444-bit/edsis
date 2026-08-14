import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MailModule } from "../mail/mail.module";
import { EmailProcessor } from "./email.processor";
import { EmailQueueService } from "./email-queue.service";
import { EMAIL_QUEUE } from "./jobs.constants";

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>("REDIS_HOST", "localhost"),
          port: config.get<number>("REDIS_PORT", 6379)
        }
      })
    }),
    BullModule.registerQueue({ name: EMAIL_QUEUE }),
    MailModule
  ],
  providers: [EmailQueueService, EmailProcessor],
  exports: [EmailQueueService]
})
export class JobsModule {}

