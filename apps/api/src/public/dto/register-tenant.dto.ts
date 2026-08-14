import {
  IsEmail,
  IsEnum,
  IsString,
  Matches,
  MaxLength,
  MinLength
} from "class-validator";
import { InstitutionType } from "@prisma/client";

const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export class RegisterTenantDto {
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  institutionName!: string;

  @IsEnum(InstitutionType)
  institutionType!: InstitutionType;

  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "Format slug tidak valid" })
  @MinLength(3)
  @MaxLength(63)
  slug!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  administratorName!: string;

  @IsEmail()
  administratorEmail!: string;

  @Matches(passwordPattern, {
    message: "Password minimal 8 karakter dan memuat huruf besar, kecil, serta angka"
  })
  password!: string;

  @IsString()
  passwordConfirmation!: string;
}
