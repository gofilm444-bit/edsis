export interface PasswordResetEmailJob {
  recipient: string;
  fullName: string;
  resetUrl: string;
}

