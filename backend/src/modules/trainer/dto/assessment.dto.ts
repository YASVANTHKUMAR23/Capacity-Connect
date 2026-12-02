import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AssessmentStatus, AssessmentType, QuestionType } from '@prisma/client';

export class AssessmentQuestionDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Question prompt is required' })
  prompt: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Question marks must be an integer' })
  @Min(1, { message: 'Question marks must be at least 1' })
  points?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sequenceNumber?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  correctIndex?: number;

  @IsOptional()
  @IsString()
  correctAnswerText?: string;

  @IsOptional()
  @IsString()
  topic?: string;

  @IsOptional()
  @IsBoolean()
  isReusable?: boolean;
}

export class CreateAssessmentDto {
  @IsString()
  @IsNotEmpty({ message: 'Assessment title is required' })
  title: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsUUID('4', { message: 'Associated course ID must be a valid UUID' })
  courseId: string;

  @IsOptional()
  @IsUUID('4', { message: 'Module ID must be a valid UUID' })
  moduleId?: string | null;

  @IsOptional()
  @IsString()
  type?: AssessmentType | string;

  @IsOptional()
  @IsEnum(AssessmentStatus)
  status?: AssessmentStatus;

  @Type(() => Number)
  @IsInt({ message: 'Time limit must be an integer (minutes)' })
  @Min(1, { message: 'Time limit must be at least 1 minute' })
  timeLimitMinutes: number;

  @Type(() => Number)
  @IsInt({ message: 'Total marks must be a positive integer' })
  @Min(1, { message: 'Total marks must be at least 1' })
  totalMarks: number;

  @Type(() => Number)
  @IsInt({ message: 'Pass marks must be an integer' })
  @Min(0, { message: 'Pass marks cannot be negative' })
  passMarks: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxAttempts?: number;

  @IsOptional()
  @IsString()
  deadline?: string | null;

  @IsOptional()
  @IsString()
  scheduledAt?: string | null;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  detectTabSwitching?: boolean;

  @IsOptional()
  @IsBoolean()
  showAnswersAfterDeadline?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssessmentQuestionDto)
  questions?: AssessmentQuestionDto[];
}

export class UpdateAssessmentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Assessment title cannot be empty' })
  title?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Associated course ID must be a valid UUID' })
  courseId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Module ID must be a valid UUID' })
  moduleId?: string | null;

  @IsOptional()
  @IsString()
  type?: AssessmentType | string;

  @IsOptional()
  @IsEnum(AssessmentStatus)
  status?: AssessmentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  timeLimitMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalMarks?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  passMarks?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxAttempts?: number;

  @IsOptional()
  @IsString()
  deadline?: string | null;

  @IsOptional()
  @IsString()
  scheduledAt?: string | null;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  detectTabSwitching?: boolean;

  @IsOptional()
  @IsBoolean()
  showAnswersAfterDeadline?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssessmentQuestionDto)
  questions?: AssessmentQuestionDto[];
}

export class UpdateAssessmentStatusDto {
  @IsEnum(AssessmentStatus, { message: 'Invalid assessment status' })
  status: AssessmentStatus;

  @IsOptional()
  @IsString()
  scheduledAt?: string | null;

  @IsOptional()
  @IsString()
  deadline?: string | null;
}

export class GradeAnswerItemDto {
  @IsUUID('4')
  answerId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  marksAwarded: number;

  @IsOptional()
  @IsString()
  feedback?: string;
}

export class GradeAttemptDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GradeAnswerItemDto)
  grades: GradeAnswerItemDto[];
}
