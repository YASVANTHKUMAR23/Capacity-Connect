import { IsArray, IsInt, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class SubmitAnswerItemDto {
  @IsUUID('4')
  questionId: string;

  @IsOptional()
  @IsUUID('4')
  selectedOptionId?: string | null;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selectedOptionIds?: string[] | null;

  @IsOptional()
  @IsString()
  textAnswer?: string | null;
}

export class SaveAssessmentAnswersDto {
  @IsOptional()
  @IsUUID('4')
  attemptId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers: SubmitAnswerItemDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tabSwitchCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sequence?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  clientTimestamp?: number;
}

export class SubmitAssessmentDto {
  @IsOptional()
  @IsUUID('4')
  attemptId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers?: SubmitAnswerItemDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  timeTakenSec?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tabSwitchCount?: number;
}
