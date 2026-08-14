import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength
} from "class-validator";
import { Transform } from "class-transformer";

const phonePattern = /^(?:08\d{8,11}|\+628\d{8,12})$/;
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export class UpdateTenantProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsUrl()
  logoUrl?: string;

  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/)
  primaryColor?: string;
}

export class CreateTenantUserDto {
  @IsNotEmpty({ message: "Email wajib diisi." })
  @IsEmail({}, { message: "Format email tidak valid. Contoh: nama@institusi.ac.id" })
  email!: string;

  @IsNotEmpty({ message: "Nama lengkap wajib diisi." })
  @IsString({ message: "Nama lengkap wajib diisi." })
  @MinLength(2, { message: "Nama lengkap minimal terdiri dari 2 karakter." })
  @MaxLength(120)
  fullName!: string;

  @IsNotEmpty({ message: "Password awal wajib diisi." })
  @MinLength(8, { message: "Password minimal terdiri dari 8 karakter." })
  @Matches(/[A-Z]/, { message: "Password harus mengandung minimal satu huruf besar." })
  @Matches(/[a-z]/, { message: "Password harus mengandung minimal satu huruf kecil." })
  @Matches(/\d/, { message: "Password harus mengandung minimal satu angka." })
  password!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(phonePattern, {
    message: "Nomor telepon tidak valid. Gunakan format 08xxxxxxxxxx atau +628xxxxxxxxxx."
  })
  phone?: string;

  @IsArray({ message: "Pilih minimal satu role untuk pengguna." })
  @ArrayMinSize(1, { message: "Pilih minimal satu role untuk pengguna." })
  @IsString({ each: true })
  roleCodes!: string[];
}

export class UpdateTenantUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "Nama lengkap minimal terdiri dari 2 karakter." })
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(phonePattern, {
    message: "Nomor telepon tidak valid. Gunakan format 08xxxxxxxxxx atau +628xxxxxxxxxx."
  })
  phone?: string;
}

export class UpdateUserRolesDto {
  @IsArray({ message: "Pilih minimal satu role untuk pengguna." })
  @ArrayMinSize(1, { message: "Pilih minimal satu role untuk pengguna." })
  @IsString({ each: true })
  roleCodes!: string[];
}
