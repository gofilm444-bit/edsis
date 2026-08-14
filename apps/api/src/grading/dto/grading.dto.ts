import { Type } from "class-transformer";
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min
} from "class-validator";

export class GradeEssayAnswerDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000)
  awardedPoints!: number;

  @IsOptional()
  @IsString()
  @MaxLength(5_000)
  feedback?: string;
}
