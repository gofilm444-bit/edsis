import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested
} from "class-validator";
import { QuestionDifficulty, QuestionType } from "@prisma/client";

export class AiDraftOptionDto {
  @IsString()
  @MaxLength(12)
  label!: string;

  @IsString()
  @MaxLength(2_000)
  text!: string;

  @IsBoolean()
  isCorrect!: boolean;
}

export class GenerateAiQuestionsDto {
  @IsString()
  @MaxLength(120)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  gradeLevel?: string;

  @IsString()
  @MaxLength(160)
  topic!: string;

  @IsEnum(QuestionType)
  questionType!: QuestionType;

  @IsEnum(QuestionDifficulty)
  difficulty!: QuestionDifficulty;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  questionCount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  instructions?: string;
}

export class UpdateAiDraftDto {
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  prompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  explanation?: string;

  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  points?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => AiDraftOptionDto)
  options?: AiDraftOptionDto[];
}
