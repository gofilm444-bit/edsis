import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { type Transporter } from "nodemailer";

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;

  constructor(private readonly config: ConfigService) {
    if (config.get<string>("MAIL_MODE", "console") === "smtp") {
      this.transporter = nodemailer.createTransport({
        host: config.getOrThrow<string>("SMTP_HOST"),
        port: config.get<number>("SMTP_PORT", 587),
        secure: config.get<boolean>("SMTP_SECURE", false),
        auth: config.get<string>("SMTP_USER")
          ? {
              user: config.getOrThrow<string>("SMTP_USER"),
              pass: config.getOrThrow<string>("SMTP_PASSWORD")
            }
          : undefined
      });
    } else {
      this.transporter = nodemailer.createTransport({ jsonTransport: true });
    }
  }

  async sendPasswordReset(input: {
    recipient: string;
    fullName: string;
    resetUrl: string;
  }) {
    const escapedName = input.fullName
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
    const result = await this.transporter.sendMail({
      from: this.config.get<string>(
        "MAIL_FROM",
        "EDSIS <noreply@edsis.local>"
      ),
      to: input.recipient,
      subject: "Reset password akun EDSIS",
      text: [
        `Halo ${input.fullName},`,
        "",
        "Gunakan tautan berikut untuk membuat password baru:",
        input.resetUrl,
        "",
        "Tautan berlaku selama 30 menit. Abaikan email ini bila Anda tidak meminta reset."
      ].join("\n"),
      html: `
        <p>Halo ${escapedName},</p>
        <p>Gunakan tautan berikut untuk membuat password baru:</p>
        <p><a href="${input.resetUrl}">Reset password EDSIS</a></p>
        <p>Tautan berlaku selama 30 menit. Abaikan email ini bila Anda tidak meminta reset.</p>
      `
    });

    if (this.config.get<string>("MAIL_MODE", "console") === "console") {
      this.logger.log(
        `Email reset development untuk ${input.recipient}: ${input.resetUrl}`
      );
    }
    return result;
  }
}
