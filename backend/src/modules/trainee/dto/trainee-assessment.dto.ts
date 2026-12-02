import { IsArray, IsInt, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class SubmitAnswerItemDto {
  @IsUUID('4')
  questionId: string;

  @IsOptional()
  @IsUUID('4')
  selectedOptionId?: string | null;

  @IsOptional()
  @IsString()
  textAnswer?: string | null;
}

export class SubmitAssessmentDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers: SubmitAnswerItemDto[];

  @Type(() => Number)
  @IsInt()
  @Min(0)
  timeTakenSec: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  tabSwitchCount?: number;
}
