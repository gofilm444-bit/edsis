import { ArrayUnique, IsArray, IsString } from "class-validator";

export class UpdatePlatformRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  roleCodes!: string[];
}
